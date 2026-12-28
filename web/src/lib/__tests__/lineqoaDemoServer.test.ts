/**
 * LineQoa demo server rule tests (BOOKING_RULES.md §1.1–1.2 and LineQoa handlers).
 * Verifies: rooms & 15 min hold, seeded active visit values, policy/notice/30-day/price/one-unpaid checks,
 * validation failures (incl. normalizePhone & field length limits) & ROOM_CLOSED, 4 h & 8 h pricing,
 * DAY_TAKEN, midnight day-closing boundary, payment view promptpay & late_slip_until gating,
 * slip upload validation (idempotency key, conflict, 201 fresh / 200 replay, FormData, type, size),
 * staff review queue & schedule visibility (incl. 7-day range limit),
 * confirm (exact, over, amount short, validation limits), reject (limits, freeing the day),
 * 15 min hold expiry, late slip (accepted, confirm refused when day taken or booked time ended),
 * cancel (limits), no-show (too early and allowed), and reopen-day (refused when in use or past day, allowed for NO_SHOW).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createDemoLineQoaServer,
  DEMO_CUSTOMER_NAME,
  DEMO_CUSTOMER_PHONE,
  DEMO_ROOMS,
  DEMO_TEST_QR_PAYLOAD,
  HOLD_MINUTES,
} from "../../demos/lineqoa/lib/demo-server/server.ts";

const BASE = new Date("2026-12-28T03:00:00.000Z"); // 2026-12-28 10:00 BKK
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function makeServer(initial: Date = BASE) {
  let currentMs = initial.getTime();
  const server = createDemoLineQoaServer({ now: () => new Date(currentMs) });
  return {
    server,
    advanceMinutes(min: number) {
      currentMs += min * 60_000;
    },
    advanceHours(h: number) {
      currentMs += h * 60 * 60_000;
    },
  };
}

async function reqJson(
  server: ReturnType<typeof createDemoLineQoaServer>,
  path: string,
  init?: { method?: string; body?: unknown; headers?: Record<string, string> },
) {
  const res = await server.handle(path, {
    method: init?.method ?? "GET",
    headers: init?.headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, data: (await res.json()) as Record<string, unknown> };
}

function makeSlipForm(file?: File) {
  const form = new FormData();
  if (file) form.append("file", file);
  return form;
}

function makePngFile(name = "slip.png") {
  return new File([PNG_BYTES], name, { type: "image/png" });
}

async function uploadSlip(
  server: ReturnType<typeof createDemoLineQoaServer>,
  bookingId: string,
  body: FormData = makeSlipForm(makePngFile()),
  headers: Record<string, string> = { "idempotency-key": crypto.randomUUID() },
) {
  const res = await server.handle(`/api/bookings/${bookingId}/slip`, {
    method: "POST",
    headers,
    body,
  });
  return { status: res.status, data: (await res.json()) as Record<string, unknown> };
}

async function acceptPolicy(server: ReturnType<typeof createDemoLineQoaServer>) {
  await reqJson(server, "/api/me/policy-acceptance", { method: "PUT", body: { policy_version: "2026-12-22" } });
}

function bookingBody(overrides: Record<string, unknown> = {}) {
  return {
    room_id: DEMO_ROOMS[0].id,
    date: "2026-12-30",
    start_hour: 10,
    blocks: 2,
    confirmed_total_satang: 120000,
    contact_name: DEMO_CUSTOMER_NAME,
    contact_phone: DEMO_CUSTOMER_PHONE,
    organization_name: null,
    note: null,
    ...overrides,
  };
}

describe("LineQoa demo server", () => {
  test("lists 3 rooms with BOOKING_RULES pricing and 15 min hold", async () => {
    const { server } = makeServer();
    const { status, data } = await reqJson(server, "/api/rooms");
    assert.equal(status, 200);
    assert.equal(data.hold_minutes, HOLD_MINUTES);
    const rooms = data.rooms as Array<{ size_type: string; first_block_satang: number; next_block_satang: number }>;
    assert.equal(rooms.length, 3);
    const large = rooms.filter((r) => r.size_type === "LARGE");
    const small = rooms.filter((r) => r.size_type === "SMALL");
    assert.equal(large.length, 1);
    assert.equal(large[0].first_block_satang, 80000);
    assert.equal(large[0].next_block_satang, 40000);
    assert.equal(small.length, 2);
    for (const s of small) {
      assert.equal(s.first_block_satang, 60000);
      assert.equal(s.next_block_satang, 30000);
    }
  });

  test("seeds one active visit for the demo customer with expected values", async () => {
    const { server } = makeServer();
    const { status, data } = await reqJson(server, "/api/bookings/me");
    assert.equal(status, 200);
    const bookings = data.bookings as Array<{
      booking_code: string;
      visit: {
        closed_at: string | null;
        bill_total_satang: number;
        credit_satang: number;
        left_to_pay_satang: number;
        next_step_satang: number | null;
        end_decision_needed: boolean;
      } | null;
    }>;
    const active = bookings.find((b) => b.visit && b.visit.closed_at === null);
    assert.ok(active, "expected an active seeded visit");
    assert.equal(active!.booking_code, "LQ-DEMO-001");
    assert.equal(active!.visit!.credit_satang, 120000);
    assert.equal(active!.visit!.bill_total_satang, 140000);
    assert.equal(active!.visit!.left_to_pay_satang, 20000);
    assert.equal(active!.visit!.next_step_satang, 160000);
    assert.equal(active!.visit!.end_decision_needed, false);
  });

  test("customer booking enforces policy, notice window, 30-day limit, price check, and one unpaid hold", async () => {
    const { server } = makeServer();
    const baseInput = bookingBody();

    // Policy not accepted yet
    const noPolicy = await reqJson(server, "/api/bookings", { method: "POST", body: baseInput });
    assert.equal(noPolicy.status, 409);
    assert.equal((noPolicy.data.error as { code: string }).code, "POLICY_NOT_ACCEPTED");

    await acceptPolicy(server);

    // Too soon (starts at 10:00 BKK, now is 10:00 BKK)
    const tooSoon = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ date: "2026-12-28", start_hour: 10 }),
    });
    assert.equal(tooSoon.status, 422);
    assert.equal((tooSoon.data.error as { code: string }).code, "TOO_SOON");

    // Too far (> 30 days ahead)
    const tooFar = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ date: "2027-02-15", start_hour: 10 }),
    });
    assert.equal(tooFar.status, 422);
    assert.equal((tooFar.data.error as { code: string }).code, "TOO_FAR");

    // Price mismatch
    const wrongPrice = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ confirmed_total_satang: 80000 }),
    });
    assert.equal(wrongPrice.status, 409);
    assert.equal((wrongPrice.data.error as { code: string }).code, "PRICE_CHANGED");

    // Valid booking succeeds and closes the day
    const created = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: baseInput,
      headers: { "idempotency-key": "key-1" },
    });
    assert.equal(created.status, 201);
    const bookingId = (created.data.booking as { id: string }).id;

    // Idempotent replay returns same booking
    const replay = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: baseInput,
      headers: { "idempotency-key": "key-1" },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.replayed, true);
    assert.equal((replay.data.booking as { id: string }).id, bookingId);

    // One unpaid booking per customer
    const secondUnpaid = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[2].id, date: "2026-12-31", confirmed_total_satang: 90000 }),
    });
    assert.equal(secondUnpaid.status, 409);
    assert.equal((secondUnpaid.data.error as { code: string }).code, "TOO_MANY_UNPAID");

    // Payment view returns non-payable test QR
    const pay = await reqJson(server, `/api/bookings/${bookingId}/payment`);
    assert.equal(pay.status, 200);
    assert.equal(pay.data.test_mode, true);
    assert.equal((pay.data.promptpay as { qr_payload: string }).qr_payload, DEMO_TEST_QR_PAYLOAD);
  });

  test("rejects validation failures, unknown room (ROOM_CLOSED), and taken days (DAY_TAKEN)", async () => {
    const { server } = makeServer();
    await acceptPolicy(server);

    const badDate = await reqJson(server, "/api/bookings", { method: "POST", body: bookingBody({ date: "not-a-date" }) });
    assert.equal(badDate.status, 422);
    assert.equal((badDate.data.error as { code: string }).code, "VALIDATION_FAILED");

    const badHour = await reqJson(server, "/api/bookings", { method: "POST", body: bookingBody({ start_hour: 24 }) });
    assert.equal(badHour.status, 422);
    assert.equal((badHour.data.error as { code: string }).code, "VALIDATION_FAILED");

    const badBlocks = await reqJson(server, "/api/bookings", { method: "POST", body: bookingBody({ blocks: 5 }) });
    assert.equal(badBlocks.status, 422);
    assert.equal((badBlocks.data.error as { code: string }).code, "VALIDATION_FAILED");

    const noName = await reqJson(server, "/api/bookings", { method: "POST", body: bookingBody({ contact_name: "   " }) });
    assert.equal(noName.status, 422);
    assert.equal((noName.data.error as { code: string }).code, "VALIDATION_FAILED");

    const closedRoom = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: "99999999-9999-4999-8999-999999999999" }),
    });
    assert.equal(closedRoom.status, 409);
    assert.equal((closedRoom.data.error as { code: string }).code, "ROOM_CLOSED");

    // Seeded LQ-DEMO-002 occupies DEMO_ROOMS[1] on tomorrow (2026-12-29)
    const dayTaken = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[1].id, date: "2026-12-29", blocks: 1, confirmed_total_satang: 60000 }),
    });
    assert.equal(dayTaken.status, 409);
    assert.equal((dayTaken.data.error as { code: string }).code, "DAY_TAKEN");
  });

  test("enforces pricing for 4 h (2 blocks) and 8 h (4 blocks) on large and small rooms", async () => {
    const { server } = makeServer();
    await acceptPolicy(server);

    const cases = [
      { roomId: DEMO_ROOMS[0].id, date: "2027-01-10", blocks: 2, expected: 120000 }, // Large 4 h: 800 + 400
      { roomId: DEMO_ROOMS[0].id, date: "2027-01-11", blocks: 4, expected: 200000 }, // Large 8 h: 800 + 3*400
      { roomId: DEMO_ROOMS[1].id, date: "2027-01-12", blocks: 2, expected: 90000 },  // Small 4 h: 600 + 300
      { roomId: DEMO_ROOMS[1].id, date: "2027-01-13", blocks: 4, expected: 150000 }, // Small 8 h: 600 + 3*300
    ];

    for (const c of cases) {
      const created = await reqJson(server, "/api/bookings", {
        method: "POST",
        body: bookingBody({
          room_id: c.roomId,
          date: c.date,
          start_hour: 9,
          blocks: c.blocks,
          confirmed_total_satang: c.expected,
        }),
      });
      assert.equal(created.status, 201);
      const booking = created.data.booking as { id: string; total_satang: number; blocks: number };
      assert.equal(booking.total_satang, c.expected);
      assert.equal(booking.blocks, c.blocks);
      const slip = await uploadSlip(server, booking.id);
      assert.equal(slip.status, 201);
    }
  });

  test("booking ending at midnight closes one day; crossing midnight closes two days", async () => {
    const { server } = makeServer();
    await acceptPolicy(server);

    // 22:00–24:00 (1 block) on 2027-01-05 -> closes only 2027-01-05
    const b1 = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ date: "2027-01-05", start_hour: 22, blocks: 1, confirmed_total_satang: 80000 }),
    });
    assert.equal(b1.status, 201);
    const avail1 = await reqJson(server, "/api/availability?from=2027-01-05&to=2027-01-06");
    const closed1 = avail1.data.closed as Array<{ room_id: string; day: string }>;
    assert.deepEqual(
      closed1.filter((d) => d.room_id === DEMO_ROOMS[0].id).map((d) => d.day),
      ["2027-01-05"],
    );

    const id1 = (b1.data.booking as { id: string }).id;
    await uploadSlip(server, id1);

    // 23:00–01:00 (1 block) on 2027-01-08 -> closes both 2027-01-08 and 2027-01-09
    const b2 = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ date: "2027-01-08", start_hour: 23, blocks: 1, confirmed_total_satang: 80000 }),
    });
    assert.equal(b2.status, 201);
    const avail2 = await reqJson(server, "/api/availability?from=2027-01-08&to=2027-01-09");
    const closed2 = avail2.data.closed as Array<{ room_id: string; day: string }>;
    assert.deepEqual(
      closed2.filter((d) => d.room_id === DEMO_ROOMS[0].id).map((d) => d.day),
      ["2027-01-08", "2027-01-09"],
    );
  });

  test("slip upload validates FormData presence, image bytes, and 5 MB size limit", async () => {
    const { server } = makeServer();
    await acceptPolicy(server);

    const created = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[1].id, date: "2027-01-03", start_hour: 12, blocks: 1, confirmed_total_satang: 60000 }),
    });
    assert.equal(created.status, 201);
    const bookingId = (created.data.booking as { id: string }).id;

    // Missing FormData (with valid idempotency key so the content-type check is reached)
    const noForm = await reqJson(server, `/api/bookings/${bookingId}/slip`, {
      method: "POST",
      headers: { "idempotency-key": crypto.randomUUID() },
    });
    assert.equal(noForm.status, 415);
    assert.equal((noForm.data.error as { code: string }).code, "UNSUPPORTED_MEDIA_TYPE");

    // Missing file field
    const noFile = await uploadSlip(server, bookingId, makeSlipForm());
    assert.equal(noFile.status, 422);
    assert.equal((noFile.data.error as { code: string }).code, "VALIDATION_FAILED");

    // Empty file
    const emptyFile = await uploadSlip(server, bookingId, makeSlipForm(new File([], "empty.png", { type: "image/png" })));
    assert.equal(emptyFile.status, 422);
    assert.equal((emptyFile.data.error as { code: string }).code, "VALIDATION_FAILED");

    // Non-image bytes
    const textFile = await uploadSlip(server, bookingId, makeSlipForm(new File(["not an image"], "fake.png", { type: "image/png" })));
    assert.equal(textFile.status, 415);
    assert.equal((textFile.data.error as { code: string }).code, "UNSUPPORTED_MEDIA_TYPE");

    // Over 5 MB
    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 1);
    bigBytes.set(PNG_BYTES);
    const bigFile = await uploadSlip(server, bookingId, makeSlipForm(new File([bigBytes], "big.png", { type: "image/png" })));
    assert.equal(bigFile.status, 413);
    assert.equal((bigFile.data.error as { code: string }).code, "REQUEST_TOO_LARGE");

    // Valid PNG succeeds with 201 on fresh upload
    const key = "slip-key-valid-0001";
    const ok = await uploadSlip(server, bookingId, makeSlipForm(makePngFile()), { "idempotency-key": key });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.status, "PENDING_VERIFY");
    assert.equal(ok.data.replayed, false);

    // Same key and bytes replays with 200
    const replay = await uploadSlip(server, bookingId, makeSlipForm(makePngFile()), { "idempotency-key": key });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.replayed, true);

    // Same key with different bytes conflicts with 409
    const diffBytes = new Uint8Array([...PNG_BYTES, 0x01]);
    const conflict = await uploadSlip(
      server,
      bookingId,
      makeSlipForm(new File([diffBytes], "other.png", { type: "image/png" })),
      { "idempotency-key": key },
    );
    assert.equal(conflict.status, 409);
    assert.equal((conflict.data.error as { code: string }).code, "IDEMPOTENCY_CONFLICT");

    // Missing/short idempotency key returns 400
    const noKey = await uploadSlip(server, bookingId, makeSlipForm(makePngFile()), {});
    assert.equal(noKey.status, 400);
    assert.equal((noKey.data.error as { code: string }).code, "IDEMPOTENCY_KEY_REQUIRED");
  });

  test("customer booking with slip appears in staff review queue and schedule; confirm checks amount; reject frees day", async () => {
    const { server } = makeServer();
    await acceptPolicy(server);

    const created = await reqJson(server, "/api/bookings", {
      method: "POST",
      body: bookingBody({
        room_id: DEMO_ROOMS[1].id,
        date: "2027-01-03",
        start_hour: 12,
        blocks: 1,
        confirmed_total_satang: 60000,
        note: "ทดสอบเชื่อมลูกค้ากับพนักงาน",
      }),
    });
    assert.equal(created.status, 201);
    const bookingId = (created.data.booking as { id: string }).id;

    const slipRes = await uploadSlip(server, bookingId);
    assert.equal(slipRes.status, 201);
    assert.equal(slipRes.data.status, "PENDING_VERIFY");

    const review = await reqJson(server, "/api/admin/bookings/review");
    assert.equal(review.status, 200);
    const queue = review.data.bookings as Array<{ id: string }>;
    assert.ok(queue.some((q) => q.id === bookingId));

    const sched = await reqJson(server, "/api/admin/schedule?from=2027-01-03&to=2027-01-03");
    assert.equal(sched.status, 200);
    const items = sched.data.items as Array<{ booking: { id: string } | null }>;
    assert.ok(items.some((it) => it.booking?.id === bookingId));

    // Confirm with short amount is rejected
    const shortConfirm = await reqJson(server, `/api/admin/bookings/${bookingId}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 50000 },
    });
    assert.equal(shortConfirm.status, 422);
    assert.equal((shortConfirm.data.error as { code: string }).code, "AMOUNT_SHORT");

    // Reject frees the room day immediately
    const reject = await reqJson(server, `/api/admin/bookings/${bookingId}/reject`, {
      method: "POST",
      body: { reason: "ยอดเงินไม่ครบ", received_amount_satang: 50000 },
    });
    assert.equal(reject.status, 200);

    const avail = await reqJson(server, "/api/availability?from=2027-01-03&to=2027-01-03");
    const closed = avail.data.closed as Array<{ room_id: string; day: string }>;
    assert.equal(closed.some((d) => d.room_id === DEMO_ROOMS[1].id && d.day === "2027-01-03"), false);
  });

  test("unpaid hold expires after 15 minutes and frees the day", async () => {
    const h = makeServer();
    await acceptPolicy(h.server);

    const created = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[2].id, date: "2027-01-04", start_hour: 14, blocks: 1, confirmed_total_satang: 60000 }),
    });
    assert.equal(created.status, 201);

    h.advanceMinutes(16);

    const avail = await reqJson(h.server, "/api/availability?from=2027-01-04&to=2027-01-04");
    const closed = avail.data.closed as Array<{ room_id: string; day: string }>;
    assert.equal(closed.some((d) => d.room_id === DEMO_ROOMS[2].id && d.day === "2027-01-04"), false);
  });

  test("late slip is accepted within 24 h; confirm refused when day taken or booked time ended", async () => {
    // Case 1: day taken by another booking before late slip is confirmed
    const h1 = makeServer();
    await acceptPolicy(h1.server);
    const b1 = await reqJson(h1.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[2].id, date: "2027-01-15", start_hour: 14, blocks: 1, confirmed_total_satang: 60000 }),
    });
    const id1 = (b1.data.booking as { id: string }).id;
    h1.advanceMinutes(16); // hold expires, day released

    const late1 = await uploadSlip(h1.server, id1);
    assert.equal(late1.status, 201);
    assert.equal(late1.data.status, "EXPIRED");
    assert.equal(late1.data.is_late, true);

    // Another customer booking takes the same room/day
    const other = await reqJson(h1.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[2].id, date: "2027-01-15", start_hour: 10, blocks: 1, confirmed_total_satang: 60000 }),
    });
    assert.equal(other.status, 201);

    const confirmTaken = await reqJson(h1.server, `/api/admin/bookings/${id1}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 60000 },
    });
    assert.equal(confirmTaken.status, 409);
    assert.equal((confirmTaken.data.error as { code: string }).code, "DAY_TAKEN");

    // Case 2: booked time has already ended before late slip is confirmed
    const h2 = makeServer();
    await acceptPolicy(h2.server);
    const b2 = await reqJson(h2.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[2].id, date: "2026-12-28", start_hour: 12, blocks: 1, confirmed_total_satang: 60000 }),
    });
    const id2 = (b2.data.booking as { id: string }).id;
    h2.advanceHours(5); // now 15:00 BKK (past 14:00 end, still within 24 h of hold expiry)

    const late2 = await uploadSlip(h2.server, id2);
    assert.equal(late2.status, 201);
    assert.equal(late2.data.is_late, true);

    const confirmEnded = await reqJson(h2.server, `/api/admin/bookings/${id2}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 60000 },
    });
    assert.equal(confirmEnded.status, 409);
    assert.equal((confirmEnded.data.error as { code: string }).code, "BOOKING_ENDED");
  });

  test("cancel frees the day; no-show rejects early and succeeds after 30 min; reopen-day follows NO_SHOW rule", async () => {
    const h = makeServer();
    await acceptPolicy(h.server);

    // Cancel booking frees the day
    const toCancel = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[0].id, date: "2027-01-20", start_hour: 10, blocks: 1, confirmed_total_satang: 80000 }),
    });
    const cancelId = (toCancel.data.booking as { id: string }).id;
    const cancelRes = await reqJson(h.server, `/api/admin/bookings/${cancelId}/cancel`, {
      method: "POST",
      body: { reason: "ลูกค้าขอยกเลิก" },
    });
    assert.equal(cancelRes.status, 200);
    const availAfterCancel = await reqJson(h.server, "/api/availability?from=2027-01-20&to=2027-01-20");
    assert.equal((availAfterCancel.data.closed as Array<{ room_id: string }>).length, 0);

    // Confirm a booking starting in 2 hours (2026-12-28 12:00 BKK)
    const b = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[1].id, date: "2026-12-28", start_hour: 12, blocks: 1, confirmed_total_satang: 60000 }),
    });
    const bookingId = (b.data.booking as { id: string }).id;
    await uploadSlip(h.server, bookingId);
    const confirmed = await reqJson(h.server, `/api/admin/bookings/${bookingId}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 60000 },
    });
    assert.equal(confirmed.status, 200);

    // Reopen-day refused while booking is still active (CONFIRMED, no closed visit)
    const schedBefore = await reqJson(h.server, "/api/admin/schedule?from=2026-12-28&to=2026-12-28");
    const closedBefore = schedBefore.data.closed_days as Array<{ room_id: string; day: string; can_reopen: boolean }>;
    const dayEntryBefore = closedBefore.find((d) => d.room_id === DEMO_ROOMS[1].id && d.day === "2026-12-28");
    assert.equal(dayEntryBefore?.can_reopen, false);
    const reopenRefused = await reqJson(h.server, `/api/admin/rooms/${DEMO_ROOMS[1].id}/reopen-day`, {
      method: "POST",
      body: { day: "2026-12-28" },
    });
    assert.equal(reopenRefused.status, 409);
    assert.equal((reopenRefused.data.error as { code: string }).code, "DAY_IN_USE");

    // No-show too early (10:00 BKK < 12:30 BKK)
    const tooEarly = await reqJson(h.server, `/api/admin/bookings/${bookingId}/no-show`, { method: "POST" });
    assert.equal(tooEarly.status, 409);
    assert.equal((tooEarly.data.error as { code: string }).code, "TOO_EARLY");

    // Advance to 12:35 BKK -> no-show succeeds
    h.advanceMinutes(155);
    const noShowOk = await reqJson(h.server, `/api/admin/bookings/${bookingId}/no-show`, { method: "POST" });
    assert.equal(noShowOk.status, 200);

    // Reopen-day now allowed and matches schedule can_reopen: true
    const schedAfter = await reqJson(h.server, "/api/admin/schedule?from=2026-12-28&to=2026-12-28");
    const closedAfter = schedAfter.data.closed_days as Array<{ room_id: string; day: string; can_reopen: boolean }>;
    const dayEntryAfter = closedAfter.find((d) => d.room_id === DEMO_ROOMS[1].id && d.day === "2026-12-28");
    assert.equal(dayEntryAfter?.can_reopen, true);
    const reopenOk = await reqJson(h.server, `/api/admin/rooms/${DEMO_ROOMS[1].id}/reopen-day`, {
      method: "POST",
      body: { day: "2026-12-28" },
    });
    assert.equal(reopenOk.status, 200);
  });

  test("Step 5 rules: past-day reopen, payment promptpay/late_slip_until, booking limits, schedule 7-day cap, staff limits", async () => {
    const h = makeServer();
    await acceptPolicy(h.server);

    // (C) POST /api/bookings field limits and phone normalization
    const badPhone = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ contact_phone: "12345" }),
    });
    assert.equal(badPhone.status, 422);
    assert.equal((badPhone.data.error as { code: string }).code, "VALIDATION_FAILED");

    const longName = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ contact_name: "ก".repeat(101) }),
    });
    assert.equal(longName.status, 422);

    const longOrg = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ organization_name: "ก".repeat(121) }),
    });
    assert.equal(longOrg.status, 422);

    const longNote = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ note: "ก".repeat(501) }),
    });
    assert.equal(longNote.status, 422);

    const zeroTotal = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ confirmed_total_satang: 0 }),
    });
    assert.equal(zeroTotal.status, 422);

    // +66 phone is normalized to 0-form and sample phone 000-000-0000 is normalized to digits
    const created = await reqJson(h.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({
        room_id: DEMO_ROOMS[1].id,
        date: "2026-12-28",
        start_hour: 12,
        blocks: 1,
        confirmed_total_satang: 60000,
        contact_phone: "+66 81-234-5678",
      }),
    });
    assert.equal(created.status, 201);
    const booking = created.data.booking as { id: string; contact_phone: string };
    assert.equal(booking.contact_phone, "0812345678");

    // (B) While hold runs: promptpay is non-null, late_slip_until is null
    const payActive = await reqJson(h.server, `/api/bookings/${booking.id}/payment`);
    assert.ok(payActive.data.promptpay !== null);
    assert.equal(payActive.data.late_slip_until, null);

    // After hold expires (within 24 h): promptpay is null, late_slip_until is set
    h.advanceMinutes(16);
    const payExpiredLate = await reqJson(h.server, `/api/bookings/${booking.id}/payment`);
    assert.equal(payExpiredLate.data.promptpay, null);
    assert.ok(typeof payExpiredLate.data.late_slip_until === "string");
    assert.equal(payExpiredLate.data.can_submit_slip, true);

    // After 24 h past expiry: late_slip_until is null, can_submit_slip is false
    h.advanceHours(25);
    const payExpiredDone = await reqJson(h.server, `/api/bookings/${booking.id}/payment`);
    assert.equal(payExpiredDone.data.promptpay, null);
    assert.equal(payExpiredDone.data.late_slip_until, null);
    assert.equal(payExpiredDone.data.can_submit_slip, false);

    // (D) Schedule GET rejects range > 7 days
    const rangeTooLong = await reqJson(h.server, "/api/admin/schedule?from=2026-12-28&to=2027-01-04");
    assert.equal(rangeTooLong.status, 422);
    assert.equal((rangeTooLong.data.error as { code: string }).code, "VALIDATION_FAILED");

    const rangeOk = await reqJson(h.server, "/api/admin/schedule?from=2026-12-28&to=2027-01-03");
    assert.equal(rangeOk.status, 200);

    // (E) Confirm / reject / cancel amount and reason limits
    const review = await reqJson(h.server, "/api/admin/bookings/review");
    const seededId = (review.data.bookings as Array<{ id: string }>)[0].id;
    const confirmZero = await reqJson(h.server, `/api/admin/bookings/${seededId}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 0 },
    });
    assert.equal(confirmZero.status, 422);
    const confirmHuge = await reqJson(h.server, `/api/admin/bookings/${seededId}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 1_000_000_001 },
    });
    assert.equal(confirmHuge.status, 422);
    const rejectLongReason = await reqJson(h.server, `/api/admin/bookings/${seededId}/reject`, {
      method: "POST",
      body: { reason: "x".repeat(301), received_amount_satang: 0 },
    });
    assert.equal(rejectLongReason.status, 422);
    const rejectHugeAmount = await reqJson(h.server, `/api/admin/bookings/${seededId}/reject`, {
      method: "POST",
      body: { reason: "เหตุผล", received_amount_satang: 1_000_000_001 },
    });
    assert.equal(rejectHugeAmount.status, 422);
    const cancelLongReason = await reqJson(h.server, `/api/admin/bookings/${seededId}/cancel`, {
      method: "POST",
      body: { reason: "x".repeat(301) },
    });
    assert.equal(cancelLongReason.status, 422);

    // (A) Reopen-day is false/refused for a NO_SHOW booking on a past Bangkok day
    const h2 = makeServer();
    await acceptPolicy(h2.server);
    const b2 = await reqJson(h2.server, "/api/bookings", {
      method: "POST",
      body: bookingBody({ room_id: DEMO_ROOMS[1].id, date: "2026-12-28", start_hour: 12, blocks: 1, confirmed_total_satang: 60000 }),
    });
    const id2 = (b2.data.booking as { id: string }).id;
    await uploadSlip(h2.server, id2);
    await reqJson(h2.server, `/api/admin/bookings/${id2}/confirm`, {
      method: "POST",
      body: { received_amount_satang: 60000 },
    });
    h2.advanceHours(24); // now 2026-12-29 10:00 BKK (booking day 2026-12-28 is in the past)
    const noShowPast = await reqJson(h2.server, `/api/admin/bookings/${id2}/no-show`, { method: "POST" });
    assert.equal(noShowPast.status, 200);
    const schedPast = await reqJson(h2.server, "/api/admin/schedule?from=2026-12-28&to=2026-12-28");
    const entryPast = (schedPast.data.closed_days as Array<{ room_id: string; day: string; can_reopen: boolean }>).find(
      (d) => d.room_id === DEMO_ROOMS[1].id && d.day === "2026-12-28",
    );
    assert.equal(entryPast?.can_reopen, false);
    const reopenPast = await reqJson(h2.server, `/api/admin/rooms/${DEMO_ROOMS[1].id}/reopen-day`, {
      method: "POST",
      body: { day: "2026-12-28" },
    });
    assert.equal(reopenPast.status, 409);
    assert.equal((reopenPast.data.error as { code: string }).code, "DAY_IN_USE");
  });
});

/**
 * Kradok POS demo: the real app's test `lib/pos/ticket.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { PosCartLine } from "../../demos/kradok-pos/lib/pos/cart.ts";
import type { ParkedCart } from "../../demos/kradok-pos/lib/pos/parked-carts.ts";
import { orderKeyFor } from "../../demos/kradok-pos/lib/pos/order-key.ts";
import {
  EMPTY_TICKET,
  forgetUnansweredSend,
  openParkedBill,
  parkedSend,
  PARKED_KEY_TRUST_MS,
  sendFailureKind,
  startNewBill,
  ticketAfterPark,
  ticketAfterPlaced,
  ticketAfterSendFailed,
  ticketHasUncheckedSend,
  ticketLocked,
  ticketSignOutWarning,
  withLines,
  type PosCheckoutDraft,
  type PosPlaced,
  type PosTicket,
} from "../../demos/kradok-pos/lib/pos/ticket.ts";

const line = (id: string): PosCartLine => ({
  key: id,
  productId: id,
  name: `เมนู ${id}`,
  unitSatang: 6000,
  quantity: 1,
  optionValueIds: [],
  optionLabels: [],
  note: "",
});

const draftA: PosCheckoutDraft = {
  method: "CASH",
  payNow: true,
  cash: "500",
  reference: "",
  ppReference: "",
  promo: "SAVE10",
  phone: "0800000000",
  member: null,
  discount: "20",
  discountReason: "ลูกค้าประจำ",
};

const STAFF = "8f0e2a4c-1111-4222-8333-944455556666";
const NOW = new Date("2026-12-12T08:00:00.000Z");
const WHO = { staffId: STAFF, now: NOW };

const parked: ParkedCart = {
  id: "parked-b",
  parked_at: "2026-12-12T03:00:00.000Z",
  channel_code: "POS",
  channel_name: "หน้าร้าน",
  service_mode: "TAKEAWAY",
  lines: [{ productId: "p2", name: "เมนู p2", unitSatang: 5000, quantity: 2, optionValueIds: [], optionLabels: [], note: "" }],
};

const placed = { order: { order_id: "o1" }, method: "CASH", payNow: true } as unknown as PosPlaced;

const sendingTicket = (): PosTicket => ({ ...EMPTY_TICKET, lines: [line("p1")], orderKey: { hash: "h", key: "k1" }, sending: true, checkoutDraft: draftA });

test("while a send is in flight the bill cannot be parked, cleared, switched or replaced", () => {
  const t = sendingTicket();
  assert.equal(ticketLocked(t), true);
  assert.equal(startNewBill(t), null, "clear / park / channel switch refused");
  assert.equal(openParkedBill(t, parked, WHO), null, "opening a parked bill refused, so it stays on the device");
});

test("a send that succeeds clears only the bill it came from", () => {
  const after = ticketAfterPlaced(sendingTicket(), "k1", placed);
  assert.deepEqual(after.lines, []);
  assert.equal(after.orderKey, null);
  assert.equal(after.checkoutDraft, null);
  assert.equal(after.sending, false);
  assert.equal(after.placed?.result, placed);
});

test("a late success for another key leaves the current bill alone", () => {
  // The bill was replaced after a failed send (new key); an old answer must not wipe it.
  const current: PosTicket = { ...EMPTY_TICKET, lines: [line("p2")], orderKey: { hash: "h2", key: "k2" } };
  const after = ticketAfterPlaced(current, "k1", placed);
  assert.deepEqual(after.lines, [line("p2")]);
  assert.equal(after.orderKey?.key, "k2");
  assert.equal(after.placed?.result, placed, "the placed pop-up still shows");
});

test("opening another parked bill after a failed send drops the previous customer's values", () => {
  const failed: PosTicket = { ...sendingTicket(), sending: false, sendError: "ส่งไม่สำเร็จ" };
  const next = openParkedBill(failed, parked, WHO);
  assert.ok(next);
  assert.equal(next.checkoutDraft, null, "no member, promo, discount or cash from customer A");
  assert.equal(next.orderKey, null, "a new key for the new bill");
  assert.equal(next.sendError, null);
  assert.equal(next.restore, parked);
  assert.equal(next.service, "TAKEAWAY");
  assert.deepEqual(next.lines, []);
});

test("clearing or parking after a failed send drops the sheet values too", () => {
  const failed: PosTicket = { ...sendingTicket(), sending: false };
  const cleared = startNewBill(failed);
  assert.ok(cleared);
  assert.deepEqual(cleared.lines, []);
  assert.equal(cleared.checkoutDraft, null);
  assert.equal(cleared.orderKey, null);
});

// --- Review round 3: every way to start a new bill on the sale screen resets the payment sheet.
// The sheet is keyed on `billId` and starts from `checkoutDraft`, so a new bill id with no draft
// means the next customer's sheet is empty.

const customerA = (): PosTicket => ({ ...EMPTY_TICKET, billId: 7, lines: [line("p1")], orderKey: { hash: "hA", key: "kA-0000000000000000" }, checkoutDraft: draftA, sendError: "โค้ดหมดอายุ" });

function assertFreshSheet(before: PosTicket, after: PosTicket | null, what: string) {
  assert.ok(after, what);
  assert.notEqual(after.billId, before.billId, `${what}: a new bill id remounts the payment sheet`);
  assert.equal(after.checkoutDraft, null, `${what}: no member, promo, discount or cash of customer A`);
  assert.equal(after.sendError, null, `${what}: no error of customer A`);
  assert.equal(after.orderKey, null, `${what}: customer A's answered send key is not reused`);
}

test("ล้าง on the sale screen gives the next customer an empty payment sheet", () => {
  const a = customerA();
  assertFreshSheet(a, startNewBill(a), "clear");
});

test("พักบิล on the sale screen gives the next customer an empty payment sheet", () => {
  const a = customerA();
  assertFreshSheet(a, ticketAfterPark(a), "park");
});

test("switching channel on the sale screen gives an empty payment sheet", () => {
  const a = customerA();
  const after = startNewBill(a, { channelCode: "GRAB" });
  assertFreshSheet(a, after, "channel switch");
  assert.equal(after?.channelCode, "GRAB");
});

test("removing the last line starts a new bill like ล้าง; other edits keep the bill", () => {
  const a = customerA();
  assertFreshSheet(a, withLines(a, []), "empty cart");
  const edited = withLines(a, [line("p1"), line("p2")]);
  assert.equal(edited.billId, a.billId, "same customer, same sheet");
  assert.equal(edited.checkoutDraft, draftA);
  assert.equal(withLines({ ...a, sending: true }, []).lines.length, 1, "locked while sending");
});

test("opening a parked bill on the ticket gives an empty payment sheet", () => {
  const a = customerA();
  assertFreshSheet(a, openParkedBill(a, parked, WHO), "open parked bill");
});

test("an order placed starts a new bill too", () => {
  const a = { ...customerA(), sending: true };
  const after = ticketAfterPlaced(a, "kA-0000000000000000", placed);
  assert.notEqual(after.billId, a.billId);
  assert.equal(after.checkoutDraft, null);
});

// --- Review round 3: a send with no answer keeps its key with the bill.

const KEY = "lost-0000-1111-2222-3333";
const lost = (): PosTicket => ticketAfterSendFailed({ ...EMPTY_TICKET, lines: [line("p1")], orderKey: { hash: "h1", key: KEY }, sending: true, checkoutDraft: draftA }, KEY, "NO_ANSWER", "ไม่ได้รับคำตอบ");

test("a network drop or server error counts as no answer; 409 key conflict and other errors do not", () => {
  assert.equal(sendFailureKind({ status: 0, code: "NETWORK" }), "NO_ANSWER");
  assert.equal(sendFailureKind({ status: 503, code: "SERVER_ERROR" }), "NO_ANSWER");
  assert.equal(sendFailureKind({ status: 409, code: "IDEMPOTENCY_CONFLICT" }), "CONFLICT");
  assert.equal(sendFailureKind({ status: 409, code: "SHIFT_NOT_OPEN" }), "REFUSED");
  assert.equal(lost().unanswered, true);
  assert.equal(lost().sending, false);
});

test("park → reopen → resend after a lost answer reuses the same key", () => {
  const t = lost();
  assert.deepEqual(parkedSend(t, STAFF, NOW), { key: KEY, by: STAFF, at: NOW.toISOString() }, "the key goes into the parked bill");
  const afterPark = ticketAfterPark(t);
  assert.ok(afterPark);
  assert.equal(afterPark.orderKey, null, "the next customer's bill does not carry it");
  assert.equal(afterPark.unanswered, false);

  const reopened = openParkedBill(afterPark, { ...parked, pending_key: KEY, pending_by: STAFF, pending_at: NOW.toISOString() }, WHO);
  assert.ok(reopened);
  assert.equal(reopened.orderKey?.key, KEY);
  assert.equal(reopened.unanswered, true);
  assert.equal(reopened.checkoutDraft, null, "sheet values are never kept with a parked bill");
  // Staff type the payment again (the body differs from the first send): the key is still the
  // same, so the server returns the saved order, or refuses with 409 instead of a second order.
  const sent = orderKeyFor(reopened.orderKey, "different-hash", () => "new-key-should-not-be-used", reopened.unanswered);
  assert.equal(sent.key, KEY);
});

test("a parked bill without an unanswered send gets a new key when reopened and sent", () => {
  const answered: PosTicket = { ...EMPTY_TICKET, lines: [line("p1")], orderKey: { hash: "h1", key: KEY } };
  assert.equal(parkedSend(answered, STAFF, NOW), null);
  const reopened = openParkedBill(EMPTY_TICKET, parked, WHO);
  assert.ok(reopened);
  assert.equal(reopened.orderKey, null);
  assert.equal(orderKeyFor(reopened.orderKey, "h", () => "fresh-key", reopened.unanswered).key, "fresh-key");
});

test("clear (or emptying the cart, or a channel switch) after a lost answer keeps the key for re-entry", () => {
  for (const [what, after] of [
    ["clear", startNewBill(lost())],
    ["empty cart", withLines(lost(), [])],
    ["channel switch", startNewBill(lost(), { channelCode: "GRAB" })],
  ] as const) {
    assert.ok(after, what);
    assert.equal(after.orderKey?.key, KEY, `${what}: key kept`);
    assert.equal(after.unanswered, true, `${what}: still unanswered`);
    assert.equal(after.checkoutDraft, null, `${what}: sheet values still reset`);
    // Keying the same bill again reuses the key; a different bill is refused by the server (409).
    assert.equal(orderKeyFor(after.orderKey, "re-entered", () => "nope", after.unanswered).key, KEY);
  }
});

test("the duplicate guard ends only when a send with the key gets an answer, or staff checked the queue", () => {
  const conflict = ticketAfterSendFailed({ ...lost(), sending: true }, KEY, "CONFLICT", "ตรวจคิวก่อน");
  assert.equal(conflict.unanswered, true, "409 conflict: an order may exist under this key");
  // S4 (PR #409 review 4, item 1): a refusal can come before the database looks the key up
  // (channel closed, module off, invalid body, 403/404), so after a lost answer it ends nothing.
  for (const why of ["ช่องทางขายปิดแล้ว", "ระบบขายหน้าร้านปิดอยู่", "ไม่มีสิทธิ์"]) {
    const refused = ticketAfterSendFailed({ ...lost(), sending: true }, KEY, "REFUSED", why);
    assert.equal(refused.unanswered, true, `${why}: the first send may still be saved`);
    assert.equal(refused.orderKey?.key, KEY, `${why}: key kept`);
    assert.equal(refused.sending, false);
  }
  // A refusal of a bill's first send (it had an answer before) still means nothing was saved.
  const fresh: PosTicket = { ...lost(), unanswered: false, sending: true };
  assert.equal(ticketAfterSendFailed(fresh, KEY, "REFUSED", "รอบปิดแล้ว").unanswered, false);
  assert.equal(ticketAfterSendFailed(fresh, KEY, "NO_ANSWER", "x").unanswered, true);
  const done = ticketAfterPlaced({ ...lost(), sending: true }, KEY, placed);
  assert.equal(done.unanswered, false);
  assert.equal(done.orderKey, null);
  const checked = forgetUnansweredSend(lost());
  assert.equal(checked.unanswered, false);
  assert.equal(checked.orderKey, null);
  assert.equal(checked.lines.length, 1, "the bill itself stays");
  const other = ticketAfterSendFailed({ ...lost(), orderKey: { hash: "x", key: "other-key-000000000" } }, KEY, "REFUSED", "x");
  assert.equal(other.unanswered, true, "an answer for another key changes nothing");
});

test("a parked bill's key is reused only by the staff member who sent it, within 23 hours", () => {
  const withSend = (by: string | undefined, at: string | undefined): ParkedCart => ({ ...parked, pending_key: KEY, ...(by ? { pending_by: by } : {}), ...(at ? { pending_at: at } : {}) });
  const hourAgo = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();

  const same = openParkedBill(EMPTY_TICKET, withSend(STAFF, hourAgo), WHO);
  assert.ok(same);
  assert.equal(same.orderKey?.key, KEY);
  assert.equal(same.orderKey?.createdAt, hourAgo, "the key keeps its first time if parked again");
  assert.equal(same.unanswered, true);
  assert.equal(same.queueCheck, null);

  const cases: [string, ParkedCart, string][] = [
    ["another staff member", withSend("other-staff", hourAgo), "OTHER_STAFF"],
    ["23 hours or more", withSend(STAFF, new Date(NOW.getTime() - PARKED_KEY_TRUST_MS).toISOString()), "EXPIRED"],
    ["clock set far back", withSend(STAFF, new Date(NOW.getTime() + 2 * 60 * 60 * 1000).toISOString()), "EXPIRED"],
    ["parked before sender was kept", withSend(undefined, undefined), "UNKNOWN"],
  ];
  for (const [label, cart, reason] of cases) {
    const t = openParkedBill(EMPTY_TICKET, cart, WHO);
    assert.ok(t, label);
    assert.equal(t.orderKey, null, `${label}: no key is promised`);
    assert.equal(t.unanswered, false, label);
    assert.equal(t.queueCheck?.reason, reason, label);
    // Parked again, the bill keeps the same unanswered send, so the queue check comes back.
    assert.deepEqual(parkedSend({ ...t, lines: [line("p1")] }, STAFF, NOW), t.queueCheck?.send, label);
    // Staff say what they found: the check ends and the next send gets a new key.
    const checked = forgetUnansweredSend(t);
    assert.equal(checked.queueCheck, null, label);
    assert.equal(orderKeyFor(checked.orderKey, "h", () => "fresh-key", checked.unanswered).key, "fresh-key");
  }
});

test("a pending queue check survives removing the last line, clearing and switching channel", () => {
  const opened = openParkedBill(EMPTY_TICKET, { ...parked, pending_key: KEY, pending_by: "other-staff", pending_at: NOW.toISOString() }, WHO);
  assert.ok(opened?.queueCheck);
  const t: PosTicket = { ...opened, lines: [line("p1")] };
  const removedLast = withLines(t, []);
  assert.deepEqual(removedLast.queueCheck, t.queueCheck, "removing the last line keeps the check");
  assert.equal(removedLast.lines.length, 0);
  const cleared = startNewBill(t);
  assert.deepEqual(cleared?.queueCheck, t.queueCheck, "clearing keeps the check");
  const switched = startNewBill(t, { channelCode: "GRAB" });
  assert.deepEqual(switched?.queueCheck, t.queueCheck, "switching channel keeps the check");
  assert.equal(switched?.orderKey, null, "still no key is promised");
  // The bill keyed again after clearing is still blocked and, if parked, keeps the same send record.
  assert.ok(cleared);
  assert.equal(ticketHasUncheckedSend(cleared), true);
  assert.deepEqual(parkedSend({ ...cleared, lines: [line("p2")] }, STAFF, NOW), t.queueCheck?.send);
  // Only staff saying what they found ends it.
  assert.equal(forgetUnansweredSend(cleared).queueCheck, null);
});

test("opening another parked bill over a pending queue check asks with the danger confirm", () => {
  const t = openParkedBill(EMPTY_TICKET, { ...parked, pending_key: KEY, pending_by: "other-staff", pending_at: NOW.toISOString() }, WHO);
  assert.ok(t);
  assert.equal(ticketHasUncheckedSend(t), true, "open bills shows the 'not answered' confirm, not the plain replace one");
  assert.equal(ticketHasUncheckedSend(lost()), true);
  assert.equal(ticketHasUncheckedSend(EMPTY_TICKET), false);
  // After staff confirm, the other bill replaces it; parking first keeps the record instead.
  assert.equal(openParkedBill(t, parked, WHO)?.queueCheck, null);
  assert.equal(ticketAfterPark({ ...t, lines: [line("p1")] })?.queueCheck, null, "the record went into the parked bill");
  assert.deepEqual(parkedSend({ ...t, lines: [line("p1")] }, STAFF, NOW), t.queueCheck?.send);
});

test("sign-out warns about what the device loses: a send in flight, an unanswered bill, unsent lines", () => {
  assert.equal(ticketSignOutWarning(EMPTY_TICKET), null);
  assert.match(ticketSignOutWarning({ ...EMPTY_TICKET, lines: [line("p1")] }) ?? "", /ยังไม่ได้ส่ง \(1 รายการ\)/);
  assert.match(ticketSignOutWarning(lost()) ?? "", /ยังไม่ได้รับคำตอบ/);
  assert.match(ticketSignOutWarning({ ...EMPTY_TICKET, unanswered: true, orderKey: { hash: "h", key: KEY } }) ?? "", /ยังไม่ได้รับคำตอบ/, "even with no lines left");
  const checking = openParkedBill(EMPTY_TICKET, { ...parked, pending_key: KEY, pending_by: "other-staff", pending_at: NOW.toISOString() }, WHO);
  assert.ok(checking);
  assert.match(ticketSignOutWarning(checking) ?? "", /ยังไม่ได้รับคำตอบ/);
  assert.match(ticketSignOutWarning({ ...EMPTY_TICKET, sending: true }) ?? "", /กำลังส่งบิล/);
});

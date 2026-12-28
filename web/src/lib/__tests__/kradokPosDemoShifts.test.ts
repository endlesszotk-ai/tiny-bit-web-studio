/**
 * Kradok POS demo: the sales round (shift), drawer cash in/out and shop expenses. The in-browser
 * demo server answers like the real routes (lib/pos/handlers.ts) and runs the real SQL rules of
 * pos_open_shift, pos_close_shift, pos_shift_totals, pos_drawer_cash, pos_record_cash_movement,
 * pos_record_shop_expense, pos_void_cash_movement, pos_void_shop_expense and pos_cash_log
 * (Line-direct-order @ 3aad793) on sample data.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createDemoPosServer } from "../../demos/kradok-pos/lib/demo-server/server.ts";
import type { PosCashLog, PosShift } from "../../demos/kradok-pos/lib/pos/types.ts";

const NOW = new Date("2026-12-17T10:00:00.000Z");
/** Sequential UUIDs. The open round #1 takes the first one when the server is made. */
function ids() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}
const server = (options: Parameters<typeof createDemoPosServer>[0] = {}) => createDemoPosServer({ now: () => NOW, newId: ids(), ...options });
type Server = ReturnType<typeof server>;
const body = async (response: Response) => (await response.json()) as Record<string, unknown>;
const errorCode = async (response: Response) => ((await body(response)).error as { code: string }).code;

let keyCounter = 0;
const newKey = () => `shift-key-${String(++keyCounter).padStart(10, "0")}`;
const post = (s: Server, path: string, payload: unknown, key: string | null = newKey()) =>
  s.handle(path, { method: "POST", headers: key ? { "Idempotency-Key": key } : {}, body: JSON.stringify(payload) });

const current = async (s: Server) => (await body(s.handle("/api/pos/session"))).current_shift as PosShift | null;
const shiftId = async (s: Server) => ((await current(s)) as PosShift).id;

const LEMON = "p-lemon-tea"; // 45 baht, no options
const sale = (extra: Record<string, unknown> = {}) => ({
  channel_code: "POS",
  service_mode: "TAKEAWAY",
  lines: [{ product_id: LEMON, quantity: 2, options: [] }],
  payment_method: "CASH",
  pay_now: true,
  cash_received_satang: 10_000,
  ...extra,
});

const cashIn = (s: Server, id: string, amount: number, key?: string | null) => post(s, `/api/pos/shifts/${id}/cash-movements`, { kind: "CASH_IN", amount_satang: amount, reason: "ทอนเพิ่ม" }, key);
const cashOut = (s: Server, id: string, amount: number, key?: string | null) => post(s, `/api/pos/shifts/${id}/cash-movements`, { kind: "CASH_OUT", amount_satang: amount, reason: "ซื้อน้ำแข็ง" }, key);

describe("Kradok POS demo: sales round (real SQL rules)", () => {
  test("round #1 is open at load with 0 float; opening another while it is open is SHIFT_ALREADY_OPEN", async () => {
    const s = server();
    const shift = (await current(s)) as PosShift;
    assert.equal(shift.shift_number, 1);
    assert.equal(shift.status, "OPEN");
    assert.equal(shift.opening_float_satang, 0);
    assert.equal(shift.expected_cash_now_satang, 0);
    const again = post(s, "/api/pos/shifts", { opening_float_satang: 0 });
    assert.equal(again.status, 409);
    assert.equal(await errorCode(again), "SHIFT_ALREADY_OPEN");
  });

  test("close with the exact count, then open round #2 with its float (0 to 20,000 baht)", async () => {
    const s = server();
    const id = await shiftId(s);
    const closed = post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 0 });
    assert.equal(closed.status, 200);
    assert.deepEqual(await body(closed), {
      shift_id: id,
      shift_number: 1,
      expected_cash_satang: 0,
      counted_cash_satang: 0,
      variance_satang: 0,
      needs_review: false,
      totals: {
        cash_sales_satang: 0,
        cash_refunds_satang: 0,
        promptpay_sales_satang: 0,
        platform_sales_satang: 0,
        order_count: 0,
        cancelled_order_count: 0,
        cash_in_satang: 0,
        cash_out_satang: 0,
        drawer_expenses_satang: 0,
      },
    });
    assert.equal(await current(s), null);
    assert.equal(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 0 }).status, 409);

    for (const bad of [-1, 2_000_001, 1.5, "100", null]) {
      const refused = post(s, "/api/pos/shifts", { opening_float_satang: bad });
      assert.equal(refused.status, 422, `float ${String(bad)}`);
    }
    const opened = post(s, "/api/pos/shifts", { opening_float_satang: 2_000_000 });
    assert.equal(opened.status, 201);
    const created = await body(opened);
    assert.equal(created.shift_number, 2);
    const next = (await current(s)) as PosShift;
    assert.equal(next.id, created.shift_id);
    assert.equal(next.opening_float_satang, 2_000_000);
    assert.equal(next.expected_cash_now_satang, 2_000_000);
  });

  test("a sale needs an open round, and a round with an unpaid order cannot close", async () => {
    const s = server();
    const id = await shiftId(s);
    const unpaid = (await body(post(s, "/api/pos/orders", sale({ pay_now: false, cash_received_satang: null })))).order as { order_id: string };
    const blocked = post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 0 });
    assert.equal(blocked.status, 409);
    assert.equal(await errorCode(blocked), "SHIFT_HAS_UNPAID_ORDERS");
    await body(post(s, `/api/pos/orders/${unpaid.order_id}/cancel`, { reason: "ลูกค้าเปลี่ยนใจ" }));
    assert.equal(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 0 }).status, 200);
    assert.equal(await errorCode(post(s, "/api/pos/orders", sale())), "SHIFT_REQUIRED");
  });

  test("a count that differs needs a note; staff closing with a variance leaves it for review", async () => {
    const s = server();
    const id = await shiftId(s);
    post(s, "/api/pos/orders", sale()); // 90 baht cash
    const noNote = post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 8_000 });
    assert.equal(noNote.status, 422);
    assert.equal(await errorCode(noNote), "NOTE_REQUIRED");
    assert.equal(await errorCode(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 8_000, note: "   " })), "NOTE_REQUIRED");
    assert.equal(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 8_000, note: "x".repeat(301) }).status, 422);
    const closed = await body(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 8_000, note: "ทอนผิด" }));
    assert.equal(closed.expected_cash_satang, 9_000);
    assert.equal(closed.variance_satang, -1_000);
    assert.equal(closed.needs_review, true);
  });

  test("an owner closing with a variance reviews it at once (needs_review false)", async () => {
    const s = server({ role: "OWNER" });
    const id = await shiftId(s);
    const closed = await body(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 500, note: "เงินเกิน" }));
    assert.equal(closed.variance_satang, 500);
    assert.equal(closed.needs_review, false);
  });

  test("round totals: cash, PromptPay and platform sales, cancelled orders, cash refunds against the round", async () => {
    const s = server({ role: "OWNER" });
    const id = await shiftId(s);
    post(s, "/api/pos/orders", sale()); // 90 cash
    const pp = (await body(post(s, "/api/pos/orders", sale({ payment_method: "PROMPTPAY", pay_now: false, cash_received_satang: null })))).order as { order_id: string };
    post(s, `/api/pos/orders/${pp.order_id}/confirm-payment`, { promptpay_reference: "REF123" }); // 90 PromptPay
    post(s, "/api/pos/orders", sale({ channel_code: "PLATFORM_A", payment_method: "PLATFORM", cash_received_satang: null, external_reference: "A-1" })); // 90 platform
    const refunded = (await body(post(s, "/api/pos/orders", sale({ lines: [{ product_id: LEMON, quantity: 1, options: [] }] })))).order as { order_id: string };
    assert.equal(post(s, `/api/pos/orders/${refunded.order_id}/cancel`, { reason: "ทำผิด" }).status, 200); // 45 cash, refunded in cash
    const shift = (await current(s)) as PosShift;
    assert.deepEqual(shift.totals, {
      cash_sales_satang: 13_500,
      cash_refunds_satang: 4_500,
      promptpay_sales_satang: 9_000,
      platform_sales_satang: 9_000,
      order_count: 3,
      cancelled_order_count: 1,
      cash_in_satang: 0,
      cash_out_satang: 0,
      drawer_expenses_satang: 0,
    });
    assert.equal(shift.expected_cash_now_satang, 9_000);
    const closed = await body(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 9_000 }));
    assert.equal(closed.variance_satang, 0);
  });
});

describe("Kradok POS demo: drawer cash in/out and expenses (real SQL rules)", () => {
  test("cash in and out change the drawer; taking out more than it holds is DRAWER_INSUFFICIENT", async () => {
    const s = server();
    const id = await shiftId(s);
    assert.equal(cashIn(s, id, 50_000).status, 201);
    const short = cashOut(s, id, 50_001);
    assert.equal(short.status, 422);
    assert.equal(await errorCode(short), "DRAWER_INSUFFICIENT");
    assert.equal(cashOut(s, id, 20_000).status, 201);
    const shift = (await current(s)) as PosShift;
    assert.equal(shift.totals.cash_in_satang, 50_000);
    assert.equal(shift.totals.cash_out_satang, 20_000);
    assert.equal(shift.expected_cash_now_satang, 30_000);
    const closed = await body(post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 30_000 }));
    assert.equal(closed.variance_satang, 0);
  });

  test("cash entry checks: kind, a positive amount, a reason, the key format, a UUID round", async () => {
    const s = server();
    const id = await shiftId(s);
    const path = `/api/pos/shifts/${id}/cash-movements`;
    assert.equal(post(s, path, { kind: "OTHER", amount_satang: 100, reason: "x" }).status, 422);
    assert.equal(post(s, path, { kind: "CASH_IN", amount_satang: 0, reason: "x" }).status, 422);
    assert.equal(post(s, path, { kind: "CASH_IN", amount_satang: 1_000_000_001, reason: "x" }).status, 422);
    assert.equal(post(s, path, { kind: "CASH_IN", amount_satang: 100, reason: " " }).status, 422);
    assert.equal(post(s, path, { kind: "CASH_IN", amount_satang: 100, reason: "x".repeat(201) }).status, 422);
    assert.equal(post(s, path, { kind: "CASH_IN", amount_satang: 100, reason: "x" }, "short").status, 422);
    assert.equal(post(s, "/api/pos/shifts/not-a-uuid/cash-movements", { kind: "CASH_IN", amount_satang: 100, reason: "x" }).status, 422);
    assert.equal(post(s, "/api/pos/shifts/00000000-0000-4000-8000-0000000000ff/cash-movements", { kind: "CASH_IN", amount_satang: 100, reason: "x" }).status, 404);
    assert.equal(cashIn(s, id, 100, null).status, 201); // the key is optional
  });

  test("a repeated key returns the first entry; the same key for a different entry is a conflict", async () => {
    const s = server();
    const id = await shiftId(s);
    const key = newKey();
    const first = await body(cashIn(s, id, 10_000, key));
    const replay = cashIn(s, id, 10_000, key);
    assert.equal(replay.status, 201);
    assert.equal((await body(replay)).id, first.id);
    assert.equal(((await current(s)) as PosShift).totals.cash_in_satang, 10_000);
    const conflict = cashIn(s, id, 20_000, key);
    assert.equal(conflict.status, 409);
    assert.equal(await errorCode(conflict), "IDEMPOTENCY_CONFLICT");
  });

  test("a closed round takes no cash entries or drawer expenses (SHIFT_CLOSED)", async () => {
    const s = server();
    const id = await shiftId(s);
    post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 0 });
    assert.equal(await errorCode(cashIn(s, id, 100)), "SHIFT_CLOSED");
    const expense = post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 100, paid_from: "DRAWER", shift_id: id });
    assert.equal(await errorCode(expense), "SHIFT_CLOSED");
  });

  test("a drawer expense comes out of the round's cash; one paid outside the drawer takes no round", async () => {
    const s = server();
    const id = await shiftId(s);
    cashIn(s, id, 10_000);
    const tooMuch = post(s, "/api/pos/expenses", { category: "INGREDIENTS", amount_satang: 10_001, paid_from: "DRAWER", shift_id: id });
    assert.equal(await errorCode(tooMuch), "DRAWER_INSUFFICIENT");
    const drawer = post(s, "/api/pos/expenses", { category: "INGREDIENTS", amount_satang: 4_000, paid_from: "DRAWER", shift_id: id, note: "นม" });
    assert.equal(drawer.status, 201);
    assert.equal(post(s, "/api/pos/expenses", { category: "NOPE", amount_satang: 100, paid_from: "OUTSIDE" }).status, 422);
    assert.equal(post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 100, paid_from: "DRAWER" }).status, 422);
    assert.equal(post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 100, paid_from: "OUTSIDE", shift_id: id }).status, 422);
    assert.equal(post(s, "/api/pos/expenses", { category: "RENT_UTILITIES", amount_satang: 500_000, paid_from: "OUTSIDE" }).status, 201);
    const shift = (await current(s)) as PosShift;
    assert.equal(shift.totals.drawer_expenses_satang, 4_000);
    assert.equal(shift.expected_cash_now_satang, 6_000);
  });

  test("the round log lists cash entries and drawer expenses (not outside ones); an empty log reports 0", async () => {
    const s = server();
    const id = await shiftId(s);
    const empty = s.handle(`/api/pos/shifts/${id}/cash-log`);
    assert.equal(empty.status, 200);
    assert.deepEqual(await body(empty), { entries: [], drawer_cash_satang: 0 });
    cashIn(s, id, 10_000);
    post(s, "/api/pos/expenses", { category: "PACKAGING", amount_satang: 1_500, paid_from: "DRAWER", shift_id: id });
    post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 900, paid_from: "OUTSIDE" });
    const log = (await body(s.handle(`/api/pos/shifts/${id}/cash-log`))) as unknown as PosCashLog;
    assert.deepEqual(log.entries.map((e) => [e.entry_type, e.amount_satang, e.label]), [["CASH_IN", 10_000, "ทอนเพิ่ม"], ["EXPENSE", 1_500, "PACKAGING"]]);
    assert.equal(log.drawer_cash_satang, 8_500);
    assert.equal(s.handle("/api/pos/shifts/not-a-uuid/cash-log").status, 422);
    assert.equal(s.handle("/api/pos/shifts/00000000-0000-4000-8000-0000000000ff/cash-log").status, 404);
  });

  test("cancelling an entry is for the owner or a manager: staff get 403 FORBIDDEN", async () => {
    const s = server();
    const id = await shiftId(s);
    const entry = await body(cashIn(s, id, 10_000));
    const denied = post(s, `/api/pos/cash-movements/${entry.id}/void`, { reason: "ใส่ผิด" });
    assert.equal(denied.status, 403);
    assert.equal(await errorCode(denied), "FORBIDDEN");
    const expense = await body(post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 100, paid_from: "DRAWER", shift_id: id }));
    assert.equal(post(s, `/api/pos/expenses/${expense.id}/void`, { reason: "ใส่ผิด" }).status, 403);
  });

  test("owner cancels: a reason is needed, once only, and not cash in that was already paid out", async () => {
    const s = server({ role: "OWNER" });
    const id = await shiftId(s);
    const put = await body(cashIn(s, id, 10_000));
    cashOut(s, id, 6_000);
    assert.equal(post(s, `/api/pos/cash-movements/${put.id}/void`, { reason: " " }).status, 422);
    const short = post(s, `/api/pos/cash-movements/${put.id}/void`, { reason: "ใส่ผิด" });
    assert.equal(await errorCode(short), "DRAWER_INSUFFICIENT");
    const small = await body(cashIn(s, id, 1_000));
    const ok = post(s, `/api/pos/cash-movements/${small.id}/void`, { reason: "ใส่ผิด" });
    assert.equal(ok.status, 200);
    assert.deepEqual(await body(ok), { ok: true });
    assert.equal(await errorCode(post(s, `/api/pos/cash-movements/${small.id}/void`, { reason: "ใส่ผิด" })), "ALREADY_VOIDED");
    const log = (await body(s.handle(`/api/pos/shifts/${id}/cash-log`))) as unknown as PosCashLog;
    assert.equal(log.entries.length, 3);
    assert.equal(log.entries[2].voided_at, NOW.toISOString());
    assert.equal(log.drawer_cash_satang, 4_000);

    const expense = await body(post(s, "/api/pos/expenses", { category: "OTHER", amount_satang: 1_000, paid_from: "DRAWER", shift_id: id }));
    post(s, `/api/pos/shifts/${id}/close`, { counted_cash_satang: 3_000 });
    assert.equal(await errorCode(post(s, `/api/pos/expenses/${expense.id}/void`, { reason: "ใส่ผิด" })), "SHIFT_CLOSED");
  });
});

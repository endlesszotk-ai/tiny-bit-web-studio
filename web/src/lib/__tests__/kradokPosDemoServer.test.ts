/**
 * Kradok POS demo: the in-browser demo server answers like the real POS routes for what the
 * screens use (lib/pos/handlers.ts, staff-auth getStaffSession), and runs the real SQL rules of
 * pos_create_order, pos_confirm_payment and pos_cancel_order on sample data.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createDemoPosServer, DEMO_STAFF_NAME, SAMPLE_CHANNELS } from "../../demos/kradok-pos/lib/demo-server/server.ts";
import { permissionsForRole } from "../../demos/kradok-pos/lib/staff-auth/permissions.ts";
import type { PosChannel } from "../../demos/kradok-pos/lib/pos/types.ts";
import { SAMPLE_CATALOG_ROWS } from "../../demos/line-ordering/data/sampleShop.ts";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const server = (options: Parameters<typeof createDemoPosServer>[0] = {}) => createDemoPosServer({ now: () => NOW, ...options });
const body = async (response: Response) => (await response.json()) as Record<string, unknown>;

const PLATFORM: PosChannel = { id: "demo-channel-platform", code: "PLATFORM_A", name: "แพลตฟอร์ม A", kind: "PLATFORM", is_active: true, gp_percent: 30 };
const COUNTER_ONLY = SAMPLE_CHANNELS.filter((c) => c.kind !== "PLATFORM");

describe("Kradok POS demo server", () => {
  test("the sample staff member is signed in with the real STAFF permissions and no email", async () => {
    const response = server().handle("/api/admin/session");
    assert.equal(response.status, 200);
    const session = await body(response);
    assert.equal(session.role, "STAFF");
    assert.equal(session.email, null);
    assert.deepEqual(session.permissions, [...permissionsForRole("STAFF")]);
    assert.ok((session.permissions as string[]).includes("use_pos"));
    assert.equal(DEMO_STAFF_NAME, "พนักงานตัวอย่าง");
  });

  test("the POS session lists the counter and แพลตฟอร์ม A (no LINE), an open round #1 at 0 float and the receipt name", async () => {
    const session = await body(server().handle("/api/pos/session"));
    assert.equal(session.pos_mode, "on");
    assert.equal(session.module_platforms, true);
    const channels = session.channels as PosChannel[];
    assert.deepEqual(channels.map((c) => c.code), ["POS", "PLATFORM_A"]);
    assert.equal(channels[1].name, "แพลตฟอร์ม A");
    const shift = session.current_shift as { shift_number: number; status: string; opened_at: string; opening_float_satang: number };
    assert.equal(shift.shift_number, 1);
    assert.equal(shift.status, "OPEN");
    assert.equal(shift.opened_at, NOW.toISOString());
    assert.equal(shift.opening_float_satang, 0);
    assert.deepEqual(session.receipt, { shop_name: "Demo Tea Bar", address: null, footer: null });
  });

  test("a platform channel shows only with the platform module on, and STAFF never sees its GP", async () => {
    const channels = [...COUNTER_ONLY, PLATFORM];
    const off = await body(server({ channels, settings: { pos_mode: "on", module_platforms: false } }).handle("/api/pos/session"));
    assert.deepEqual((off.channels as PosChannel[]).map((c) => c.code), ["POS"]);
    const on = await body(server({ channels, settings: { pos_mode: "on", module_platforms: true } }).handle("/api/pos/session"));
    const list = on.channels as PosChannel[];
    assert.deepEqual(list.map((c) => c.code), ["POS", "PLATFORM_A"]);
    assert.ok(list.every((c) => c.gp_percent === null));
  });

  test("the POS module switched off (or owner-only for staff) answers 404 like a missing route", async () => {
    for (const pos_mode of ["off", "owner_only"] as const) {
      const s = server({ settings: { pos_mode, module_platforms: false } });
      assert.equal(s.handle("/api/pos/session").status, 404);
      assert.equal(s.handle("/api/pos/menu?channel=POS").status, 404);
    }
    assert.equal(server({ role: "OWNER", settings: { pos_mode: "owner_only", module_platforms: false } }).handle("/api/pos/session").status, 200);
  });

  test("the counter menu is the sample menu built by the real catalog builder", async () => {
    const response = server().handle("/api/pos/menu?channel=POS");
    assert.equal(response.status, 200);
    const menu = await body(response);
    assert.deepEqual(menu.channel, { code: "POS", name: "POS", kind: "POS" });
    const catalog = menu.catalog as { products: Array<{ id: string }> };
    const activeProducts = SAMPLE_CATALOG_ROWS.products.filter((p) => p.is_active);
    assert.ok(catalog.products.length > 0);
    assert.ok(catalog.products.length <= activeProducts.length);
  });

  test("menu channel rules: bad code 422, platform with the module off 404, LINE 404", async () => {
    const bad = server().handle("/api/pos/menu?channel=pos");
    assert.equal(bad.status, 422);
    assert.equal(((await body(bad)).error as { code: string }).code, "VALIDATION_FAILED");
    assert.equal(server({ settings: { pos_mode: "on", module_platforms: false } }).handle("/api/pos/menu?channel=PLATFORM_A").status, 404);
    assert.equal(server({ settings: { pos_mode: "on", module_platforms: true } }).handle("/api/pos/menu?channel=LINE").status, 404);
    assert.equal(server({ settings: { pos_mode: "on", module_platforms: true } }).handle("/api/pos/menu?channel=NOPE").status, 404);
  });


  test("anything the screens do not use yet answers 404 (shift screens come in a later step)", () => {
    assert.equal(server().handle("/api/pos/shifts").status, 404);
    assert.equal(server().handle("/api/pos/orders/x", { method: "DELETE" }).status, 404);
  });
});

/** Sequential UUIDs so tests can name the orders they made. */
/** Sequential UUIDs. The open round #1 takes the first one when the server is made, so the first order gets ...002. */
function ids() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}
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
let keyCounter = 0;
const post = (s: ReturnType<typeof server>, path: string, payload: unknown, key = `demo-key-${String(++keyCounter).padStart(10, "0")}`) =>
  s.handle(path, { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(payload) });
const errorCode = async (response: Response) => ((await body(response)).error as { code: string }).code;

describe("Kradok POS demo server: orders and payment (real SQL rules)", () => {
  test("a cash sale paid now completes at once, with change, order #1 and queue #1", async () => {
    const s = server({ newId: ids() });
    const response = post(s, "/api/pos/orders", sale());
    assert.equal(response.status, 201);
    const order = (await body(response)).order as Record<string, unknown>;
    assert.deepEqual(order, {
      order_id: "00000000-0000-4000-8000-000000000002",
      order_number: 1,
      queue_number: 1,
      total_satang: 9_000,
      change_satang: 1_000,
      status: "COMPLETED",
      replayed: false,
    });
  });

  test("cash below the total is CASH_INSUFFICIENT; a missing Idempotency-Key is a validation error", async () => {
    const s = server({ newId: ids() });
    const short = post(s, "/api/pos/orders", sale({ cash_received_satang: 8_999 }));
    assert.equal(short.status, 422);
    assert.equal(await errorCode(short), "CASH_INSUFFICIENT");
    const noKey = s.handle("/api/pos/orders", { method: "POST", body: JSON.stringify(sale()) });
    assert.equal(noKey.status, 422);
    assert.equal(await errorCode(noKey), "VALIDATION_FAILED");
  });

  test("the same key and body replays the order (200); the same key with another body conflicts", async () => {
    const s = server({ newId: ids() });
    const key = "replay-key-0000000001";
    assert.equal(post(s, "/api/pos/orders", sale(), key).status, 201);
    const again = post(s, "/api/pos/orders", sale(), key);
    assert.equal(again.status, 200);
    const replay = (await body(again)).order as { order_number: number; replayed: boolean };
    assert.equal(replay.order_number, 1);
    assert.equal(replay.replayed, true);
    const other = post(s, "/api/pos/orders", sale({ service_mode: "DINE_IN" }), key);
    assert.equal(other.status, 409);
    assert.equal(s.book.orders.length, 1);
  });

  test("PromptPay paid later waits for payment, then staff confirm it and it completes", async () => {
    const s = server({ newId: ids() });
    const created = (await body(post(s, "/api/pos/orders", sale({ payment_method: "PROMPTPAY", pay_now: false, cash_received_satang: null })))).order as { order_id: string; status: string };
    assert.equal(created.status, "AWAITING_PAYMENT");
    const active = await body(s.handle("/api/pos/orders?status=ACTIVE"));
    assert.equal((active.orders as unknown[]).length, 1);
    const confirmed = post(s, `/api/pos/orders/${created.order_id}/confirm-payment`, { promptpay_reference: "REF123" });
    assert.equal(confirmed.status, 200);
    assert.equal((await body(confirmed)).status, "COMPLETED");
    const again = await body(post(s, `/api/pos/orders/${created.order_id}/confirm-payment`, {}));
    assert.equal(again.replayed, true);
    const empty = await body(s.handle("/api/pos/orders?status=ACTIVE"));
    assert.equal((empty.orders as unknown[]).length, 0);
  });

  test("a cash order paid later needs enough cash at confirm", async () => {
    const s = server({ newId: ids() });
    const created = (await body(post(s, "/api/pos/orders", sale({ pay_now: false, cash_received_satang: null })))).order as { order_id: string };
    const short = post(s, `/api/pos/orders/${created.order_id}/confirm-payment`, { cash_received_satang: 5_000 });
    assert.equal(await errorCode(short), "CASH_INSUFFICIENT");
    const ok = await body(post(s, `/api/pos/orders/${created.order_id}/confirm-payment`, { cash_received_satang: 10_000 }));
    assert.equal(ok.change_satang, 1_000);
  });

  test("แพลตฟอร์ม A: counter prices, a reference is required and must be unique, payment is PLATFORM paid now", async () => {
    const s = server({ newId: ids() });
    const platform = (extra: Record<string, unknown> = {}) => sale({ channel_code: "PLATFORM_A", payment_method: "PLATFORM", cash_received_satang: null, ...extra });
    const noRef = post(s, "/api/pos/orders", platform());
    assert.equal(noRef.status, 422);
    assert.equal(await errorCode(noRef), "REFERENCE_REQUIRED");
    const later = post(s, "/api/pos/orders", platform({ external_reference: "A-1", pay_now: false }));
    assert.equal(await errorCode(later), "PAYMENT_METHOD_NOT_ALLOWED");
    const cash = post(s, "/api/pos/orders", platform({ external_reference: "A-1", payment_method: "CASH", cash_received_satang: 10_000 }));
    assert.equal(await errorCode(cash), "PAYMENT_METHOD_NOT_ALLOWED");
    const ok = post(s, "/api/pos/orders", platform({ external_reference: "A-1" }));
    assert.equal(ok.status, 201);
    const order = (await body(ok)).order as { total_satang: number; status: string };
    assert.equal(order.total_satang, 9_000);
    assert.equal(order.status, "COMPLETED");
    const dup = post(s, "/api/pos/orders", platform({ external_reference: "a-1" }));
    assert.equal(dup.status, 409);
    assert.equal(await errorCode(dup), "DUPLICATE_REFERENCE");
    const menu = await body(s.handle("/api/pos/menu?channel=PLATFORM_A"));
    const counter = await body(s.handle("/api/pos/menu?channel=POS"));
    assert.deepEqual(menu.catalog, counter.catalog);
  });

  test("discounts: STAFF cannot give a manual discount, there are no sample promo codes, no members", async () => {
    const s = server({ newId: ids() });
    const manual = post(s, "/api/pos/orders", sale({ manual_discount_satang: 500, discount_reason: "ลูกค้าประจำ" }));
    assert.equal(await errorCode(manual), "DISCOUNT_FORBIDDEN");
    const promo = post(s, "/api/pos/orders", sale({ promo_code: "SAVE10" }));
    assert.equal(await errorCode(promo), "PROMO_INVALID");
    const member = post(s, "/api/pos/orders", sale({ member_customer_id: "00000000-0000-4000-8000-0000000000aa" }));
    assert.equal(member.status, 404);
    assert.equal(await errorCode(member), "MEMBER_NOT_FOUND");
    assert.equal(s.handle("/api/pos/members?phone=0812345678").status, 404);
    assert.equal(s.book.orders.length, 0);
  });

  test("an unknown or changed menu item is CART_CHANGED", async () => {
    const s = server({ newId: ids() });
    const gone = post(s, "/api/pos/orders", sale({ lines: [{ product_id: "p-not-on-menu", quantity: 1, options: [] }] }));
    assert.equal(gone.status, 409);
    assert.equal(await errorCode(gone), "CART_CHANGED");
  });

  test("cancel: staff may cancel an unpaid order, but a paid one needs OWNER or MANAGER (refund in full)", async () => {
    const s = server({ newId: ids() });
    const unpaid = (await body(post(s, "/api/pos/orders", sale({ pay_now: false, cash_received_satang: null })))).order as { order_id: string };
    const cancelled = await body(post(s, `/api/pos/orders/${unpaid.order_id}/cancel`, { reason: "ลูกค้าเปลี่ยนใจ" }));
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(cancelled.refund_id, null);
    const paid = (await body(post(s, "/api/pos/orders", sale()))).order as { order_id: string };
    const forbidden = post(s, `/api/pos/orders/${paid.order_id}/cancel`, { reason: "ทำผิด" });
    assert.equal(forbidden.status, 403);
    assert.equal(await errorCode(forbidden), "CANCEL_FORBIDDEN");
    const noReason = post(s, `/api/pos/orders/${paid.order_id}/cancel`, { reason: " " });
    assert.equal(noReason.status, 422);

    const owner = server({ newId: ids(), role: "OWNER" });
    const ownerPaid = (await body(post(owner, "/api/pos/orders", sale()))).order as { order_id: string };
    const refunded = await body(post(owner, `/api/pos/orders/${ownerPaid.order_id}/cancel`, { reason: "ทำผิด" }));
    assert.equal(refunded.status, "CANCELLED");
    assert.equal(refunded.refunded_satang, 9_000);
    const detail = (await body(owner.handle(`/api/pos/orders/${ownerPaid.order_id}`))).order as { payment_status: string };
    assert.equal(detail.payment_status, "REFUNDED");
  });

  test("the order list: completed newest first, filtered by channel, and order detail by id", async () => {
    const s = server({ newId: ids() });
    post(s, "/api/pos/orders", sale());
    post(s, "/api/pos/orders", sale({ channel_code: "PLATFORM_A", payment_method: "PLATFORM", cash_received_satang: null, external_reference: "A-9" }));
    const done = await body(s.handle("/api/pos/orders?status=COMPLETED"));
    assert.deepEqual((done.orders as Array<{ order_number: number }>).map((o) => o.order_number), [2, 1]);
    const platformOnly = await body(s.handle("/api/pos/orders?status=COMPLETED&channel=PLATFORM_A"));
    assert.deepEqual((platformOnly.orders as Array<{ order_number: number }>).map((o) => o.order_number), [2]);
    assert.equal(s.handle("/api/pos/orders?status=NOPE").status, 422);
    assert.equal(s.handle("/api/pos/orders/not-a-uuid").status, 404);
    const detail = s.handle("/api/pos/orders/00000000-0000-4000-8000-000000000002");
    assert.equal(detail.status, 200);
    const order = (await body(detail)).order as { order_number: number; lines: unknown[]; change_satang: number };
    assert.equal(order.order_number, 1);
    assert.equal(order.lines.length, 1);
    assert.equal(order.change_satang, 1_000);
  });

  test("open bills: a counter order paid later is listed as AWAITING_PAYMENT with counter=1", async () => {
    const s = server({ newId: ids() });
    post(s, "/api/pos/orders", sale());
    post(s, "/api/pos/orders", sale({ payment_method: "PROMPTPAY", pay_now: false, cash_received_satang: null }));
    const unpaid = await body(s.handle("/api/pos/orders?status=AWAITING_PAYMENT&counter=1"));
    assert.deepEqual((unpaid.orders as Array<{ order_number: number; status: string }>).map((o) => [o.order_number, o.status]), [[2, "AWAITING_PAYMENT"]]);
    assert.equal(unpaid.next_before, null);
    assert.equal(s.handle("/api/pos/orders?status=AWAITING_PAYMENT&counter=0").status, 422);
  });

  test("receipt history: one Bangkok day, search by order or queue number, bad date or cursor is 422", async () => {
    let clock = new Date("2026-12-16T16:30:00.000Z"); // 23:30 on 16 Dec in Bangkok
    const s = createDemoPosServer({ now: () => clock, newId: ids() });
    post(s, "/api/pos/orders", sale());
    clock = new Date("2026-12-16T17:30:00.000Z"); // 00:30 on 17 Dec in Bangkok: queue starts again
    post(s, "/api/pos/orders", sale());
    post(s, "/api/pos/orders", sale());
    const numbers = async (query: string) =>
      ((await body(s.handle(`/api/pos/orders?${query}`))).orders as Array<{ order_number: number; queue_number: number }>).map((o) => [o.order_number, o.queue_number]);
    assert.deepEqual(await numbers("status=COMPLETED&counter=1&date=2026-12-16"), [[1, 1]]);
    assert.deepEqual(await numbers("status=COMPLETED&counter=1&date=2026-12-17"), [[3, 2], [2, 1]]);
    assert.deepEqual(await numbers("status=ALL&counter=1&q=1"), [[2, 1], [1, 1]]);
    assert.deepEqual(await numbers("status=ALL&counter=1&q=003"), [[3, 2]]);
    assert.deepEqual(await numbers("status=CANCELLED&counter=1"), []);
    assert.equal(s.handle("/api/pos/orders?status=COMPLETED&date=2026-02-30").status, 422);
    assert.equal(s.handle("/api/pos/orders?status=COMPLETED&q=abc").status, 422);
    assert.equal(s.handle("/api/pos/orders?status=ACTIVE&before=5").status, 422);
  });

  test("receipt history pages: 100 orders a page, next_before is the last order number", async () => {
    const s = server({ newId: ids() });
    for (let i = 0; i < 101; i += 1) post(s, "/api/pos/orders", sale());
    const first = await body(s.handle("/api/pos/orders?status=COMPLETED&counter=1"));
    const firstOrders = first.orders as Array<{ order_number: number }>;
    assert.equal(firstOrders.length, 100);
    assert.equal(firstOrders[0].order_number, 101);
    assert.equal(first.next_before, 2);
    const second = await body(s.handle("/api/pos/orders?status=COMPLETED&counter=1&before=2"));
    assert.deepEqual((second.orders as Array<{ order_number: number }>).map((o) => o.order_number), [1]);
    assert.equal(second.next_before, null);
  });

  test("a sale needs an open round (SHIFT_REQUIRED) when the round is closed", async () => {
    const s = server({ newId: ids() });
    const shiftId = (s.shifts.currentShift() as { id: string }).id;
    assert.equal(post(s, `/api/pos/shifts/${shiftId}/close`, { counted_cash_satang: 0 }).status, 200);
    const response = post(s, "/api/pos/orders", sale());
    assert.equal(await errorCode(response), "SHIFT_REQUIRED");
  });
});

import assert from "node:assert/strict";
import test from "node:test";
import { pixelToPoint, SHOP_PIXEL } from "../../demos/line-ordering/data/sampleMap.ts";
import { createDemoServer, type DemoQuoteRequest } from "../../demos/line-ordering/lib/demo-server/server.ts";
import {
  SAMPLE_QR_TEXT,
  UNPAID_ORDER_MINUTES,
  LATE_SLIP_WINDOW_MS,
  closeChainsDelivery,
  deliveryAfterSkippedBooking,
  deliveryStepsBeforeClose,
} from "../../demos/line-ordering/lib/demo-server/orders.ts";
import { DEFAULT_NOT_RECEIVED_REASON } from "../../demos/line-ordering/lib/payments/slip-check-view.ts";
import { sampleSlipLines } from "../../demos/line-ordering/lib/sample-slip/draw.ts";
import type { CustomerOrderView, CustomerPaymentView } from "../../demos/line-ordering/lib/customer-orders/client.ts";

const START = Date.parse("2026-12-17T10:00:00.000Z");
const KEY = "demo-key-0000000001";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

function setup() {
  let now = START;
  const server = createDemoServer(undefined, () => new Date(now));
  return { server, advance: (ms: number) => (now += ms) };
}

async function quoteFor(server: ReturnType<typeof createDemoServer>, extra: Partial<DemoQuoteRequest> = {}) {
  const product = server.getCatalog().products.find((p) => p.option_groups.every((g) => g.min_selections === 0));
  assert.ok(product);
  const pin = pixelToPoint({ x: SHOP_PIXEL.x + 300, y: SHOP_PIXEL.y });
  const answer = await server.quote({
    lines: [{ product_id: product.id, quantity: 2, options: [], note: "หวานน้อย" }],
    promo_code: null,
    recipient_name: "ลูกค้าตัวอย่าง",
    recipient_phone: "0812345678",
    address_text: "ที่อยู่ตัวอย่าง",
    lat: pin.lat,
    lng: pin.lng,
    handoff_method: "LEAVE_AT_LOCATION",
    delivery_instructions: null,
    ...extra,
  } as DemoQuoteRequest);
  assert.equal(answer.status, 200);
  assert.ok(answer.body.kind === "QUOTE");
  return answer.body;
}

async function placed(server: ReturnType<typeof createDemoServer>, key = KEY) {
  const quote = await quoteFor(server);
  const created = server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, key);
  assert.equal(created.status, 201);
  return { quote, orderId: (created.body as { order: { order_id: string } }).order.order_id };
}

const payment = (server: ReturnType<typeof createDemoServer>, id: string) => server.getPayment(id).body as CustomerPaymentView;
const order = (server: ReturnType<typeof createDemoServer>, id: string) => (server.getOrder(id).body as { order: CustomerOrderView }).order;
const slip = (bytes: Uint8Array<ArrayBuffer> = PNG) => new Blob([bytes], { type: "image/png" });

test("confirming a quote creates one order for the quoted total; a retry with the same key replays it", async () => {
  const { server } = setup();
  const { quote, orderId } = await placed(server);
  const view = order(server, orderId);
  assert.equal(view.status, "AWAITING_PAYMENT");
  assert.equal(view.order_number, 101);
  assert.equal(view.total_satang, quote.total_satang);
  assert.equal(view.lines[0].customer_note, "หวานน้อย");
  const replay = server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, KEY);
  assert.equal(replay.status, 200);
  assert.equal((replay.body as { replayed: boolean }).replayed, true);
  const other = server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, "another-key-000000001");
  assert.deepEqual(other.body, { error: { code: "ALREADY_ORDERED" } });
});

test("an order is refused for another total, an expired quote, a reused key or a bad key", async () => {
  const { server, advance } = setup();
  const quote = await quoteFor(server);
  assert.deepEqual(server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang + 100 }, KEY).body, { error: { code: "TOTAL_CHANGED" } });
  assert.deepEqual(server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, "short").body, { error: { code: "IDEMPOTENCY_KEY_REQUIRED" } });
  assert.deepEqual(server.createOrder({ quote_id: "nope", confirmed_total_satang: 100 }, KEY).body, { error: { code: "NOT_FOUND" } });
  const ok = server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, KEY);
  assert.equal(ok.status, 201);
  const second = await quoteFor(server);
  assert.deepEqual(server.createOrder({ quote_id: second.quote_id, confirmed_total_satang: second.total_satang }, KEY).body, { error: { code: "IDEMPOTENCY_CONFLICT" } });
  advance(5 * 60_000);
  assert.deepEqual(server.createOrder({ quote_id: second.quote_id, confirmed_total_satang: second.total_satang }, "fresh-key-0000000001").body, { error: { code: "QUOTE_EXPIRED" } });
});

test("a fee request with no fee from the shop cannot become an order", async () => {
  const { server } = setup();
  // Outside the drawn map the real decision falls back to "the shop sets the fee".
  const far = pixelToPoint({ x: SHOP_PIXEL.x + 1e6, y: SHOP_PIXEL.y });
  const answer = await server.quote({ ...(await quoteBody(server)), lat: far.lat, lng: far.lng });
  assert.equal(answer.status, 200);
  assert.ok(answer.body.kind === "DELIVERY_FEE_REQUIRED");
  const id = answer.body.request.request_id;
  assert.deepEqual(server.createOrder({ fee_request_id: id, confirmed_total_satang: 100 }, KEY).body, { error: { code: "INVALID_STATE" } });
});

async function quoteBody(server: ReturnType<typeof createDemoServer>): Promise<DemoQuoteRequest> {
  const product = server.getCatalog().products.find((p) => p.option_groups.every((g) => g.min_selections === 0));
  assert.ok(product);
  return {
    lines: [{ product_id: product.id, quantity: 1, options: [] }],
    promo_code: null,
    recipient_name: "ลูกค้าตัวอย่าง",
    recipient_phone: "0812345678",
    address_text: "ที่อยู่ตัวอย่าง",
    handoff_method: "HAND_TO_RECIPIENT",
  } as DemoQuoteRequest;
}

test("the payment page gets a sample QR that is not a PromptPay code, a 15-minute deadline and cancel", async () => {
  const { server } = setup();
  const { orderId } = await placed(server);
  const view = payment(server, orderId);
  assert.equal(view.promptpay?.qr_payload, SAMPLE_QR_TEXT);
  // A PromptPay (EMVCo) payload starts with "000201"; the sample text does not, and holds no digits of an account.
  assert.ok(!SAMPLE_QR_TEXT.startsWith("000201"));
  assert.doesNotMatch(SAMPLE_QR_TEXT, /\d/);
  assert.equal(view.pay_by, new Date(START + UNPAID_ORDER_MINUTES * 60_000).toISOString());
  assert.equal(view.payment.can_submit_proof, true);
  assert.equal(view.payment.can_cancel, true);
  assert.deepEqual(server.shopActions(orderId), []);
});

test("a slip is checked by its bytes and size, and only moves the payment to UNDER_REVIEW", async () => {
  const { server } = setup();
  const { orderId } = await placed(server);
  assert.deepEqual((await server.submitProof(orderId, new Blob(["not an image"]), KEY)).body, { error: { code: "UNSUPPORTED_MEDIA_TYPE" } });
  assert.deepEqual((await server.submitProof(orderId, slip(new Uint8Array(5 * 1024 * 1024 + 1)), KEY)).body, { error: { code: "REQUEST_TOO_LARGE" } });
  const sent = await server.submitProof(orderId, slip(), KEY);
  assert.equal(sent.status, 201);
  const view = payment(server, orderId);
  assert.equal(view.payment.status, "UNDER_REVIEW");
  assert.equal(view.payment.order_status, "AWAITING_PAYMENT");
  assert.equal(view.payment.can_cancel, false);
  assert.equal(view.payment.can_submit_proof, false);
  assert.equal(view.promptpay, null);
  assert.deepEqual(server.cancelOrder(orderId).body, { error: { code: "ORDER_NOT_CANCELLABLE" } });
  assert.deepEqual(server.shopActions(orderId), ["PAYMENT_RECEIVED", "PAYMENT_NOT_RECEIVED"]);
});

test("the shop's 'received' makes it PAID and CONFIRMED, then the admin order steps run in the real order", async () => {
  const { server } = setup();
  const { orderId } = await placed(server);
  await server.submitProof(orderId, slip(), KEY);
  assert.equal(server.shopAct(orderId, "START_PREPARING"), false);
  assert.equal(server.shopAct(orderId, "PAYMENT_RECEIVED"), true);
  assert.equal(payment(server, orderId).payment.status, "PAID");
  const steps: Array<[Parameters<typeof server.shopAct>[1], string]> = [
    ["START_PREPARING", "PREPARING"],
    ["READY_FOR_HANDOFF", "READY_FOR_HANDOFF"],
    ["COMPLETE", "COMPLETED"],
  ];
  assert.equal(order(server, orderId).status, "CONFIRMED");
  for (const [action, next] of steps) {
    assert.deepEqual(server.shopActions(orderId), [action]);
    assert.equal(server.shopAct(orderId, action), true);
    assert.equal(order(server, orderId).status, next);
  }
  assert.equal(order(server, orderId).delivery?.status, "DELIVERED");
  assert.deepEqual(server.shopActions(orderId), []);
});

test("the shop's 'not received' rejects the slip with the real reason and gives a fresh 15 minutes", async () => {
  const { server, advance } = setup();
  const { orderId } = await placed(server);
  advance(10 * 60_000);
  await server.submitProof(orderId, slip(), KEY);
  advance(60_000);
  assert.equal(server.shopAct(orderId, "PAYMENT_NOT_RECEIVED"), true);
  const view = payment(server, orderId);
  assert.equal(view.payment.status, "REJECTED");
  assert.equal(view.payment.rejection_reason, DEFAULT_NOT_RECEIVED_REASON);
  assert.equal(view.payment.can_submit_proof, true);
  // The real pop-up lets staff edit the message; it cannot be sent empty.
  await server.submitProof(orderId, slip(), "demo-key-0000000002");
  assert.equal(server.shopAct(orderId, "PAYMENT_NOT_RECEIVED", "   "), false);
  assert.equal(server.shopAct(orderId, "PAYMENT_NOT_RECEIVED", "ยอดไม่ตรง กรุณาโอนใหม่"), true);
  assert.equal(payment(server, orderId).payment.rejection_reason, "ยอดไม่ตรง กรุณาโอนใหม่");
  assert.equal(view.payment.can_submit_proof, true);
  assert.equal(view.pay_by, new Date(START + 11 * 60_000 + UNPAID_ORDER_MINUTES * 60_000).toISOString());
});

test("an unpaid order is cancelled after 15 minutes; one late slip may still go within 24 hours", async () => {
  const { server, advance } = setup();
  const { orderId } = await placed(server);
  advance(UNPAID_ORDER_MINUTES * 60_000);
  let view = payment(server, orderId);
  assert.equal(view.payment.order_status, "CANCELLED");
  assert.equal(view.payment.late_slip_allowed, true);
  assert.equal(view.payment.can_cancel, false);
  assert.equal(view.promptpay, null);
  await server.submitProof(orderId, slip(), KEY);
  view = payment(server, orderId);
  assert.equal(view.payment.status, "UNDER_REVIEW");
  assert.equal(view.payment.late_slip_sent, true);
  assert.deepEqual(server.shopActions(orderId), ["REVIVE_LATE", "PAYMENT_NOT_RECEIVED"]);
  assert.equal(order(server, orderId).delivery?.status, "CANCELLED");
  assert.equal(server.shopAct(orderId, "REVIVE_LATE"), true);
  assert.equal(order(server, orderId).status, "CONFIRMED");
  assert.notEqual(order(server, orderId).delivery?.status, "CANCELLED");
});

test("no late slip after 24 hours, and a cancelled order stays cancelled", async () => {
  const { server, advance } = setup();
  const late = await placed(server);
  advance(UNPAID_ORDER_MINUTES * 60_000 + LATE_SLIP_WINDOW_MS + 1);
  assert.equal(payment(server, late.orderId).payment.can_submit_proof, false);
  assert.deepEqual((await server.submitProof(late.orderId, slip(), KEY)).body, { error: { code: "ORDER_NOT_AWAITING_PAYMENT" } });
  const cancelled = await placed(server, "second-key-000000001");
  assert.equal(server.cancelOrder(cancelled.orderId).status, 200);
  assert.equal(payment(server, cancelled.orderId).payment.order_status, "CANCELLED");
  assert.equal(payment(server, cancelled.orderId).payment.late_slip_allowed, false);
});

test("the sample slip says it is a demo and not a real transfer", () => {
  const lines = sampleSlipLines({ orderNumber: 101, amountSatang: 12_000, shopName: "Demo Tea Bar", at: new Date(START) });
  assert.equal(lines[0], "สลิปตัวอย่าง (เดโม่)");
  assert.equal(lines[1], "ไม่ใช่การโอนเงินจริง");
  assert.ok(lines.includes("ออเดอร์ #101"));
  assert.match(lines[2], /120/);
  // 18:00 UTC is already the next day (01:00) in Bangkok, whatever the machine's zone is.
  const late = sampleSlipLines({ orderNumber: 1, amountSatang: 100, shopName: "Demo Tea Bar", at: new Date("2026-12-17T18:00:00.000Z") });
  assert.ok(late.some((line) => line.includes("18") && line.includes("01:00")), late.join(" | "));
});

test("closing an order chains the real delivery steps; an external rider waits for booking, which the demo skips", () => {
  // Copied real rule.
  assert.deepEqual(deliveryStepsBeforeClose({ method: "IN_HOUSE", status: "PENDING" }).map((x) => x.to), ["IN_TRANSIT", "DELIVERED"]);
  assert.deepEqual(deliveryStepsBeforeClose({ method: "EXTERNAL", status: "BOOKED" }).map((x) => x.to), ["IN_TRANSIT", "DELIVERED"]);
  assert.deepEqual(deliveryStepsBeforeClose({ method: "EXTERNAL", status: "WAITING_FOR_MANUAL_BOOKING" }), []);
  assert.deepEqual(deliveryStepsBeforeClose({ method: "PICKUP", status: "PENDING" }), []);
  // Demo: an external rider counts as booked, so its close button reads "ส่งถึงแล้ว + ปิดออเดอร์".
  assert.deepEqual(deliveryAfterSkippedBooking({ method: "EXTERNAL", status: "WAITING_FOR_MANUAL_BOOKING" }), { method: "EXTERNAL", status: "BOOKED" });
  assert.equal(closeChainsDelivery({ method: "EXTERNAL", status: "WAITING_FOR_MANUAL_BOOKING" }), true);
  assert.equal(closeChainsDelivery({ method: "SHOP_ARRANGED", status: "PENDING" }), true);
  assert.equal(closeChainsDelivery({ method: "PICKUP", status: "PENDING" }), false);
});

test("after payment an external-rider delivery waits for booking (in-house stays pending); closing ends it delivered", async () => {
  const far = pixelToPoint({ x: SHOP_PIXEL.x + 500, y: SHOP_PIXEL.y + 500 });
  for (const [pin, method, waiting] of [
    [null, "IN_HOUSE", "PENDING"],
    [far, "EXTERNAL", "WAITING_FOR_MANUAL_BOOKING"],
  ] as const) {
    const { server } = setup();
    const quote = await quoteFor(server, pin ? { lat: pin.lat, lng: pin.lng } : {});
    const created = server.createOrder({ quote_id: quote.quote_id, confirmed_total_satang: quote.total_satang }, KEY);
    const orderId = (created.body as { order: { order_id: string } }).order.order_id;
    assert.equal(order(server, orderId).delivery?.method, method);
    await server.submitProof(orderId, slip(), KEY);
    assert.equal(server.shopAct(orderId, "PAYMENT_RECEIVED"), true);
    assert.deepEqual(server.shopDelivery(orderId), { method, status: waiting });
    assert.equal(server.shopAct(orderId, "START_PREPARING"), true);
    assert.equal(server.shopAct(orderId, "READY_FOR_HANDOFF"), true);
    assert.equal(closeChainsDelivery(server.shopDelivery(orderId)), true);
    assert.equal(server.shopAct(orderId, "COMPLETE"), true);
    assert.equal(order(server, orderId).status, "COMPLETED");
    assert.equal(order(server, orderId).delivery?.status, "DELIVERED");
  }
});

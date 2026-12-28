import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import test from "node:test";
import { pixelToPoint, SHOP_PIXEL } from "../../demos/line-ordering/data/sampleMap.ts";
import { createDemoServer, type DemoQuoteRequest } from "../../demos/line-ordering/lib/demo-server/server.ts";
import { createDemoLoyalty, loyaltyPointsForSatang } from "../../demos/line-ordering/lib/demo-server/loyalty.ts";
import { deepLinkView } from "../../demos/line-ordering/lib/deep-link.ts";
import type { LoyaltyState } from "../../demos/line-ordering/lib/customer-loyalty/types.ts";
import type { CustomerOrderSummary, CustomerOrderView } from "../../demos/line-ordering/lib/customer-orders/client.ts";

const START = Date.parse("2026-12-17T10:00:00.000Z");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
let keyCounter = 0;
const nextKey = () => `history-key-${String(++keyCounter).padStart(8, "0")}`;

function setup() {
  let now = START;
  const server = createDemoServer(undefined, () => new Date(now));
  return { server, advance: (ms: number) => (now += ms) };
}
type Server = ReturnType<typeof createDemoServer>;

function quoteRequest(server: Server, quantity: number, promo: string | null = null): DemoQuoteRequest {
  const product = server.getCatalog().products.find((p) => p.option_groups.every((g) => g.min_selections === 0));
  assert.ok(product);
  const pin = pixelToPoint({ x: SHOP_PIXEL.x + 300, y: SHOP_PIXEL.y });
  return {
    lines: [{ product_id: product.id, quantity, options: [] }],
    promo_code: promo,
    recipient_name: "ลูกค้าตัวอย่าง",
    recipient_phone: "0812345678",
    address_text: "ที่อยู่ตัวอย่าง",
    lat: pin.lat,
    lng: pin.lng,
    handoff_method: "HAND_TO_RECIPIENT",
    delivery_instructions: null,
  } as DemoQuoteRequest;
}

async function place(server: Server, quantity = 2, promo: string | null = null) {
  const answer = await server.quote(quoteRequest(server, quantity, promo));
  assert.equal(answer.status, 200);
  assert.ok(answer.body.kind === "QUOTE");
  const created = server.createOrder({ quote_id: answer.body.quote_id, confirmed_total_satang: answer.body.total_satang }, nextKey());
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return { quote: answer.body, orderId: (created.body as { order: { order_id: string } }).order.order_id };
}

async function pay(server: Server, orderId: string) {
  const sent = await server.submitProof(orderId, new Blob([PNG], { type: "image/png" }), nextKey());
  assert.equal(sent.status, 201);
  assert.equal(server.shopAct(orderId, "PAYMENT_RECEIVED"), true);
}

const loyalty = (server: Server, path = "/api/me/loyalty", init: RequestInit = {}) => {
  const res = server.loyaltyRequest(path, init);
  return { status: res.status, state: res.body as LoyaltyState & { error?: { code: string } } };
};
const join = (server: Server, orderId?: string) =>
  loyalty(server, "/api/me/loyalty", { method: "POST", body: JSON.stringify(orderId ? { order_id: orderId } : {}) });
const redeem = (server: Server, key = nextKey()) => loyalty(server, "/api/me/loyalty/redeem", { method: "POST", headers: { "idempotency-key": key } });
const list = (server: Server) => (server.listOrders().body as { orders: CustomerOrderSummary[] }).orders;
const order = (server: Server, id: string) => (server.getOrder(id).body as { order: CustomerOrderView }).order;

test("the order list is the customer's orders, newest first, with the real summary fields", async () => {
  const { server, advance } = setup();
  assert.deepEqual(list(server), []);
  const first = await place(server, 2);
  advance(60_000);
  const second = await place(server, 3);
  const orders = list(server);
  assert.deepEqual(orders.map((o) => o.order_id), [second.orderId, first.orderId]);
  assert.deepEqual(Object.keys(orders[0]).sort(), ["created_at", "item_count", "order_id", "order_number", "payment_status", "status", "total_satang"]);
  assert.equal(orders[0].item_count, 3);
  assert.equal(orders[0].status, "AWAITING_PAYMENT");
  assert.equal(orders[0].payment_status, "PENDING");
  assert.equal(orders[0].total_satang, second.quote.total_satang);
});

test("the order list shows an unpaid order as cancelled once its 15 minutes are over", async () => {
  const { server, advance } = setup();
  await place(server);
  advance(15 * 60_000);
  assert.equal(list(server)[0].status, "CANCELLED");
});

test("points rule: 1 point per full 50 baht of items after discount", () => {
  assert.equal(loyaltyPointsForSatang(4999), 0);
  assert.equal(loyaltyPointsForSatang(5000), 1);
  assert.equal(loyaltyPointsForSatang(14_999), 2);
  assert.equal(loyaltyPointsForSatang(-100), 0);
});

test("a non-member reads an empty membership; redeem and renew answer NOT_MEMBER", () => {
  const { server } = setup();
  assert.deepEqual(loyalty(server).state, { is_member: false, balance: 0, history: [], rewards: [] });
  assert.equal(redeem(server).state.error?.code, "NOT_MEMBER");
  assert.equal(loyalty(server, "/api/me/loyalty/renew", { method: "POST" }).state.error?.code, "NOT_MEMBER");
});

test("joining from a paid order earns that order once; a member earns later orders when they are paid", async () => {
  const { server } = setup();
  const first = await place(server, 4);
  await pay(server, first.orderId);
  const joined = join(server, first.orderId).state;
  const firstPoints = loyaltyPointsForSatang(order(server, first.orderId).item_subtotal_satang);
  assert.equal(joined.is_member, true);
  assert.equal(joined.balance, firstPoints);
  assert.equal(joined.history[0].kind, "EARN");
  assert.equal(joined.history[0].order_number, order(server, first.orderId).order_number);
  // Joining again (or with the order again) awards nothing more.
  assert.equal(join(server, first.orderId).state.balance, firstPoints);
  const second = await place(server, 2);
  assert.equal(loyalty(server).state.balance, firstPoints, "not paid yet: no points");
  await pay(server, second.orderId);
  assert.equal(loyalty(server).state.balance, firstPoints + loyaltyPointsForSatang(order(server, second.orderId).item_subtotal_satang));
});

test("joining with an unpaid order or a bad id gives no points", async () => {
  const { server } = setup();
  const unpaid = await place(server, 4);
  assert.equal(join(server, unpaid.orderId).state.balance, 0);
  const { server: other } = setup();
  assert.equal(join(other, "not-a-uuid").status, 400);
});

test("10 points become one 50-baht coupon; the coupon is used by an order and given back if it is cancelled unpaid", async () => {
  const { server } = setup();
  join(server);
  // Earn at least 10 points.
  while (loyalty(server).state.balance < 10) {
    const placedOrder = await place(server, 6);
    await pay(server, placedOrder.orderId);
  }
  const before = loyalty(server).state.balance;
  const key = nextKey();
  const redeemed = redeem(server, key).state;
  assert.equal(redeemed.balance, before - 10);
  assert.equal(redeemed.history[0].kind, "REDEEM");
  assert.equal(redeemed.history[0].points, -10);
  assert.equal(redeemed.rewards.length, 1);
  const coupon = redeemed.rewards[0];
  assert.match(coupon.code, /^RWD-[0-9A-F]{10}$/);
  assert.equal(coupon.discount_satang, 5000);
  assert.equal(coupon.status, "AVAILABLE");
  // The same key replays: no second coupon.
  assert.equal(redeem(server, key).state.rewards.length, 1);
  assert.equal(redeem(server, "short").state.error?.code, "IDEMPOTENCY_KEY_REQUIRED");

  // The cart price and the quote take the coupon.
  const product = server.getCatalog().products.find((p) => p.option_groups.every((g) => g.min_selections === 0));
  assert.ok(product);
  const priced = server.priceCart({ promo_code: coupon.code.toLowerCase(), lines: [{ product_id: product.id, quantity: 2, options: [] }] });
  assert.equal(priced.status, 200);
  if (priced.status === 200) {
    assert.deepEqual(priced.body.promo, { status: "VALID", code: coupon.code });
    assert.equal(priced.body.discount_satang, Math.min(5000, priced.body.item_subtotal_satang));
  }
  const withCoupon = await place(server, 2, coupon.code);
  assert.equal(withCoupon.quote.discount_satang, Math.min(5000, withCoupon.quote.item_subtotal_satang));
  assert.equal(withCoupon.quote.total_satang, withCoupon.quote.item_subtotal_satang + withCoupon.quote.delivery_fee_satang - withCoupon.quote.discount_satang);
  assert.equal(order(server, withCoupon.orderId).promo_code, coupon.code);
  assert.equal(loyalty(server).state.rewards[0].status, "USED");
  // A used coupon cannot be priced or quoted again.
  const again = server.priceCart({ promo_code: coupon.code, lines: [{ product_id: product.id, quantity: 1, options: [] }] });
  if (again.status === 200) assert.deepEqual(again.body.promo, { status: "INACTIVE", code: null });
  const refused = await server.quote(quoteRequest(server, 1, coupon.code));
  assert.equal(refused.status, 422);
  // Cancelled before payment: the coupon comes back.
  assert.equal(server.cancelOrder(withCoupon.orderId).status, 200);
  assert.equal(loyalty(server).state.rewards[0].status, "AVAILABLE");
});

test("a code that is not one of the customer's coupons is not found", () => {
  const { server } = setup();
  const product = server.getCatalog().products[0];
  const priced = server.priceCart({ promo_code: "SAVE10", lines: [{ product_id: product.id, quantity: 1, options: [] }] });
  if (priced.status === 200) {
    assert.deepEqual(priced.body.promo, { status: "NOT_FOUND", code: null });
    assert.equal(priced.body.discount_satang, 0);
  }
});

test("the loyalty store reads the 30 newest rows and redeem needs 10 points", () => {
  let hex = 0;
  const store = createDemoLoyalty(() => new Date(START), () => (++hex).toString(16).padStart(10, "0"));
  store.join(null);
  assert.equal(store.redeem("k".repeat(16)), "INSUFFICIENT_POINTS");
  for (let i = 0; i < 40; i += 1) {
    store.onPaid({ order_id: `o${i}`, order_number: 100 + i, item_subtotal_satang: 5000, discount_satang: 0, paid: true });
  }
  store.onPaid({ order_id: "o0", order_number: 100, item_subtotal_satang: 5000, discount_satang: 0, paid: true });
  const state = store.read();
  assert.equal(state.balance, 40);
  assert.equal(state.history.length, 30);
  assert.equal(state.history[0].order_number, 139);
});

test("deep links ?view=orders and ?view=member (also inside liff.state)", () => {
  assert.equal(deepLinkView("?view=orders"), "orders");
  assert.equal(deepLinkView("?view=member"), "member");
  assert.equal(deepLinkView("?liff.state=%3Fview%3Dorders"), "orders");
  assert.equal(deepLinkView("?view=cart"), null);
});

// Ported from the real guard test (components/customer-thai-literals.test.ts): customer
// screens must not show a bare Thai text node to English customers.
const THAI = /[฀-๿]/;
const BARE_JSX_TEXT = /(>[^<>{}"`]*[฀-๿][^<>{}]*<)|(^\s*[^<>{}"`=:;()]*[฀-๿][^<>{}"`=;()]*$)/;
function findBareThaiJsx(source: string): string[] {
  return source
    .split("\n")
    .map((line, i) => ({ line, n: i + 1 }))
    .filter(({ line }) => THAI.test(line) && BARE_JSX_TEXT.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line))
    .map(({ line, n }) => `${n}: ${line.trim()}`);
}
const DEMO_COMPONENTS = [
  "BottomNav",
  "CartView",
  "CheckoutView",
  "DemoOrderingApp",
  "DemoShopControls",
  "LanguageSwitch",
  "LoyaltyInvite",
  "MemberView",
  "MenuStorefront",
  "OrdersView",
  "PaymentSteps",
  "PaymentView",
  "ProductDetailView",
  "QuoteReviewViews",
  "SavedAddressPicker",
  "StoreHeader",
];
for (const name of DEMO_COMPONENTS) {
  test(`demo ${name} has no bare Thai JSX text`, () => {
    const source = readFileSync(joinPath(import.meta.dirname, "../../demos/line-ordering/components", `${name}.tsx`), "utf8");
    assert.deepEqual(findBareThaiJsx(source), []);
  });
}

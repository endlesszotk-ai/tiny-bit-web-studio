import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_CATALOG_ROWS, SHOP_INFO } from "../../demos/line-ordering/data/sampleShop.ts";
import { createDemoServer, demoDelay } from "../../demos/line-ordering/lib/demo-server/server.ts";
import {
  buildCartPricingRequest,
  describeCartIssue,
  mapPublicCatalogToStorefront,
  requestCartPricing,
} from "../../demos/line-ordering/lib/catalog/client.ts";
import { addOrMergeCartItem, buildSelectedOptionSnapshots } from "../../demos/line-ordering/lib/orderingLogic.ts";
import type { CartItem, Product } from "../../demos/line-ordering/types/ordering.ts";

const server = createDemoServer();

function storefront() {
  return mapPublicCatalogToStorefront(server.getCatalog());
}

function product(id: string): Product {
  const found = storefront().products.find((p) => p.id === id);
  assert.ok(found, `sample product ${id} exists`);
  return found;
}

test("the sample shop is clearly marked as sample data and holds no contact details", () => {
  assert.equal(SHOP_INFO.isMockData, true);
  assert.equal(SHOP_INFO.phone, "");
  assert.equal(SHOP_INFO.lineOaUrl, "");
  assert.match(SHOP_INFO.subtitle, /ข้อมูลจำลอง/);
});

test("the demo catalog lists every sample drink with an 'All menu' tab and local pictures", () => {
  const catalog = storefront();
  assert.equal(catalog.categories[0].id, "all");
  assert.equal(catalog.products.length, SAMPLE_CATALOG_ROWS.products.length);
  for (const item of catalog.products) {
    assert.match(item.imageUrl, /^\/demos\/line-ordering\/menu\/[a-z-]+\.(svg|webp)$/);
  }
});

test("a drink whose required choice has nothing switched on is shown but not orderable", () => {
  assert.equal(product("p-strawberry-milk").isAvailable, false);
  assert.equal(product("p-matcha-latte").isAvailable, true);
  assert.equal(product("p-lemon-tea").optionGroups.length, 0);
});

test("the demo server prices a cart with the real engine: base + options, times quantity", () => {
  const latte = product("p-matcha-latte");
  const [sweet, milk, topping] = latte.optionGroups;
  const selected = buildSelectedOptionSnapshots(latte.optionGroups, {
    [sweet.id]: [sweet.values[1].id],
    [milk.id]: [milk.values[1].id], // oat milk, +15 baht
    [topping.id]: [topping.values[0].id, topping.values[1].id], // +20 and +10 baht
  });
  let cart: CartItem[] = [];
  cart = addOrMergeCartItem(cart, { product: latte, selectedOptions: selected, quantity: 2 });
  cart = addOrMergeCartItem(cart, { product: product("p-lemon-tea"), selectedOptions: [], quantity: 1 });

  const response = server.priceCart(buildCartPricingRequest(cart));
  assert.equal(response.status, 200);
  if (response.status !== 200) return;
  assert.equal(response.body.lines[0].unit_price_satang, (65 + 15 + 20 + 10) * 100);
  assert.equal(response.body.lines[0].line_total_satang, (65 + 15 + 20 + 10) * 100 * 2);
  assert.equal(response.body.item_subtotal_satang, (110 * 2 + 45) * 100);
  assert.equal(response.body.discount_satang, 0);
});

test("the demo server rejects a line whose required options are missing, as the real server does", () => {
  const latte = product("p-matcha-latte");
  const cart = addOrMergeCartItem([], { product: latte, selectedOptions: [], quantity: 1 });
  const response = server.priceCart(buildCartPricingRequest(cart));
  assert.equal(response.status, 422);
  if (response.status !== 422) return;
  const codes = response.body.error.details.issues.map((issue) => issue.code);
  assert.ok(codes.includes("OPTION_SELECTION_TOO_FEW"));
  assert.match(describeCartIssue("OPTION_SELECTION_TOO_FEW", "th"), /ตัวเลือกที่จำเป็น/);
});

test("requestCartPricing answers through the demo server and honours an abort", async () => {
  const cart = addOrMergeCartItem([], { product: product("p-lemon-tea"), selectedOptions: [], quantity: 3 });
  const result = await requestCartPricing(cart);
  assert.equal(result.kind, "ok");
  if (result.kind === "ok") assert.equal(result.cart.item_subtotal_satang, 45 * 100 * 3);

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(demoDelay(controller.signal), { name: "AbortError" });
});

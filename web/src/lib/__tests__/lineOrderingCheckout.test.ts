import assert from "node:assert/strict";
import test from "node:test";
import { SHOP_INFO } from "../../demos/line-ordering/data/sampleShop.ts";
import {
  MAP_SIZE_PX,
  SAMPLE_CURRENT_LOCATION,
  SHOP_PIXEL,
  SHOP_POINT,
  isInSampleArea,
  pixelToPoint,
  pointToPixel,
  sampleAddressFor,
  sampleRoadDistanceMeters,
} from "../../demos/line-ordering/data/sampleMap.ts";
import {
  QUOTE_LIFETIME_MS,
  SAMPLE_QUOTE_LIFETIME_MS,
  createDemoServer,
  sampleQuoteFeeSatang,
  type DemoQuoteRequest,
} from "../../demos/line-ordering/lib/demo-server/server.ts";
import { IN_HOUSE_MAX_ROAD_DISTANCE_METERS } from "../../demos/line-ordering/lib/delivery-settings/types.ts";
import { describePin, parsePin } from "../../demos/line-ordering/lib/customer-orders/pin.ts";
import {
  buildQuoteBody,
  describeOrderError,
  fetchDeliveryEstimate,
  requestQuote,
} from "../../demos/line-ordering/lib/customer-orders/client.ts";
import {
  applyKeptAddress,
  detailsToSave,
} from "../../demos/line-ordering/lib/customer-checkout-details/client.ts";
import { canPopTo, restorableView } from "../../demos/line-ordering/lib/view-history.ts";
import type { CartItem, CheckoutFormState } from "../../demos/line-ordering/types/ordering.ts";

const CLOCK = new Date("2026-12-17T10:00:00.000Z");

/** A pin `meters` east of the shop, along the shop's own street (the map reaches 1,800 m each way). */
function pinEast(meters: number) {
  return pixelToPoint({ x: SHOP_PIXEL.x + meters / 3, y: SHOP_PIXEL.y });
}

/** A pin `east` metres east and `south` metres south of the shop (road distance is the sum). */
function pinAt(east: number, south: number) {
  return pixelToPoint({ x: SHOP_PIXEL.x + east / 3, y: SHOP_PIXEL.y + south / 3 });
}

function sampleItem(): CartItem {
  const server = createDemoServer();
  const product = server.getCatalog().products.find((p) => p.option_groups.every((g) => g.min_selections === 0));
  assert.ok(product, "a sample drink with no required choice exists");
  return {
    id: "line-1",
    productId: product.id,
    productName: product.name,
    productImageUrl: "",
    fallbackGradient: "",
    basePriceSatang: 0,
    selectedOptions: [],
    quantity: 2,
    unitTotalSatang: 0,
    lineTotalSatang: 0,
  };
}

function quoteRequest(pin: { lat: number; lng: number }, extra: Partial<DemoQuoteRequest> = {}): DemoQuoteRequest {
  return {
    lines: buildQuoteBody([sampleItem()], {
      recipientName: "x",
      phone: "x",
      addressText: "x",
      lat: 0,
      lng: 0,
      handoffMethod: "LEAVE_AT_LOCATION",
      deliveryInstructions: "",
      promoCode: null,
    }).lines,
    promo_code: null,
    recipient_name: "ลูกค้าตัวอย่าง",
    recipient_phone: "0812345678",
    address_text: "ที่อยู่ตัวอย่าง",
    lat: pin.lat,
    lng: pin.lng,
    handoff_method: "LEAVE_AT_LOCATION",
    delivery_instructions: null,
    ...extra,
  };
}

test("the drawn map turns pixels into points and back, and the shop sits in the middle", () => {
  const p = pointToPixel(pixelToPoint({ x: 123, y: 987 }));
  assert.ok(Math.abs(p.x - 123) < 0.2 && Math.abs(p.y - 987) < 0.2);
  assert.deepEqual(pointToPixel(SHOP_POINT), SHOP_PIXEL);
  assert.equal(isInSampleArea(pixelToPoint({ x: MAP_SIZE_PX + 50, y: 10 })), false);
  assert.equal(sampleRoadDistanceMeters(SHOP_POINT, pixelToPoint({ x: MAP_SIZE_PX + 50, y: 10 })), null);
});

test("road distance on the map runs along the grid streets, never a straight line", () => {
  const corner = pixelToPoint({ x: SHOP_PIXEL.x + 100, y: SHOP_PIXEL.y + 100 });
  const meters = sampleRoadDistanceMeters(SHOP_POINT, corner);
  assert.ok(meters !== null && Math.abs(meters - 600) <= 2, `got ${meters}`);
});

test("a sample address is made up for every pin on the map and marked as a sample", () => {
  const address = sampleAddressFor(pinEast(500));
  assert.ok(address);
  assert.match(address, /ที่อยู่จำลอง/);
  assert.equal(sampleAddressFor(pixelToPoint({ x: -40, y: 0 })), null);
});

test("delivery within 2 km of road distance is free, by the real delivery decision", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const estimate = await server.estimate(pinEast(1500), "");
  assert.equal(estimate.method, "IN_HOUSE");
  assert.equal(estimate.delivery_fee_satang, 0);
  const atLimit = await server.estimate(pinAt(999, 999), "");
  assert.equal(atLimit.method, "IN_HOUSE");
  assert.ok((atLimit.road_distance_meters ?? 0) <= IN_HOUSE_MAX_ROAD_DISTANCE_METERS);
  const justOver = await server.estimate(pinAt(1002, 1002), "");
  assert.equal(justOver.method, "EXTERNAL");
});

test("beyond 2 km the fee is the sample 'Lalamove' quotation, not a made-up rule in the browser", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const estimate = await server.estimate(pinAt(1500, 1200), "");
  assert.equal(estimate.method, "EXTERNAL");
  assert.equal(estimate.delivery_fee_satang, sampleQuoteFeeSatang(estimate.road_distance_meters ?? 0));
  assert.ok((estimate.delivery_fee_satang ?? 0) > 0);
});

test("the quote adds the fee to the server's item subtotal and expires as the real quote does", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const near = await server.quote(quoteRequest(pinEast(900)));
  assert.equal(near.status, 200);
  assert.ok(near.body.kind === "QUOTE");
  assert.equal(near.body.delivery_method, "IN_HOUSE");
  assert.equal(near.body.delivery_fee_satang, 0);
  assert.equal(near.body.total_satang, near.body.item_subtotal_satang);
  assert.equal(new Date(near.body.expires_at).getTime() - CLOCK.getTime(), QUOTE_LIFETIME_MS);

  const far = await server.quote(quoteRequest(pinAt(1500, 1200)));
  assert.ok(far.status === 200 && far.body.kind === "QUOTE");
  assert.equal(far.body.delivery_method, "EXTERNAL");
  assert.equal(far.body.total_satang, far.body.item_subtotal_satang + far.body.delivery_fee_satang);
  // Capped by the quotation's own expiry when that is sooner (here the real 4m40s is sooner than 5 min).
  assert.ok(new Date(far.body.expires_at).getTime() - CLOCK.getTime() <= Math.min(QUOTE_LIFETIME_MS, SAMPLE_QUOTE_LIFETIME_MS));
});

test("pickup costs no delivery fee and uses the sample shop's address", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const answer = await server.quote({ ...quoteRequest(pinEast(0)), fulfillment: "PICKUP" });
  assert.ok(answer.status === 200 && answer.body.kind === "QUOTE");
  assert.equal(answer.body.delivery_method, "PICKUP");
  assert.equal(answer.body.delivery_fee_satang, 0);
  assert.equal(answer.body.pickup_location?.address, SHOP_INFO.address);
});

test("a pin off the drawn map has no road route, so the shop would set the fee (real fallback)", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const off = pixelToPoint({ x: MAP_SIZE_PX + 300, y: SHOP_PIXEL.y });
  const estimate = await server.estimate(off, "");
  assert.equal(estimate.method, "SHOP_WILL_SET");
  const answer = await server.quote(quoteRequest(off));
  assert.ok(answer.status === 200 && answer.body.kind === "DELIVERY_FEE_REQUIRED");
  const id = answer.body.request.request_id;
  assert.equal(server.getFeeRequest(id).status, 200);
  assert.equal(server.cancelFeeRequest(id).status, 200);
  assert.equal(server.cancelFeeRequest(id).status, 409);
  assert.equal(server.isInDeliveryArea(off), false);
});

test("missing details and promo codes are refused with the real error codes", async () => {
  const server = createDemoServer(undefined, () => CLOCK);
  const noName = await server.quote(quoteRequest(pinEast(500), { recipient_name: " " }));
  assert.equal(noName.status, 400);
  const promo = await server.quote(quoteRequest(pinEast(500), { promo_code: "SAVE10" }));
  assert.equal(promo.status, 422);
  assert.ok("error" in promo.body && promo.body.error.code === "PROMO_INVALID");
  const priced = server.priceCart({ promo_code: "save10", lines: quoteRequest(pinEast(500)).lines });
  assert.ok(priced.status === 200);
  // As the real postCartPrice: the code is echoed only when it is VALID.
  assert.deepEqual(priced.body.promo, { status: "NOT_FOUND", code: null });
});

test("the real browser client reaches the demo server for the estimate and the quote", async () => {
  const estimate = await fetchDeliveryEstimate(pinEast(800), "");
  assert.ok(estimate.ok);
  assert.equal(estimate.data.method, "IN_HOUSE");
  const quote = await requestQuote([sampleItem()], {
    recipientName: "ลูกค้าตัวอย่าง",
    phone: "0812345678",
    addressText: "ที่อยู่ตัวอย่าง",
    ...pinEast(800),
    handoffMethod: "HAND_TO_RECIPIENT",
    deliveryInstructions: "",
    promoCode: null,
  });
  assert.ok(quote.ok && quote.data.kind === "QUOTE");
  assert.match(describeOrderError({ status: 400, code: "VALIDATION_FAILED" }), /หมุดแผนที่/);
});

test("'use my current location' in the demo is a sample spot inside the free 2 km", () => {
  const meters = sampleRoadDistanceMeters(SHOP_POINT, SAMPLE_CURRENT_LOCATION);
  assert.ok(meters !== null && meters <= IN_HOUSE_MAX_ROAD_DISTANCE_METERS);
});

test("pins on the map can be pasted back as coordinates (real pin parser)", () => {
  const pin = pinEast(700);
  const parsed = parsePin(describePin(pin));
  assert.ok(parsed);
  assert.ok(Math.abs(parsed.lat - pin.lat) < 1e-5 && Math.abs(parsed.lng - pin.lng) < 1e-5);
});

test("kept addresses fill the form and are saved as the real app saves them", () => {
  const form: CheckoutFormState = {
    fulfillment: "DELIVERY",
    recipientName: "ก",
    phone: "0812345678",
    pinInput: "",
    pin: pinEast(300),
    address: "ที่อยู่ตัวอย่าง",
    handoffMethod: "LEAVE_AT_LOCATION",
    deliveryInstructions: "",
    promoCodeInput: "",
    appliedPromoCode: null,
  };
  const saved = detailsToSave(form, null);
  const server = createDemoServer(undefined, () => CLOCK);
  server.putCheckoutDetails(saved, true);
  const book = server.getCheckoutDetails();
  assert.equal(book.addresses.length, 1);
  const id = book.addresses[0].id;
  assert.equal(server.patchSavedAddress(id, { is_default: true }).status, 200);
  assert.equal(server.getCheckoutDetails().default_address_id, id);
  const filled = applyKeptAddress({ ...form, address: "", pin: null }, book.addresses[0], describePin);
  assert.equal(filled.address, "ที่อยู่ตัวอย่าง");
  assert.ok(filled.pin);
  assert.equal(server.deleteSavedAddress(id).status, 200);
  assert.equal(server.getCheckoutDetails().default_address_id, null);
});

test("back steps through checkout pages; a quote page without its quote falls back to checkout", () => {
  const have = { quote: false, feeRequest: false, order: false, cart: true };
  assert.equal(restorableView("quote", have), "checkout");
  assert.equal(restorableView("checkout", { ...have, cart: false }), "store");
  assert.equal(canPopTo({ view: "checkout", prev: "cart" }, "cart"), true);
});

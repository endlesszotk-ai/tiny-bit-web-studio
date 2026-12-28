/**
 * The demo's stand-in for the real server. It runs in the browser and never
 * calls the network.
 *
 * It answers the same requests the real storefront makes, with the same
 * response shapes, by running the real code on the sample menu:
 *   GET  /api/catalog     → buildPublicCatalog(rows)        (real catalog builder)
 *   POST /api/cart/price  → priceCart(rows, lines)          (real price engine)
 *   GET  /api/storefront/availability → open, with sample hours and the shop's pin
 *   POST /api/checkout/estimate → decideDelivery(...)     (real delivery decision)
 *   POST /api/checkout/quote    → decideDelivery(...)     (real delivery decision)
 *   GET/PUT /api/me/checkout-details, PATCH/DELETE /api/me/saved-addresses/:id
 *                              → the real saved-address rules, kept in memory only
 *
 * The delivery decision is the real one (free in-house delivery up to 2 km of
 * road distance, otherwise a Lalamove quotation, otherwise the shop sets the
 * fee). Only its two providers are stand-ins: the road distance is measured on
 * the drawn sample map, and the "Lalamove" quotation is made up here; no
 * Lalamove or Google Maps request is ever sent.
 *
 *   POST /api/orders, GET /api/orders, GET /api/orders/:id, GET /api/orders/:id/payment,
 *   POST /api/orders/:id/cancel, POST /api/orders/:id/payment-proof
 *                              → the real order and payment rules (orders.ts)
 *   GET/POST /api/me/loyalty, POST /api/me/loyalty/redeem, POST /api/me/loyalty/renew
 *                              → the real membership and points rules (loyalty.ts)
 *
 * DEMO CHANGE: the sample shop has no promo codes of its own; the only codes that
 * exist are the visitor's loyalty coupons, so any other code is "not found". There
 * is no LINE sign-in: the visitor counts as one signed-in customer.
 */
import { buildPublicCatalog } from "../catalog/build.ts";
import type { CatalogRows, PublicCatalog } from "../catalog/types.ts";
import { priceCart, type CartLineInput, type PricingIssue, type PricedCart } from "../pricing/engine.ts";
import type { StoreAvailabilityStatus, TodayHours } from "../store-hours/types.ts";
import { SAMPLE_CATALOG_ROWS, SAMPLE_TODAY_HOURS, SHOP_INFO } from "../../data/sampleShop.ts";
import { isInSampleArea, sampleAddressFor, sampleRoadDistanceMeters, SHOP_POINT } from "../../data/sampleMap.ts";
import { decideDelivery } from "../checkout/decide.ts";
import { createDemoOrderBook, type DemoShopAction } from "./orders.ts";
import { createDemoLoyalty, type CouponEvaluation } from "./loyalty.ts";
import {
  parseLabel,
  removeAddress,
  upsertAddress,
  type SavedAddress,
} from "../customer-checkout-details/saved-addresses.ts";
import type { SavedAddressBook, SavedCheckoutDetails } from "../customer-checkout-details/types.ts";
import type {
  CheckoutInput,
  DeliveryDecision,
  DeliverySettingsSnapshot,
  DistanceProvider,
  ExternalQuoteProvider,
} from "../checkout/types.ts";

/** A short wait so loading states show as they do against the real server. */
export const DEMO_LATENCY_MS = 350;

export type DemoCartPriceRequest = {
  promo_code?: string;
  lines: CartLineInput[];
};

export type DemoCartPriceResponse =
  | { status: 200; body: PricedCart & { discount_satang: number; promo: { status: string; code: string | null } | null } }
  | { status: 422; body: { error: { code: "CART_INVALID"; details: { issues: PricingIssue[] } } } };

export type DemoAvailability = {
  status: StoreAvailabilityStatus;
  today_hours: TodayHours | null;
  shop_location: { lat: number; lng: number } | null;
};

/** Real quote lifetime (lib/checkout/handlers.ts QUOTE_LIFETIME_MS in the real app). */
export const QUOTE_LIFETIME_MS = 5 * 60_000 - 20_000;

/**
 * The sample shop's delivery settings: in-house delivery on, capacity on,
 * external delivery (Lalamove) on, as the real shop runs it.
 */
export const SAMPLE_DELIVERY_SETTINGS: DeliverySettingsSnapshot = {
  in_house_enabled: true,
  capacity_available: true,
  external_delivery_enabled: true,
  store_location: { ...SHOP_POINT, address: SHOP_INFO.address },
};

/** Road distance on the drawn map (stands in for Google Maps Routes). */
export const sampleDistanceProvider: DistanceProvider = async (origin, destination) => {
  const meters = sampleRoadDistanceMeters(origin, destination);
  return meters === null ? { ok: false, reason: "NO_ROUTE" } : { ok: true, meters };
};

/**
 * A MADE-UP price for the stand-in "Lalamove" quotation. These are not
 * Lalamove's rates: in the real app the fee is whatever Lalamove's
 * quotation returns for the route. Sample only, so the screens have a number.
 */
export const SAMPLE_QUOTE_BASE_SATANG = 4_000;
export const SAMPLE_QUOTE_PER_KM_SATANG = 800;
/** Lalamove quotations expire; the sample one lasts 5 minutes. */
export const SAMPLE_QUOTE_LIFETIME_MS = 5 * 60_000;

export function sampleQuoteFeeSatang(roadMeters: number): number {
  return SAMPLE_QUOTE_BASE_SATANG + Math.ceil(roadMeters / 1000) * SAMPLE_QUOTE_PER_KM_SATANG;
}

export function createSampleQuoteProvider(now: () => Date): ExternalQuoteProvider {
  let counter = 0;
  return async ({ pickup, dropoff }) => {
    const meters = sampleRoadDistanceMeters(pickup, dropoff);
    if (meters === null) return { ok: false, reason: "UNSUPPORTED" };
    counter += 1;
    return {
      ok: true,
      fee_satang: sampleQuoteFeeSatang(meters),
      provider_quotation_id: `demo-quotation-${counter}`,
      expires_at: new Date(now().getTime() + SAMPLE_QUOTE_LIFETIME_MS),
      service_type: "MOTORCYCLE",
      provider_distance_meters: meters,
    };
  };
}

/** The body the real checkout screen sends to POST /api/checkout/quote. */
export type DemoQuoteRequest = {
  fulfillment?: "DELIVERY" | "PICKUP";
  lines: CartLineInput[];
  promo_code: string | null;
  recipient_name: string;
  recipient_phone: string;
  address_text?: string;
  lat?: number;
  lng?: number;
  handoff_method?: "HAND_TO_RECIPIENT" | "LEAVE_AT_LOCATION";
  delivery_instructions?: string | null;
};

export type DemoEstimate = {
  kind: "ESTIMATE";
  method: "IN_HOUSE" | "EXTERNAL" | "SHOP_WILL_SET";
  delivery_fee_satang: number | null;
  road_distance_meters: number | null;
};

export type DemoQuote = {
  kind: "QUOTE";
  quote_id: string;
  expires_at: string;
  delivery_method: "IN_HOUSE" | "EXTERNAL" | "PICKUP";
  road_distance_meters: number | null;
  item_subtotal_satang: number;
  delivery_fee_satang: number;
  discount_satang: number;
  total_satang: number;
  promo: { code: string; status: "VALID" } | null;
  pickup_location?: { lat: number; lng: number; address: string };
};

export type DemoFeeRequired = {
  kind: "DELIVERY_FEE_REQUIRED";
  request: {
    request_id: string;
    status: "AWAITING_FEE";
    item_subtotal_satang: number;
    discount_satang: number;
    delivery_fee_satang: null;
    total_satang: null;
    offer_expires_at: null;
    created_at: string;
  };
  item_subtotal_satang: number;
  discount_satang: number;
  promo: { code: string; status: "VALID" } | null;
};

export type DemoQuoteResponse =
  | { status: 200; body: DemoQuote | DemoFeeRequired }
  | { status: 400 | 422; body: { error: { code: "VALIDATION_FAILED" | "CART_INVALID" | "PROMO_INVALID"; details?: { status: string } } } };

export type DemoAddressBookResponse =
  | { status: 200; body: { addresses: SavedAddress[]; default_address_id: string | null } }
  | { status: 400 | 404; body: { error: { code: "VALIDATION_FAILED" | "NOT_FOUND" } } };

export function createDemoServer(rows: CatalogRows = SAMPLE_CATALOG_ROWS, now: () => Date = () => new Date()) {
  const providers = { distance: sampleDistanceProvider, external: createSampleQuoteProvider(now) };
  let quoteCounter = 0;
  // The visitor's saved checkout details and kept addresses. Memory only: gone when the page reloads.
  let savedDetails: SavedCheckoutDetails | null = null;
  let book: SavedAddressBook = { addresses: [], default_address_id: null };
  let addressCounter = 0;
  // Delivery-fee requests waiting for the shop (memory only). No shop staff answer in the demo.
  // Membership and points, then orders and payments (memory only).
  const loyalty = createDemoLoyalty(now);
  const orderBook = createDemoOrderBook(rows, now, loyalty);
  /** Real `normalizePromoCode` + PROMO_CODE_PATTERN, then the evaluator (only loyalty coupons exist here). */
  const evaluatePromo = (raw: string, subtotal: number): CouponEvaluation => {
    const code = raw.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { status: "NOT_FOUND", code: null, discount_satang: 0 };
    return loyalty.evaluateCoupon(code, subtotal);
  };
  const feeRequests = new Map<string, DemoFeeRequired["request"] | (Omit<DemoFeeRequired["request"], "status"> & { status: "CANCELLED" })>();
  return {
    /** As the real GET /api/me/checkout-details. */
    getCheckoutDetails(): { details: SavedCheckoutDetails | null; addresses: SavedAddress[]; default_address_id: string | null } {
      return { details: savedDetails, addresses: book.addresses, default_address_id: book.default_address_id };
    },
    /** As the real PUT /api/me/checkout-details (with `save_address` the address is kept, real upsert rules). */
    putCheckoutDetails(details: SavedCheckoutDetails, saveAddress: boolean): void {
      savedDetails = details;
      if (saveAddress && details.address_text !== null) {
        addressCounter += 1;
        book = {
          addresses: upsertAddress(book.addresses, details, book.default_address_id, now().toISOString(), `demo-address-${addressCounter}`),
          default_address_id: book.default_address_id,
        };
      }
    },
    /** As the real PATCH /api/me/saved-addresses/:id. */
    patchSavedAddress(id: string, change: { label?: unknown; is_default?: unknown }): DemoAddressBookResponse {
      let label: string | null | undefined;
      if ("label" in change) {
        label = parseLabel(change.label);
        if (label === undefined) return { status: 400, body: { error: { code: "VALIDATION_FAILED" } } };
      }
      if ("is_default" in change && typeof change.is_default !== "boolean") return { status: 400, body: { error: { code: "VALIDATION_FAILED" } } };
      if (!("label" in change) && !("is_default" in change)) return { status: 400, body: { error: { code: "VALIDATION_FAILED" } } };
      if (!book.addresses.some((a) => a.id === id)) return { status: 404, body: { error: { code: "NOT_FOUND" } } };
      const addresses = label === undefined ? book.addresses : book.addresses.map((a) => (a.id === id ? { ...a, label } : a));
      let defaultId = book.default_address_id;
      if (change.is_default === true) defaultId = id;
      else if (change.is_default === false && defaultId === id) defaultId = null;
      book = { addresses, default_address_id: defaultId };
      return { status: 200, body: { addresses, default_address_id: defaultId } };
    },
    /** As the real DELETE /api/me/saved-addresses/:id. */
    deleteSavedAddress(id: string): DemoAddressBookResponse {
      if (!book.addresses.some((a) => a.id === id)) return { status: 404, body: { error: { code: "NOT_FOUND" } } };
      const next = removeAddress(book.addresses, book.default_address_id, id);
      book = { addresses: next.list, default_address_id: next.defaultId };
      return { status: 200, body: { addresses: next.list, default_address_id: next.defaultId } };
    },
    getCatalog(): PublicCatalog {
      return buildPublicCatalog(rows);
    },
    priceCart(request: DemoCartPriceRequest): DemoCartPriceResponse {
      const result = priceCart(rows, request.lines);
      if (!result.ok) {
        return { status: 422, body: { error: { code: "CART_INVALID", details: { issues: result.issues } } } };
      }
      // As the real postCartPrice: the code is evaluated for the customer; the discount is at most the item subtotal.
      const raw = typeof request.promo_code === "string" && request.promo_code.trim() ? request.promo_code : null;
      if (raw === null) return { status: 200, body: { ...result.cart, discount_satang: 0, promo: null } };
      const evaluation = evaluatePromo(raw, result.cart.item_subtotal_satang);
      const discount = evaluation.status === "VALID" ? Math.min(Math.max(0, evaluation.discount_satang), result.cart.item_subtotal_satang) : 0;
      return {
        status: 200,
        body: { ...result.cart, discount_satang: discount, promo: { status: evaluation.status, code: evaluation.status === "VALID" ? evaluation.code : null } },
      };
    },
    getAvailability(): DemoAvailability {
      return { status: "OPEN", today_hours: { ...SAMPLE_TODAY_HOURS }, shop_location: { lat: SHOP_POINT.lat, lng: SHOP_POINT.lng } };
    },
    /** As the real POST /api/checkout/estimate: read-only, creates nothing. */
    async estimate(pin: { lat: number; lng: number }, addressText: string): Promise<DemoEstimate> {
      const decision = await decideDelivery(
        {
          fulfillment: "DELIVERY",
          lines: [],
          promo_code: null,
          recipient_name: "Customer",
          recipient_phone: "0000000000",
          address_text: addressText.trim() || "Delivery address",
          lat: pin.lat,
          lng: pin.lng,
          handoff_method: "HAND_TO_RECIPIENT",
          delivery_instructions: null,
        },
        SAMPLE_DELIVERY_SETTINGS,
        providers,
      );
      return decision.kind === "IN_HOUSE"
        ? { kind: "ESTIMATE", method: "IN_HOUSE", delivery_fee_satang: 0, road_distance_meters: decision.road_distance_meters }
        : decision.kind === "EXTERNAL"
          ? { kind: "ESTIMATE", method: "EXTERNAL", delivery_fee_satang: decision.fee_satang, road_distance_meters: decision.road_distance_meters }
          : { kind: "ESTIMATE", method: "SHOP_WILL_SET", delivery_fee_satang: null, road_distance_meters: decision.road_distance_meters };
    },
    /**
     * As the real POST /api/checkout/quote: prices the cart again, decides the
     * delivery and answers a quote (or, when no fee can be worked out, a
     * delivery-fee request for the shop). The quote is kept (memory only) so an
     * order can be made from it, as the real server keeps it in the database.
     */
    async quote(request: DemoQuoteRequest): Promise<DemoQuoteResponse> {
      const priced = priceCart(rows, request.lines);
      if (!priced.ok) return { status: 422, body: { error: { code: "CART_INVALID" } } };
      const subtotal = priced.cart.item_subtotal_satang;
      // As the real quote: a code that cannot be used stops the checkout; a valid one gives its discount.
      let discount = 0;
      let promo: { code: string; status: "VALID" } | null = null;
      if (request.promo_code) {
        const evaluation = evaluatePromo(request.promo_code, subtotal);
        if (evaluation.status !== "VALID") {
          return { status: 422, body: { error: { code: "PROMO_INVALID", details: { status: evaluation.status } } } };
        }
        discount = Math.min(Math.max(0, evaluation.discount_satang), subtotal);
        promo = { code: evaluation.code, status: "VALID" };
      }
      const pickup = request.fulfillment === "PICKUP";
      const lat = pickup ? SHOP_POINT.lat : request.lat;
      const lng = pickup ? SHOP_POINT.lng : request.lng;
      const address = pickup ? SHOP_INFO.address : (request.address_text ?? "").trim();
      if (typeof lat !== "number" || typeof lng !== "number" || !address || !request.recipient_name.trim() || !request.recipient_phone.trim()) {
        return { status: 400, body: { error: { code: "VALIDATION_FAILED" } } };
      }
      const input: CheckoutInput = {
        fulfillment: pickup ? "PICKUP" : "DELIVERY",
        lines: request.lines,
        promo_code: promo?.code ?? null,
        recipient_name: request.recipient_name.trim(),
        recipient_phone: request.recipient_phone.trim(),
        address_text: address,
        lat,
        lng,
        handoff_method: pickup ? "HAND_TO_RECIPIENT" : (request.handoff_method ?? "HAND_TO_RECIPIENT"),
        delivery_instructions: pickup ? null : (request.delivery_instructions ?? null),
      };
      const decision: DeliveryDecision = pickup
        ? { kind: "PICKUP", road_distance_meters: null }
        : await decideDelivery(input, SAMPLE_DELIVERY_SETTINGS, providers);
      const at = now();
      quoteCounter += 1;
      if (decision.kind === "MANUAL_FEE_REQUIRED") {
        const feeRequest: DemoFeeRequired["request"] = {
          request_id: `demo-fee-request-${quoteCounter}`,
          status: "AWAITING_FEE",
          item_subtotal_satang: subtotal,
          discount_satang: discount,
          delivery_fee_satang: null,
          total_satang: null,
          offer_expires_at: null,
          created_at: at.toISOString(),
        };
        feeRequests.set(feeRequest.request_id, feeRequest);
        orderBook.remember({
          source_kind: "fee_request",
          source_id: feeRequest.request_id,
          expires_at: null,
          // No fee yet: the shop sets it (the demo has no shop staff to answer).
          total_satang: null,
          item_subtotal_satang: subtotal,
          delivery_fee_satang: 0,
          discount_satang: discount,
          promo_code: promo?.code ?? null,
          delivery_method: "SHOP_ARRANGED",
          lines: priced.cart.lines,
          notes: request.lines.map((line) => line.note),
          recipient: recipientOf(input),
        });
        return {
          status: 200,
          body: {
            kind: "DELIVERY_FEE_REQUIRED",
            request: feeRequest,
            item_subtotal_satang: subtotal,
            discount_satang: discount,
            promo,
          },
        };
      }
      // Real rule: the quote lives at most QUOTE_LIFETIME_MS, and never longer than the provider's quotation.
      let expiresAt = new Date(at.getTime() + QUOTE_LIFETIME_MS);
      let fee = 0;
      if (decision.kind === "EXTERNAL") {
        if (decision.provider_expires_at.getTime() < expiresAt.getTime()) expiresAt = decision.provider_expires_at;
        fee = decision.fee_satang;
      }
      const quoteId = `demo-quote-${quoteCounter}`;
      orderBook.remember({
        source_kind: "quote",
        source_id: quoteId,
        expires_at: expiresAt.toISOString(),
        total_satang: subtotal + fee - discount,
        item_subtotal_satang: subtotal,
        delivery_fee_satang: fee,
        discount_satang: discount,
        promo_code: promo?.code ?? null,
        delivery_method: decision.kind,
        lines: priced.cart.lines,
        notes: request.lines.map((line) => line.note),
        recipient: recipientOf(input),
      });
      return {
        status: 200,
        body: {
          kind: "QUOTE",
          quote_id: quoteId,
          expires_at: expiresAt.toISOString(),
          delivery_method: decision.kind,
          road_distance_meters: decision.road_distance_meters,
          item_subtotal_satang: subtotal,
          delivery_fee_satang: fee,
          discount_satang: discount,
          total_satang: subtotal + fee - discount,
          promo,
          ...(pickup ? { pickup_location: { lat, lng, address } } : {}),
        },
      };
    },
    /** As the real GET /api/checkout/delivery-fee-requests/:id. */
    getFeeRequest(id: string): { status: 200; body: unknown } | { status: 404; body: { error: { code: "NOT_FOUND" } } } {
      const found = feeRequests.get(id);
      return found ? { status: 200, body: { ...found } } : { status: 404, body: { error: { code: "NOT_FOUND" } } };
    },
    /** As the real POST /api/checkout/delivery-fee-requests/:id/cancel (only an open request can be cancelled). */
    cancelFeeRequest(id: string): { status: 200; body: { status: "CANCELLED" } } | { status: 404 | 409; body: { error: { code: "NOT_FOUND" | "INVALID_STATE" } } } {
      const found = feeRequests.get(id);
      if (!found) return { status: 404, body: { error: { code: "NOT_FOUND" } } };
      if (found.status !== "AWAITING_FEE") return { status: 409, body: { error: { code: "INVALID_STATE" } } };
      feeRequests.set(id, { ...found, status: "CANCELLED" });
      return { status: 200, body: { status: "CANCELLED" } };
    },
    /** Stands in for the real POST /api/me/reverse-geocode (OpenStreetMap Nominatim). */
    reverseGeocode(pin: { lat: number; lng: number }): string | null {
      return sampleAddressFor(pin);
    },
    isInDeliveryArea(pin: { lat: number; lng: number }): boolean {
      return isInSampleArea(pin);
    },
    /** As the real POST /api/orders. */
    createOrder: orderBook.createOrder,
    /** As the real GET /api/orders (the customer's order list). */
    listOrders: orderBook.listOrders,
    /** As the real GET /api/orders/:id. */
    getOrder: orderBook.getOrder,
    /** As the real GET /api/orders/:id/payment. */
    getPayment: orderBook.getPayment,
    /** As the real POST /api/orders/:id/cancel. */
    cancelOrder: orderBook.cancelOrder,
    /** As the real POST /api/orders/:id/payment-proof. */
    submitProof: orderBook.submitProof,
    /** DEMO CHANGE: the shop-side steps the demo lets the visitor take (the real app has staff screens). */
    shopActions: (orderId: string): DemoShopAction[] => orderBook.shopActions(orderId),
    shopAct: (orderId: string, action: DemoShopAction, reason?: string): boolean => orderBook.shopAct(orderId, action, reason),
    shopDelivery: (orderId: string) => orderBook.shopDelivery(orderId),
    /**
     * As the real /api/me/loyalty routes (handlers in lib/customer-loyalty/handlers.ts):
     * GET reads, POST joins (body { order_id? }), POST …/redeem needs an Idempotency-Key,
     * POST …/renew keeps the account.
     */
    loyaltyRequest(path: string, init: RequestInit = {}): { status: number; body: unknown } {
      const method = init.method ?? "GET";
      const fail = (status: number, code: string) => ({ status, body: { error: { code } } });
      if (path === "/api/me/loyalty" && method === "GET") return { status: 200, body: loyalty.read() };
      if (path === "/api/me/loyalty" && method === "POST") {
        let body: unknown = {};
        try {
          body = typeof init.body === "string" ? JSON.parse(init.body) : {};
        } catch {
          return fail(400, "VALIDATION_FAILED");
        }
        if (typeof body !== "object" || body === null || Array.isArray(body)) return fail(400, "VALIDATION_FAILED");
        const orderId = (body as Record<string, unknown>).order_id;
        if (orderId !== undefined && orderId !== null && (typeof orderId !== "string" || !UUID.test(orderId))) return fail(400, "VALIDATION_FAILED");
        // Real rule: the order is ignored unless it is the customer's own and already PAID.
        loyalty.join(typeof orderId === "string" ? orderBook.loyaltyFacts(orderId) : null);
        return { status: 200, body: loyalty.read() };
      }
      if (path === "/api/me/loyalty/redeem" && method === "POST") {
        const key = new Headers(init.headers).get("idempotency-key") ?? "";
        if (!REDEEM_KEY.test(key)) return fail(400, "IDEMPOTENCY_KEY_REQUIRED");
        const result = loyalty.redeem(key);
        if (result === "NOT_MEMBER") return fail(409, "NOT_MEMBER");
        if (result === "INSUFFICIENT_POINTS") return fail(409, "INSUFFICIENT_POINTS");
        return { status: 200, body: loyalty.read() };
      }
      if (path === "/api/me/loyalty/renew" && method === "POST") {
        return loyalty.renew() ? { status: 200, body: loyalty.read() } : fail(409, "NOT_MEMBER");
      }
      return fail(404, "NOT_FOUND");
    },
  };
}

function recipientOf(input: CheckoutInput) {
  return {
    name: input.recipient_name,
    phone: input.recipient_phone,
    address: input.address_text,
    lat: input.lat,
    lng: input.lng,
    handoff_method: input.handoff_method,
    instructions: input.delivery_instructions,
  };
}

/** Real `UUID` and `KEY` checks (lib/customer-loyalty/handlers.ts). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REDEEM_KEY = /^[A-Za-z0-9_-]{16,80}$/;

export const demoServer = createDemoServer();

/** Resolves after the demo latency, or rejects when the signal aborts. */
export function demoDelay(signal?: AbortSignal, ms: number = DEMO_LATENCY_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/**
 * Browser client for the customer checkout, order, and payment APIs (M14b/M7e).
 *
 * The browser only sends what the customer typed and the quote/request/order
 * identifiers. Every amount shown comes from a server response; nothing here
 * computes a price, fee, discount, or total. `fetchFn` is injected for tests.
 */

import type { CartItem, HandoffMethod } from "../../types/ordering.ts";
import { buildCartPricingRequest } from "../catalog/client.ts";
import { pick, type Language } from "../i18n/language.ts";
import { demoDelay, demoServer, type DemoQuoteRequest } from "../demo-server/server.ts";

export type ApiError = { status: number; code: string; details?: Record<string, unknown> };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

type FetchFn = typeof fetch;

// DEMO CHANGE: the real `call` sends the request with fetch. Here it goes to the in-browser
// demo server instead, which answers the same paths with the same response shapes; nothing
// leaves the browser. `fetchFn` stays in the signatures so the rest of the file is unchanged.
async function call<T>(_fetchFn: FetchFn, path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    await demoDelay();
  } catch {
    return { ok: false, error: { status: 0, code: "NETWORK" } };
  }
  const answer = await routeToDemoServer(path, init);
  if (answer.status >= 200 && answer.status < 300) return { ok: true, data: answer.body as T };
  const error = (answer.body as { error?: { code?: unknown; details?: Record<string, unknown> } } | null)?.error;
  return {
    ok: false,
    error: {
      status: answer.status,
      code: typeof error?.code === "string" ? error.code : "UNKNOWN",
      details: error?.details,
    },
  };
}

/** DEMO CHANGE: the demo server's routing table (new; the real app has API routes on a server). */
async function routeToDemoServer(path: string, init?: RequestInit): Promise<{ status: number; body: unknown }> {
  let body: unknown = null;
  try {
    body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
  } catch {
    body = null;
  }
  if (path === "/api/checkout/estimate" && init?.method === "POST") {
    const b = (body ?? {}) as { lat?: unknown; lng?: unknown; address_text?: unknown };
    if (typeof b.lat !== "number" || typeof b.lng !== "number") {
      return { status: 400, body: { error: { code: "VALIDATION_FAILED" } } };
    }
    const estimate = await demoServer.estimate({ lat: b.lat, lng: b.lng }, typeof b.address_text === "string" ? b.address_text : "");
    return { status: 200, body: estimate };
  }
  if (path === "/api/checkout/quote" && init?.method === "POST") {
    return demoServer.quote((body ?? {}) as DemoQuoteRequest);
  }
  const feeRequest = /^\/api\/checkout\/delivery-fee-requests\/([^/]+)(\/cancel)?$/.exec(path);
  if (feeRequest) {
    const id = decodeURIComponent(feeRequest[1]);
    if (feeRequest[2] && init?.method === "POST") return demoServer.cancelFeeRequest(id);
    if (!feeRequest[2] && !init?.method) return demoServer.getFeeRequest(id);
  }
  const headers = new Headers(init?.headers);
  const idempotencyKey = headers.get("idempotency-key") ?? "";
  if (path === "/api/orders" && init?.method === "POST") {
    return demoServer.createOrder((body ?? {}) as Parameters<typeof demoServer.createOrder>[0], idempotencyKey);
  }
  const order = /^\/api\/orders\/([^/]+)(\/payment|\/cancel|\/payment-proof)?$/.exec(path);
  if (order) {
    const id = decodeURIComponent(order[1]);
    if (!order[2] && !init?.method) return demoServer.getOrder(id);
    if (order[2] === "/payment" && !init?.method) return demoServer.getPayment(id);
    if (order[2] === "/cancel" && init?.method === "POST") return demoServer.cancelOrder(id);
    if (order[2] === "/payment-proof" && init?.method === "POST") {
      const file = init.body instanceof FormData ? init.body.get("file") : null;
      return demoServer.submitProof(id, file, idempotencyKey);
    }
  }
  if (path === "/api/orders" && !init?.method) return demoServer.listOrders();
  return { status: 404, body: { error: { code: "NOT_FOUND" } } };
}

const jsonHeaders = { "content-type": "application/json" };

// ---------- Checkout quote ----------

export type CheckoutDetails = {
  recipientName: string;
  phone: string;
  addressText: string;
  lat: number;
  lng: number;
  handoffMethod: HandoffMethod;
  deliveryInstructions: string;
  promoCode: string | null;
  /** PICKUP: collect at the shop. The server sets the destination, fee (0) and handoff. */
  fulfillment?: "DELIVERY" | "PICKUP";
};

/** Read-only estimate of the delivery fee for a pin. Not a price: the quote stays binding. */
export type DeliveryEstimate = {
  kind: "ESTIMATE";
  method: "IN_HOUSE" | "EXTERNAL" | "SHOP_WILL_SET";
  /** null when the shop sets the fee. */
  delivery_fee_satang: number | null;
  road_distance_meters: number | null;
};

export function fetchDeliveryEstimate(
  pin: { lat: number; lng: number },
  addressText: string,
  fetchFn: FetchFn = fetch,
): Promise<ApiResult<DeliveryEstimate>> {
  const address = addressText.trim().slice(0, 500);
  return call(fetchFn, "/api/checkout/estimate", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ lat: pin.lat, lng: pin.lng, ...(address ? { address_text: address } : {}) }),
  });
}

export type QuoteResponse = {
  kind: "QUOTE";
  quote_id: string;
  expires_at: string;
  delivery_method: "IN_HOUSE" | "EXTERNAL" | "PICKUP";
  road_distance_meters: number | null;
  item_subtotal_satang: number;
  delivery_fee_satang: number;
  discount_satang: number;
  total_satang: number;
  promo: { code: string; status: string } | null;
  /** Only for PICKUP: the shop's pin (F-PICK). */
  pickup_location?: { lat: number; lng: number; address: string };
};

export type FeeRequestView = {
  request_id: string;
  status: "AWAITING_FEE" | "FEE_OFFERED" | "DECLINED" | "CANCELLED" | "CONFIRMED" | "EXPIRED";
  item_subtotal_satang: number;
  discount_satang: number;
  delivery_fee_satang: number | null;
  total_satang: number | null;
  offer_expires_at: string | null;
  created_at: string;
};

export type FeeRequiredResponse = {
  kind: "DELIVERY_FEE_REQUIRED";
  request: FeeRequestView;
  item_subtotal_satang: number;
  discount_satang: number;
  promo: { code: string; status: string } | null;
};

export function buildQuoteBody(items: CartItem[], details: CheckoutDetails) {
  const cart = buildCartPricingRequest(items, null);
  if (details.fulfillment === "PICKUP") {
    return {
      fulfillment: "PICKUP" as const,
      lines: cart.lines,
      promo_code: details.promoCode,
      recipient_name: details.recipientName.trim(),
      recipient_phone: details.phone.trim(),
    };
  }
  const instructions = details.deliveryInstructions.trim();
  return {
    lines: cart.lines,
    promo_code: details.promoCode,
    recipient_name: details.recipientName.trim(),
    recipient_phone: details.phone.trim(),
    address_text: details.addressText.trim(),
    lat: details.lat,
    lng: details.lng,
    handoff_method: details.handoffMethod,
    delivery_instructions: instructions === "" ? null : instructions,
  };
}

export function requestQuote(
  items: CartItem[],
  details: CheckoutDetails,
  fetchFn: FetchFn = fetch,
): Promise<ApiResult<QuoteResponse | FeeRequiredResponse>> {
  return call(fetchFn, "/api/checkout/quote", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(buildQuoteBody(items, details)),
  });
}

export const fetchFeeRequest = (id: string, fetchFn: FetchFn = fetch) =>
  call<FeeRequestView>(fetchFn, `/api/checkout/delivery-fee-requests/${encodeURIComponent(id)}`);

export const cancelFeeRequest = (id: string, fetchFn: FetchFn = fetch) =>
  call<{ status: string }>(fetchFn, `/api/checkout/delivery-fee-requests/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
  });

// ---------- Orders ----------

export type OrderSource = { kind: "quote"; id: string } | { kind: "fee_request"; id: string };

/** A fresh key per order attempt; a retry of the same attempt reuses it. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export type CreatedOrder = {
  order: { order_id: string; order_number: number; total_satang: number };
  replayed: boolean;
};

export function createOrder(
  source: OrderSource,
  confirmedTotalSatang: number,
  idempotencyKey: string,
  fetchFn: FetchFn = fetch,
): Promise<ApiResult<CreatedOrder>> {
  const body =
    source.kind === "quote"
      ? { quote_id: source.id, confirmed_total_satang: confirmedTotalSatang }
      : { fee_request_id: source.id, confirmed_total_satang: confirmedTotalSatang };
  return call(fetchFn, "/api/orders", {
    method: "POST",
    headers: { ...jsonHeaders, "idempotency-key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

export type OrderStatus = "AWAITING_PAYMENT" | "CONFIRMED" | "PREPARING" | "READY_FOR_HANDOFF" | "COMPLETED" | "CANCELLED";

export type CustomerOrderView = {
  order_id: string;
  order_number: number;
  status: OrderStatus;
  created_at: string;
  item_subtotal_satang: number;
  delivery_fee_satang: number;
  discount_satang: number;
  total_satang: number;
  promo_code: string | null;
  recipient: { name: string; phone: string; address: string; lat: number | null; lng: number | null; handoff_method: HandoffMethod; instructions: string | null };
  delivery: { method: "IN_HOUSE" | "EXTERNAL" | "SHOP_ARRANGED" | "PICKUP"; status: string; tracking_url: string | null } | null;
  payment: { status: string; amount_satang: number } | null;
  lines: Array<{
    product_id?: string | null;
    product_name: string;
    product_name_en?: string | null;
    customer_note?: string | null;
    quantity: number;
    line_total_satang: number;
    options: Array<{ option_value_id?: string | null; group_name: string; group_name_en?: string | null; option_name: string; option_name_en?: string | null }>;
  }>;
};

export const fetchOrder = (orderId: string, fetchFn: FetchFn = fetch) =>
  call<{ order: CustomerOrderView }>(fetchFn, `/api/orders/${encodeURIComponent(orderId)}`);

export type CustomerOrderSummary = {
  order_id: string;
  order_number: number;
  status: OrderStatus;
  created_at: string;
  total_satang: number;
  item_count: number;
  payment_status: string | null;
};

export const fetchOrders = (fetchFn: FetchFn = fetch) => call<{ orders: CustomerOrderSummary[] }>(fetchFn, "/api/orders");

/** Customer-facing wording for an order + payment state pair (no staff notes). */
export function describeOrderState(status: OrderStatus, paymentStatus: string | null, lang: Language = "th"): string {
  const t = (th: string, en: string) => pick(lang, th, en);
  if (status === "CANCELLED") return t("ยกเลิกแล้ว", "Cancelled");
  if (status === "AWAITING_PAYMENT") {
    if (paymentStatus === "UNDER_REVIEW") return t("ร้านกำลังตรวจสลิป", "The shop is checking your slip");
    if (paymentStatus === "REJECTED") return t("สลิปไม่ผ่าน กรุณาส่งใหม่", "Slip not accepted, please send it again");
    return t("รอชำระเงิน", "Awaiting payment");
  }
  const text: Record<string, [string, string]> = {
    CONFIRMED: ["ร้านยืนยันแล้ว", "Confirmed by the shop"],
    PREPARING: ["กำลังเตรียมเครื่องดื่ม", "Preparing your drinks"],
    READY_FOR_HANDOFF: ["พร้อมส่งมอบ", "Ready for handoff"],
    COMPLETED: ["เสร็จสิ้น", "Completed"],
  };
  const found = text[status];
  return found ? t(found[0], found[1]) : status;
}

/** True while the customer may still need to pay (shows a pay action). */
export function orderNeedsPayment(status: OrderStatus, paymentStatus: string | null): boolean {
  return status === "AWAITING_PAYMENT" && (paymentStatus === null || paymentStatus === "PENDING" || paymentStatus === "REJECTED");
}

// ---------- Payment ----------

export type PaymentStatus = "PENDING" | "UNDER_REVIEW" | "PAID" | "REJECTED" | "PARTIALLY_REFUNDED" | "REFUNDED";

export type CustomerPaymentView = {
  payment: {
    order_number: number;
    order_status: OrderStatus;
    status: PaymentStatus;
    amount_satang: number;
    rejection_reason: string | null;
    latest_proof: { submitted_at: string; review_status: string } | null;
    proof_count: number;
    can_submit_proof: boolean;
    /** The order expired unpaid but one late slip may still be sent within 24 hours (Owner decision 2026-12-06). */
    late_slip_allowed: boolean;
    late_slip_sent: boolean;
    /** True while the order awaits payment and no slip is waiting for review. */
    can_cancel: boolean;
  };
  promptpay: { id_display: string; account_name: string | null; qr_payload: string | null } | null;
  /** When the unpaid order is cancelled by the server (order placed + 15 min); null once it no longer awaits payment. */
  pay_by: string | null;
  /** The server clock at the time of the response, to correct a wrong phone clock. */
  server_time: string;
};

export const fetchPayment = (orderId: string, fetchFn: FetchFn = fetch) =>
  call<CustomerPaymentView>(fetchFn, `/api/orders/${encodeURIComponent(orderId)}/payment`);

export const cancelOrder = (orderId: string, fetchFn: FetchFn = fetch) =>
  call<{ order: { status: string } }>(fetchFn, `/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: "POST" });

export function uploadPaymentProof(
  orderId: string,
  file: File,
  idempotencyKey: string,
  fetchFn: FetchFn = fetch,
): Promise<ApiResult<{ payment: { status: string }; replayed: boolean }>> {
  const form = new FormData();
  form.append("file", file);
  return call(fetchFn, `/api/orders/${encodeURIComponent(orderId)}/payment-proof`, {
    method: "POST",
    headers: { "idempotency-key": idempotencyKey },
    body: form,
  });
}

// ---------- Customer-facing wording ----------

const ERROR_TEXT: Record<string, [string, string]> = {
  NETWORK: ["เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่", "Cannot connect. Please check your internet connection and try again."],
  UNAUTHENTICATED: ["ยังไม่ได้เข้าสู่ระบบด้วย LINE กรุณาเปิดจากแอป LINE หรือกด “ลองใหม่” ที่แถบด้านบน", "You are not signed in with LINE. Please open this page from the LINE app or tap “Retry” in the top bar."],
  ORIGIN_MISSING: ["ส่งคำขอไม่สำเร็จ กรุณาลองใหม่", "The request failed. Please try again."],
  ORIGIN_NOT_ALLOWED: ["ส่งคำขอไม่สำเร็จ กรุณาเปิดหน้านี้จากลิงก์ของร้านแล้วลองใหม่", "The request failed. Please open this page from the shop’s link and try again."],
  STORE_NOT_ACCEPTING_ORDERS: ["ตอนนี้ร้านยังไม่รับออเดอร์ กรุณาลองใหม่ภายหลัง", "The shop is not taking orders right now. Please try again later."],
  CART_INVALID: ["มีรายการในตะกร้าที่สั่งไม่ได้แล้ว กรุณากลับไปตรวจสอบตะกร้า", "Some items in your cart can no longer be ordered. Please go back and check your cart."],
  PROMO_INVALID: ["โค้ดส่วนลดใช้ไม่ได้แล้ว กรุณานำโค้ดออกหรือตรวจสอบอีกครั้ง", "This discount code can no longer be used. Please remove it or check it again."],
  VALIDATION_FAILED: ["ข้อมูลที่กรอกยังไม่ถูกต้อง กรุณาตรวจสอบชื่อ เบอร์โทร ที่อยู่ และหมุดแผนที่", "Some details are not valid. Please check your name, phone number, address and map pin."],
  QUOTE_EXPIRED: ["ราคาที่เสนอหมดอายุแล้ว กรุณากดตรวจสอบค่าส่งใหม่อีกครั้ง", "The quoted price has expired. Please check the delivery fee again."],
  ALREADY_ORDERED: ["คำสั่งซื้อนี้ถูกสร้างไปแล้ว กรุณาตรวจสอบรายการสั่งซื้อ", "This order has already been created. Please check your orders."],
  INVALID_STATE: ["ร้านยังไม่ได้ระบุค่าส่ง หรือคำขอนี้ถูกยกเลิกแล้ว", "The shop has not set a delivery fee yet, or this request was cancelled."],
  QUOTE_INVALID: ["ข้อมูลการสั่งซื้อเปลี่ยนไป กรุณาตรวจสอบค่าส่งใหม่อีกครั้ง", "Your order details changed. Please check the delivery fee again."],
  CART_CHANGED: ["เมนูหรือราคาบางรายการเปลี่ยนไป กรุณากลับไปตรวจสอบตะกร้าแล้วลองใหม่", "Some menu items or prices changed. Please go back, check your cart and try again."],
  POLICY_NOT_ACCEPTED: ["กรุณารับทราบนโยบายความเป็นส่วนตัวและเงื่อนไขก่อนสั่ง", "Please accept the privacy notice and terms before ordering."],
  PROMO_CHANGED: ["โค้ดส่วนลดเปลี่ยนไป กรุณาตรวจสอบค่าส่งใหม่อีกครั้ง", "The discount code changed. Please check the delivery fee again."],
  TOTAL_CHANGED: ["ยอดรวมเปลี่ยนไป กรุณาตรวจสอบค่าส่งและยอดรวมใหม่อีกครั้ง", "The total changed. Please check the delivery fee and total again."],
  IDEMPOTENCY_CONFLICT: ["คำขอซ้ำกับรายการก่อนหน้า กรุณาตรวจสอบรายการสั่งซื้อ", "This request duplicates an earlier one. Please check your orders."],
  CONFLICT: ["ระบบกำลังสร้างคำสั่งซื้อนี้อยู่ กรุณารอสักครู่แล้วตรวจสอบรายการสั่งซื้อ", "This order is being created. Please wait a moment, then check your orders."],
  ZERO_TOTAL_UNSUPPORTED: ["ยอดชำระเป็น 0 บาท ระบบยังไม่รองรับ กรุณาติดต่อร้าน", "The amount to pay is 0 baht, which is not supported yet. Please contact the shop."],
  NOT_FOUND: ["ไม่พบรายการนี้", "This item was not found."],
  ORDER_NOT_AWAITING_PAYMENT: ["คำสั่งซื้อนี้ไม่ได้รอชำระเงินแล้ว", "This order is no longer awaiting payment."],
  PAYMENT_NOT_AWAITING_PROOF: ["รายการนี้ส่งหลักฐานแล้วหรือชำระเงินแล้ว", "Proof has already been sent or this order is already paid."],
  AMOUNT_OUT_OF_RANGE: ["ยอดนี้สร้าง QR อัตโนมัติไม่ได้ กรุณาโอนผ่าน QR ของร้านแล้วแนบสลิป", "A QR code cannot be created automatically for this amount. Please pay with the shop’s QR and attach your slip."],
  PROVIDER_UNAVAILABLE: ["สร้าง QR อัตโนมัติไม่ได้ในขณะนี้ กรุณาลองใหม่ หรือโอนผ่านช่องทางสำรองแล้วแนบสลิป", "A QR code cannot be created right now. Please try again, or pay with the backup option and attach your slip."],
  REQUEST_TOO_LARGE: ["ไฟล์ใหญ่เกิน 5 MB กรุณาเลือกรูปที่เล็กลง", "The file is larger than 5 MB. Please choose a smaller image."],
  UNSUPPORTED_MEDIA_TYPE: ["รองรับเฉพาะรูป JPEG, PNG หรือ WebP", "Only JPEG, PNG or WebP images are supported."],
};

export function describeOrderError(error: ApiError, lang: Language = "th"): string {
  const found = ERROR_TEXT[error.code];
  if (found) return pick(lang, found[0], found[1]);
  if (error.status === 429) return pick(lang, "ส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่", "Too many requests. Please wait a moment and try again.");
  return pick(lang, "ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "Something went wrong. Please try again.");
}

/** Errors after which the customer must start the checkout again (the stored quote is unusable). */
export function mustRequote(code: string): boolean {
  return ["POLICY_NOT_ACCEPTED", "QUOTE_EXPIRED", "QUOTE_INVALID", "CART_CHANGED", "PROMO_CHANGED", "TOTAL_CHANGED", "ALREADY_ORDERED"].includes(code);
}

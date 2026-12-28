/**
 * The demo server's orders and payments (stands in for the real POST /api/orders,
 * GET /api/orders/:id, GET /api/orders/:id/payment, POST /api/orders/:id/cancel,
 * POST /api/orders/:id/payment-proof, GET /api/orders and the staff steps). Memory
 * only: gone when the page reloads. Nothing leaves the browser.
 *
 * The rules are the real ones from Line-direct-order @ 3aad793:
 * - An order is made once from an unused, unexpired quote (or a fee request with a
 *   fee), only for the total the customer saw; a retry with the same key replays it.
 * - A new order waits for payment for 15 minutes (`UNPAID_ORDER_MINUTES`); after
 *   that it is cancelled, and one late slip may still be sent for 24 hours.
 * - A slip is evidence only: it moves the payment to UNDER_REVIEW. The payment is
 *   PAID only when staff confirm the money arrived; the order then becomes CONFIRMED.
 * - Staff "not received" rejects the slip with a reason; the customer may send a new
 *   one and gets a fresh 15 minutes.
 * - The kitchen moves a paid order CONFIRMED → PREPARING → READY_FOR_HANDOFF → COMPLETED.
 * - The customer may cancel only while the order awaits payment and no slip waits.
 * - The order list is the customer's orders, newest first, at most 50 (`listOrdersForCustomer`).
 * - A paid order earns a member its points; an order made with a loyalty coupon uses it up,
 *   and one cancelled before payment gives it back (loyalty.ts).
 *
 * The sample shop has no PromptPay account, so the QR it shows encodes a plain
 * "sample, cannot be paid" text instead of a PromptPay payload (DEMO CHANGE).
 */
import type { CatalogRows } from "../catalog/types.ts";
import type { PricedLine } from "../pricing/engine.ts";
import type {
  CustomerOrderView,
  CustomerPaymentView,
  OrderStatus,
  PaymentStatus,
} from "../customer-orders/client.ts";
import { detectProofImageType, MAX_PROOF_BYTES } from "../payments/image.ts";
import { DEFAULT_NOT_RECEIVED_REASON } from "../payments/slip-check-view.ts";
import type { DemoLoyalty, LoyaltyOrderFacts } from "./loyalty.ts";

/** Real `UNPAID_ORDER_MINUTES` (lib/orders/expiry.ts): an unpaid order is cancelled after 15 minutes. */
export const UNPAID_ORDER_MINUTES = 15;
const PAYMENT_WINDOW_MS = UNPAID_ORDER_MINUTES * 60 * 1000;
/** Real `LATE_SLIP_WINDOW_MS` (lib/payments/handlers.ts): one late slip for 24 hours after the expiry. */
export const LATE_SLIP_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Real `IDEMPOTENCY_KEY` (lib/orders/handlers.ts). */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * DEMO CHANGE: the text inside the sample QR. It is not a PromptPay payload and names
 * no account, so a banking app cannot pay with it.
 */
export const SAMPLE_QR_TEXT = "DEMO ONLY - sample QR of a portfolio demo. Not a PromptPay code. Do not pay.";
/** DEMO CHANGE: shown where the real screen shows the shop's PromptPay number. */
export const SAMPLE_PROMPTPAY = { id_display: "ตัวอย่าง (ไม่มีบัญชีจริง)", account_name: "Demo Tea Bar" } as const;

/** What a quote (or a fee request with a fee) held, kept so an order can be made from it. */
export type DemoCheckoutSnapshot = {
  source_kind: "quote" | "fee_request";
  source_id: string;
  /** null for a fee request that has no fee yet. */
  expires_at: string | null;
  total_satang: number | null;
  item_subtotal_satang: number;
  delivery_fee_satang: number;
  discount_satang: number;
  /** The promo code the quote was priced with (a loyalty coupon), or null. */
  promo_code: string | null;
  delivery_method: "IN_HOUSE" | "EXTERNAL" | "SHOP_ARRANGED" | "PICKUP";
  lines: PricedLine[];
  notes: Array<string | undefined>;
  recipient: CustomerOrderView["recipient"];
};

type Proof = { proof_id: string; submitted_at: string; review_status: "PENDING" | "ACCEPTED" | "REJECTED"; late: boolean; bytes: number };

type DemoOrder = {
  order: CustomerOrderView;
  payment_status: PaymentStatus;
  rejection_reason: string | null;
  payment_window_started_at: string;
  expired_unpaid_at: string | null;
  late_slip_sent: boolean;
  proofs: Proof[];
};

export type DemoResponse = { status: number; body: unknown };

const err = (status: number, code: string): DemoResponse => ({ status, body: { error: { code } } });

/**
 * The steps the demo's "shop side" buttons can take. Slip steps are the real slip pop-up's
 * (`AdminSlipPopup`, `AdminLateSlipPanel`); order steps are the real admin order page's
 * `NEXT_STEP` (`AdminOrders.tsx`), the buttons staff use for LINE orders.
 */
export type DemoShopAction =
  | "PAYMENT_RECEIVED"
  | "PAYMENT_NOT_RECEIVED"
  | "REVIVE_LATE"
  | "START_PREPARING"
  | "READY_FOR_HANDOFF"
  | "COMPLETE";

type DeliveryView = { method: string; status: string };

/**
 * Copied as is from the real `deliveryStepsBeforeClose` (components/admin/AdminOrders.tsx):
 * delivery steps still missing before a delivered order can be closed (rider booked / on the
 * way). Empty = nothing to chain.
 */
export function deliveryStepsBeforeClose(delivery: { method: string; status: string } | null): Array<{ from: string; to: "IN_TRANSIT" | "DELIVERED" }> {
  if (!delivery || delivery.method === "PICKUP") return [];
  if (delivery.status === "IN_TRANSIT") return [{ from: "IN_TRANSIT", to: "DELIVERED" }];
  if (delivery.status === "BOOKED") return [{ from: "BOOKED", to: "IN_TRANSIT" }, { from: "IN_TRANSIT", to: "DELIVERED" }];
  if (delivery.status === "PENDING" && delivery.method !== "EXTERNAL") return [{ from: "PENDING", to: "IN_TRANSIT" }, { from: "IN_TRANSIT", to: "DELIVERED" }];
  return [];
}

/**
 * DEMO CHANGE: for an external rider (Lalamove) the real shop books the rider on the order
 * page first (delivery WAITING_FOR_MANUAL_BOOKING → BOOKED). The demo has no rider booking,
 * so it treats such a delivery as booked when the shop closes the order.
 */
export function deliveryAfterSkippedBooking(delivery: DeliveryView | null): DeliveryView | null {
  if (delivery && delivery.method === "EXTERNAL" && delivery.status === "WAITING_FOR_MANUAL_BOOKING") return { ...delivery, status: "BOOKED" };
  return delivery;
}

/** True when the real close button reads "ส่งถึงแล้ว + ปิดออเดอร์" (delivery steps chained before closing). */
export function closeChainsDelivery(delivery: DeliveryView | null): boolean {
  return deliveryStepsBeforeClose(deliveryAfterSkippedBooking(delivery)).length > 0;
}

export function createDemoOrderBook(rows: CatalogRows, now: () => Date, loyalty: DemoLoyalty | null = null) {
  const sources = new Map<string, DemoCheckoutSnapshot>();
  const used = new Map<string, string>(); // source id → order id
  const orders = new Map<string, DemoOrder>();
  const keys = new Map<string, { order_id: string; hash: string }>();
  let orderNumber = 100;
  let idCounter = 0;

  const productEn = (id: string) => rows.products.find((p) => p.id === id)?.name_en ?? null;
  const groupEn = (id: string) => rows.optionGroups.find((g) => g.id === id)?.name_en ?? null;
  const valueEn = (id: string) => rows.optionValues.find((v) => v.id === id)?.name_en ?? null;

  function newId(): string {
    idCounter += 1;
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `demo-order-${idCounter}`;
  }

  /** Real expiry job (`expire_unpaid_orders`): an unpaid order with no slip waiting is cancelled after 15 minutes. */
  function expire(record: DemoOrder): void {
    const awaiting = record.order.status === "AWAITING_PAYMENT" && (record.payment_status === "PENDING" || record.payment_status === "REJECTED");
    if (!awaiting) return;
    const deadline = Date.parse(record.payment_window_started_at) + PAYMENT_WINDOW_MS;
    if (now().getTime() < deadline) return;
    record.order.status = "CANCELLED";
    record.expired_unpaid_at = new Date(deadline).toISOString();
    // Real expiry also cancels the delivery.
    cancelDelivery(record);
    // Real trigger: an order cancelled before payment gives its loyalty coupon back.
    loyalty?.releaseCoupon(record.order.order_id);
  }

  function loyaltyFacts(record: DemoOrder): LoyaltyOrderFacts {
    return {
      order_id: record.order.order_id,
      order_number: record.order.order_number,
      item_subtotal_satang: record.order.item_subtotal_satang,
      discount_satang: record.order.discount_satang,
      paid: record.payment_status === "PAID",
    };
  }

  /** Real rule: a cancelled order's delivery becomes CANCELLED unless it was already delivered. */
  function cancelDelivery(record: DemoOrder): void {
    const delivery = record.order.delivery;
    if (delivery && delivery.status !== "DELIVERED" && delivery.status !== "CANCELLED") delivery.status = "CANCELLED";
  }

  /** Real payment verification: an external-rider delivery then waits for the shop to book a rider. */
  function deliveryAfterPayment(record: DemoOrder): void {
    const delivery = record.order.delivery;
    if (!delivery) return;
    // Real late-slip revive: the expiry cancelled the delivery; it starts again like after a normal verification.
    if (delivery.status === "CANCELLED") delivery.status = "PENDING";
    if (delivery.method === "EXTERNAL" && delivery.status === "PENDING") delivery.status = "WAITING_FOR_MANUAL_BOOKING";
  }

  function find(orderId: string): DemoOrder | null {
    const record = orders.get(orderId) ?? null;
    if (record) expire(record);
    return record;
  }

  function syncOrderPayment(record: DemoOrder): void {
    record.order.payment = { status: record.payment_status, amount_satang: record.order.total_satang };
  }

  /** Which shop-side steps the demo can take on this order now (real staff rules). */
  function shopActions(orderId: string): DemoShopAction[] {
    const record = find(orderId);
    if (!record) return [];
    const waitingProof = record.proofs.find((p) => p.review_status === "PENDING");
    if (record.payment_status === "UNDER_REVIEW" && waitingProof) {
      return waitingProof.late ? ["REVIVE_LATE", "PAYMENT_NOT_RECEIVED"] : ["PAYMENT_RECEIVED", "PAYMENT_NOT_RECEIVED"];
    }
    if (record.payment_status !== "PAID") return [];
    switch (record.order.status) {
      case "CONFIRMED":
        return ["START_PREPARING"];
      case "PREPARING":
        return ["READY_FOR_HANDOFF"];
      case "READY_FOR_HANDOFF":
        return ["COMPLETE"];
      default:
        return [];
    }
  }


  return {
    shopActions,

    /** The order's delivery as the shop side sees it (method and status), or null. */
    shopDelivery(orderId: string): DeliveryView | null {
      const delivery = find(orderId)?.order.delivery;
      return delivery ? { method: delivery.method, status: delivery.status } : null;
    },

    /** Keeps what a quote or fee request held (the real server stores it in the database). */
    remember(snapshot: DemoCheckoutSnapshot): void {
      sources.set(snapshot.source_id, snapshot);
    },

    /** As the real POST /api/orders. */
    createOrder(body: { quote_id?: unknown; fee_request_id?: unknown; confirmed_total_satang?: unknown }, idempotencyKey: string): DemoResponse {
      if (!IDEMPOTENCY_KEY.test(idempotencyKey)) return err(400, "IDEMPOTENCY_KEY_REQUIRED");
      const hasQuote = typeof body.quote_id === "string";
      const hasRequest = typeof body.fee_request_id === "string";
      const total = body.confirmed_total_satang;
      if (hasQuote === hasRequest || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) {
        return err(400, "VALIDATION_FAILED");
      }
      const sourceId = (hasQuote ? body.quote_id : body.fee_request_id) as string;
      const hash = `${hasQuote ? "QUOTE" : "FEE_REQUEST"}:${sourceId}:${total}`;
      const replay = keys.get(idempotencyKey);
      if (replay) {
        if (replay.hash !== hash) return err(409, "IDEMPOTENCY_CONFLICT");
        const record = orders.get(replay.order_id);
        if (record) {
          const { order_id, order_number, total_satang } = record.order;
          return { status: 200, body: { order: { order_id, order_number, total_satang }, replayed: true } };
        }
      }
      const source = sources.get(sourceId);
      if (!source || source.source_kind !== (hasQuote ? "quote" : "fee_request")) return err(404, "NOT_FOUND");
      if (used.has(sourceId)) return err(409, "ALREADY_ORDERED");
      if (source.total_satang === null) return err(409, "INVALID_STATE");
      if (source.expires_at !== null && now().getTime() >= Date.parse(source.expires_at)) return err(409, "QUOTE_EXPIRED");
      if (source.total_satang !== total) return err(409, "TOTAL_CHANGED");
      if (source.total_satang === 0) return err(422, "ZERO_TOTAL_UNSUPPORTED");

      const orderId = newId();
      // Real order-insert trigger: a loyalty coupon must still be available, and is then used.
      if (source.promo_code && loyalty && !loyalty.useCoupon(source.promo_code, orderId)) return err(409, "PROMO_CHANGED");
      orderNumber += 1;
      const at = now().toISOString();
      const order: CustomerOrderView = {
        order_id: orderId,
        order_number: orderNumber,
        status: "AWAITING_PAYMENT",
        created_at: at,
        item_subtotal_satang: source.item_subtotal_satang,
        delivery_fee_satang: source.delivery_fee_satang,
        discount_satang: source.discount_satang,
        total_satang: source.total_satang,
        promo_code: source.promo_code,
        recipient: { ...source.recipient },
        // The demo never books a rider, so there is no tracking link.
        delivery: { method: source.delivery_method, status: "PENDING", tracking_url: null },
        payment: { status: "PENDING", amount_satang: source.total_satang },
        lines: source.lines.map((line, index) => ({
          product_id: line.product_id,
          product_name: line.product_name,
          product_name_en: productEn(line.product_id),
          customer_note: source.notes[index]?.trim() || null,
          quantity: line.quantity,
          line_total_satang: line.line_total_satang,
          options: line.options.map((o) => ({
            option_value_id: o.option_value_id,
            group_name: o.group_name,
            group_name_en: groupEn(o.group_id),
            option_name: o.option_name,
            option_name_en: valueEn(o.option_value_id),
          })),
        })),
      };
      orders.set(orderId, {
        order,
        payment_status: "PENDING",
        rejection_reason: null,
        payment_window_started_at: at,
        expired_unpaid_at: null,
        late_slip_sent: false,
        proofs: [],
      });
      used.set(sourceId, orderId);
      keys.set(idempotencyKey, { order_id: orderId, hash });
      return { status: 201, body: { order: { order_id: orderId, order_number: orderNumber, total_satang: order.total_satang }, replayed: false } };
    },

    /** As the real GET /api/orders (`listOrdersForCustomer`): newest first, at most 50. */
    listOrders(): DemoResponse {
      const list = [...orders.values()]
        .map((record) => {
          expire(record);
          const { order } = record;
          return {
            order_id: order.order_id,
            order_number: order.order_number,
            status: order.status,
            created_at: order.created_at,
            total_satang: order.total_satang,
            item_count: order.lines.reduce((sum, line) => sum + line.quantity, 0),
            payment_status: record.payment_status as string | null,
          };
        })
        .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.order_number - a.order_number))
        .slice(0, 50);
      return { status: 200, body: { orders: list } };
    },

    /** What the loyalty rules need to know about one order, or null when it is not found. */
    loyaltyFacts(orderId: string): LoyaltyOrderFacts | null {
      const record = find(orderId);
      return record ? loyaltyFacts(record) : null;
    },

    /** As the real GET /api/orders/:id. */
    getOrder(orderId: string): DemoResponse {
      const record = find(orderId);
      if (!record) return err(404, "NOT_FOUND");
      return { status: 200, body: { order: structuredClone(record.order) } };
    },

    /** As the real GET /api/orders/:id/payment (lib/payments/handlers.ts getCustomerPayment). */
    getPayment(orderId: string): DemoResponse {
      const record = find(orderId);
      if (!record) return err(404, "NOT_FOUND");
      const status = record.payment_status;
      const awaitingProof = record.order.status === "AWAITING_PAYMENT" && (status === "PENDING" || status === "REJECTED");
      const lateSlipAllowed =
        record.order.status === "CANCELLED" &&
        record.expired_unpaid_at !== null &&
        now().getTime() - Date.parse(record.expired_unpaid_at) <= LATE_SLIP_WINDOW_MS &&
        (status === "PENDING" || status === "REJECTED") &&
        !record.late_slip_sent;
      const latest = record.proofs[record.proofs.length - 1] ?? null;
      const view: CustomerPaymentView = {
        payment: {
          order_number: record.order.order_number,
          order_status: record.order.status,
          status,
          amount_satang: record.order.total_satang,
          rejection_reason: record.rejection_reason,
          latest_proof: latest ? { submitted_at: latest.submitted_at, review_status: latest.review_status } : null,
          proof_count: record.proofs.length,
          can_submit_proof: awaitingProof || lateSlipAllowed,
          late_slip_allowed: lateSlipAllowed,
          late_slip_sent: record.late_slip_sent,
          can_cancel: awaitingProof,
        },
        // DEMO CHANGE: no real PromptPay number; the QR holds a "cannot be paid" text.
        promptpay: awaitingProof ? { ...SAMPLE_PROMPTPAY, qr_payload: SAMPLE_QR_TEXT } : null,
        pay_by: awaitingProof ? new Date(Date.parse(record.payment_window_started_at) + PAYMENT_WINDOW_MS).toISOString() : null,
        server_time: now().toISOString(),
      };
      return { status: 200, body: view };
    },

    /** As the real POST /api/orders/:id/cancel. */
    cancelOrder(orderId: string): DemoResponse {
      const record = find(orderId);
      if (!record) return err(404, "NOT_FOUND");
      const awaitingProof =
        record.order.status === "AWAITING_PAYMENT" && (record.payment_status === "PENDING" || record.payment_status === "REJECTED");
      if (!awaitingProof) return err(409, "ORDER_NOT_CANCELLABLE");
      record.order.status = "CANCELLED";
      cancelDelivery(record);
      loyalty?.releaseCoupon(orderId);
      return { status: 200, body: { order: { status: "CANCELLED" } } };
    },

    /**
     * As the real POST /api/orders/:id/payment-proof: JPEG, PNG or WebP by its bytes,
     * at most 5 MB. The picture is not kept (only its size), and nothing is uploaded.
     */
    async submitProof(orderId: string, file: unknown, idempotencyKey: string): Promise<DemoResponse> {
      if (!IDEMPOTENCY_KEY.test(idempotencyKey)) return err(400, "IDEMPOTENCY_KEY_REQUIRED");
      if (!file || typeof file === "string" || typeof (file as Blob).arrayBuffer !== "function") return err(422, "VALIDATION_FAILED");
      const blob = file as Blob;
      if (blob.size > MAX_PROOF_BYTES) return err(413, "REQUEST_TOO_LARGE");
      if (blob.size === 0) return err(422, "VALIDATION_FAILED");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (!detectProofImageType(bytes)) return err(415, "UNSUPPORTED_MEDIA_TYPE");
      const record = find(orderId);
      if (!record) return err(404, "NOT_FOUND");
      const replayKey = `proof:${orderId}:${idempotencyKey}`;
      if (keys.has(replayKey)) return { status: 200, body: { payment: { status: record.payment_status }, replayed: true } };
      const late =
        record.order.status === "CANCELLED" &&
        record.expired_unpaid_at !== null &&
        now().getTime() - Date.parse(record.expired_unpaid_at) <= LATE_SLIP_WINDOW_MS &&
        !record.late_slip_sent;
      if (record.order.status !== "AWAITING_PAYMENT" && !late) return err(409, "ORDER_NOT_AWAITING_PAYMENT");
      if (record.payment_status !== "PENDING" && record.payment_status !== "REJECTED") return err(409, "PAYMENT_NOT_AWAITING_PROOF");
      record.proofs.push({ proof_id: newId(), submitted_at: now().toISOString(), review_status: "PENDING", late, bytes: bytes.byteLength });
      record.payment_status = "UNDER_REVIEW";
      if (late) record.late_slip_sent = true;
      syncOrderPayment(record);
      keys.set(replayKey, { order_id: orderId, hash: replayKey });
      return { status: 201, body: { payment: { status: "UNDER_REVIEW" }, replayed: false } };
    },

    /**
     * Takes one shop-side step (stands in for the staff screens of the real app).
     * `reason` is the "ไม่ได้รับยอด" message to the customer, as typed on the real pop-up.
     */
    shopAct(orderId: string, action: DemoShopAction, reason?: string): boolean {
      const record = find(orderId);
      if (!record || !shopActions(orderId).includes(action)) return false;
      const proof = record.proofs.find((p) => p.review_status === "PENDING");
      switch (action) {
        case "PAYMENT_RECEIVED":
        case "REVIVE_LATE":
          // Real late-slip revive: the expiry gave the coupon back, so it is taken again; if it
          // was used since, the revive fails (`payment_promo_unavailable`).
          if (action === "REVIVE_LATE" && record.order.promo_code && loyalty && !loyalty.useCoupon(record.order.promo_code, orderId)) return false;
          if (proof) proof.review_status = "ACCEPTED";
          record.payment_status = "PAID";
          record.rejection_reason = null;
          record.order.status = "CONFIRMED";
          deliveryAfterPayment(record);
          // Real trigger: a member earns the order's points when its payment becomes PAID.
          loyalty?.onPaid(loyaltyFacts(record));
          break;
        case "PAYMENT_NOT_RECEIVED": {
          // Real pop-up: the reason box starts with the default text and cannot be sent empty (300 characters at most).
          const text = (reason ?? DEFAULT_NOT_RECEIVED_REASON).trim().slice(0, 300);
          if (!text) return false;
          if (proof) proof.review_status = "REJECTED";
          record.payment_status = "REJECTED";
          record.rejection_reason = text;
          // Real rule: a rejected on-time slip starts a fresh 15-minute window.
          if (!proof?.late) record.payment_window_started_at = now().toISOString();
          break;
        }
        case "START_PREPARING":
          record.order.status = "PREPARING";
          break;
        case "READY_FOR_HANDOFF":
          record.order.status = "READY_FOR_HANDOFF";
          break;
        case "COMPLETE": {
          // As the real `move("COMPLETED")`: one press first takes the delivery steps still missing
          // (deliveryStepsBeforeClose, "ส่งถึงแล้ว + ปิดออเดอร์"), then completes the order. A pickup
          // order's delivery is marked delivered by the real server when it completes.
          const delivery = record.order.delivery;
          if (delivery) {
            const ready = deliveryAfterSkippedBooking(delivery);
            if (ready) delivery.status = ready.status;
            for (const step of deliveryStepsBeforeClose(delivery)) delivery.status = step.to;
            if (delivery.method === "PICKUP" && delivery.status === "PENDING") delivery.status = "DELIVERED";
            // Real server rule: a delivery must be delivered before the order can be completed.
            if (delivery.status !== "DELIVERED") return false;
          }
          record.order.status = "COMPLETED";
          break;
        }
      }
      syncOrderPayment(record);
      return true;
    },
  };
}

export type DemoOrderBook = ReturnType<typeof createDemoOrderBook>;
export type { OrderStatus };

/**
 * The demo's stand-in for the real POS database functions that write and read counter orders.
 * Everything is kept in memory for one page load. Each function runs the real rules, in the real
 * order, from the latest migration that defines it in `endlesszotk-ai/Line-direct-order` @ 3aad793:
 *
 *   createOrder    → `pos_create_order` (20270135_pos_promptpay_reference_and_round_review.sql),
 *                    pricing by `pos_price_lines` (20270125_pos_platform_channels.sql), the insert
 *                    triggers `orders_channel_before_insert` (queue number per Bangkok day,
 *                    20270123_pos_channels_core.sql) and `orders_check_duplicate_reference`
 *                    (20270133_audit_fixes_stock_and_pos.sql)
 *   confirmPayment → `pos_confirm_payment` (20270135)
 *   cancelOrder    → `pos_cancel_order` (20270129_pos_scrutiny_fixes.sql), with the refund
 *                    record's effect on the payment from `financial_integrity_guards`
 *   listOrders, getOrder → `lib/pos/repository.ts` (the same filters, order and page limit)
 *   findMember     → `pos_find_member`
 *
 * A failure throws `PosError` with the code the real `mapPosDatabaseError` gives the database
 * message (for example `pos_cash_insufficient` → CASH_INSUFFICIENT).
 *
 * DEMO CHANGE: the sample shop has no members and no promo codes, so a member lookup finds no one
 * and any promo code is refused, as the real functions do when none exist. Stock, audit logs and
 * the Owner's LINE alerts are side effects the demo does not keep. There is no `request_hash` hex
 * check: the demo compares the request fingerprints directly (see `handlers.ts`).
 */
import type { CatalogRows } from "../../../line-ordering/lib/catalog/types.ts";
import { shopDate } from "../admin-reports/ranges.ts";
import type { StaffRole } from "../staff-auth/permissions.ts";
import {
  POS_ORDER_PAGE_SIZE,
  PosError,
  type ChannelPrices,
  type PosChannel,
  type PosCreateOrderInput,
  type PosCreatedOrder,
  type PosMember,
  type PosOrderDetail,
  type PosOrderPage,
  type PosOrderQuery,
  type PosOrderSummary,
  type PosServiceMode,
} from "../pos/types.ts";

type PaymentStatus = "PENDING" | "PAID" | "PARTIALLY_REFUNDED" | "REFUNDED";

type DemoOrderOption = { option_value_id: string; group_name: string; option_name: string; additional_price_satang: number };

type DemoOrderItem = {
  product_name: string;
  quantity: number;
  base_unit_price_satang: number;
  line_total_satang: number;
  note: string | null;
  options: DemoOrderOption[];
};

export type DemoOrder = {
  id: string;
  order_number: number;
  queue_number: number;
  queue_date: string;
  channel: PosChannel;
  service_mode: PosServiceMode;
  status: string;
  created_at: string;
  item_subtotal_satang: number;
  discount_satang: number;
  discount_reason: string | null;
  promo_code: string | null;
  total_satang: number;
  external_reference: string | null;
  gp_percent: number | null;
  platform_fee_satang: number | null;
  platform_net_satang: number | null;
  shift_id: string;
  items: DemoOrderItem[];
  payment: {
    method: string;
    status: PaymentStatus;
    amount_satang: number;
    amount_received_satang: number | null;
    change_satang: number | null;
    promptpay_reference: string | null;
  };
  /** Real `refunds` rows: every demo refund completes at once; `shift_id` is the round open when it was paid out (null when none). */
  refunds: Array<{ id: string; amount_satang: number; shift_id: string | null }>;
};

/** Real `pos_create_order` cash cap (100,000,000 satang). */
const MAX_CASH_SATANG = 100_000_000;
const ACTIVE_STATES = ["AWAITING_PAYMENT", "CONFIRMED", "PREPARING", "READY_FOR_HANDOFF"];

export type DemoOrderBookOptions = {
  rows: CatalogRows;
  channels: PosChannel[];
  /** Each platform channel's own price table (`channel_product_prices` / `channel_option_prices`). */
  channelPrices: Record<string, ChannelPrices>;
  modulePlatforms: () => boolean;
  role: StaffRole;
  /** The open sales round, or null when none is open. */
  openShiftId: () => string | null;
  now: () => Date;
  newId: () => string;
};

export function createDemoOrderBook(options: DemoOrderBookOptions) {
  const { rows, channels, channelPrices, role, now, newId } = options;
  const orders: DemoOrder[] = [];
  /** Real `idempotency_keys` for scope `pos.order.create` (one signed-in actor in the demo). */
  const keys = new Map<string, { requestHash: string; orderId: string }>();
  /** Real `daily_queue_counters`: the last queue number given out on each Bangkok day. */
  const queueCounters = new Map<string, number>();
  let lastOrderNumber = 0;

  const privileged = role === "OWNER" || role === "MANAGER";

  /** Real `pos_price_lines`: prices every line on the channel or raises. */
  function priceLines(channel: PosChannel, lines: PosCreateOrderInput["lines"]): { subtotal: number; lines: DemoOrderItem[] } {
    if (channel.kind === "ONLINE") throw new PosError("CHANNEL_UNSUPPORTED");
    if (lines.length < 1 || lines.length > 50) throw new PosError("INVALID");
    const prices = channel.kind === "PLATFORM" ? channelPrices[channel.id] ?? { products: [], options: [] } : null;
    let subtotal = 0;
    const out: DemoOrderItem[] = [];
    for (const line of lines) {
      if (line.quantity < 1 || line.quantity > 20) throw new PosError("INVALID");
      const note = line.note?.trim() || null;
      if (note !== null && note.length > 140) throw new PosError("INVALID");
      const product = rows.products.find((p) => p.id === line.product_id && p.is_active);
      const category = product ? rows.categories.find((c) => c.id === product.category_id && c.is_active) : undefined;
      if (!product || !category) throw new PosError("CATALOG_CHANGED");
      // A platform channel sells only what has a price in its own price table.
      let base = product.base_price_satang;
      if (prices) {
        const row = prices.products.find((p) => p.product_id === product.id);
        if (!row) throw new PosError("NOT_SOLD");
        base = row.price_satang;
      }
      const chosen: Array<DemoOrderOption & { groupSort: number; valueSort: number }> = [];
      for (const o of line.options) {
        const value = rows.optionValues.find((v) => v.id === o.option_value_id && v.is_active);
        const group = value ? rows.optionGroups.find((g) => g.id === value.group_id && g.is_active && g.product_id === product.id) : undefined;
        if (!value || !group) continue; // counted below: every option must exist and belong to the product
        const channelPrice = prices ? prices.options.find((p) => p.option_value_id === value.id) : undefined;
        chosen.push({
          option_value_id: value.id,
          group_name: group.name,
          option_name: value.name,
          additional_price_satang: prices ? (channelPrice ? channelPrice.additional_price_satang : Number.NaN) : value.additional_price_satang,
          groupSort: group.sort_order,
          valueSort: value.sort_order,
        });
      }
      const distinct = new Set(line.options.map((o) => o.option_value_id)).size;
      if (chosen.length !== line.options.length || distinct !== line.options.length) throw new PosError("CATALOG_CHANGED");
      if (chosen.some((o) => Number.isNaN(o.additional_price_satang))) throw new PosError("NOT_SOLD");
      // required/min/max of every active group
      for (const g of rows.optionGroups.filter((x) => x.product_id === product.id && x.is_active)) {
        const picked = chosen.filter((o) => rows.optionValues.find((v) => v.id === o.option_value_id)?.group_id === g.id).length;
        if (picked < g.min_selections || picked > g.max_selections) throw new PosError("CATALOG_CHANGED");
      }
      chosen.sort((a, b) => a.groupSort - b.groupSort || a.group_name.localeCompare(b.group_name) || a.valueSort - b.valueSort || a.option_name.localeCompare(b.option_name));
      const extra = chosen.reduce((sum, o) => sum + o.additional_price_satang, 0);
      const lineTotal = (base + extra) * line.quantity;
      subtotal += lineTotal;
      out.push({
        product_name: product.name,
        quantity: line.quantity,
        base_unit_price_satang: base,
        line_total_satang: lineTotal,
        note,
        options: chosen.map(({ option_value_id, group_name, option_name, additional_price_satang }) => ({ option_value_id, group_name, option_name, additional_price_satang })),
      });
    }
    return { subtotal, lines: out };
  }

  function created(order: DemoOrder, replayed: boolean): PosCreatedOrder {
    return {
      order_id: order.id,
      order_number: order.order_number,
      queue_number: order.queue_number,
      total_satang: order.total_satang,
      change_satang: order.payment.change_satang ?? 0,
      status: order.status,
      replayed,
    };
  }

  /** Real `pos_create_order`. */
  function createOrder(input: PosCreateOrderInput & { idempotency_key: string; request_hash: string }): PosCreatedOrder {
    const at = now();
    const method = input.payment_method;
    const manual = input.manual_discount_satang ?? 0;
    let reason = input.discount_reason?.trim() || null;
    const reference = input.external_reference?.trim() || null;
    const ppReference = input.promptpay_reference?.trim() || null;
    const promo = input.promo_code?.trim() || null;
    if (
      !input.channel_code || !["DINE_IN", "TAKEAWAY"].includes(input.service_mode)
      || !["CASH", "PROMPTPAY", "PLATFORM"].includes(method) || manual < 0
      || !/^[A-Za-z0-9_-]{16,128}$/.test(input.idempotency_key)
      || (reason !== null && reason.length > 200)
      || (reference !== null && reference.length > 60)
      || (ppReference !== null && (ppReference.length > 40 || method !== "PROMPTPAY" || !input.pay_now))
    ) {
      throw new PosError("INVALID");
    }

    const channel = channels.find((c) => c.code === input.channel_code && c.is_active);
    if (!channel) throw new PosError("NOT_FOUND");
    if ((channel.kind === "POS" && method !== "CASH" && method !== "PROMPTPAY") || (channel.kind === "PLATFORM" && method !== "PLATFORM")) {
      throw new PosError("PAYMENT_METHOD");
    }
    if (channel.kind === "ONLINE") throw new PosError("CHANNEL_UNSUPPORTED");
    if (channel.kind === "PLATFORM" && !options.modulePlatforms()) throw new PosError("DISABLED");

    // Replay of the same request returns the same order.
    const saved = keys.get(input.idempotency_key);
    if (saved) {
      if (saved.requestHash !== input.request_hash) throw new PosError("IDEMPOTENCY_CONFLICT");
      const order = orders.find((o) => o.id === saved.orderId) as DemoOrder;
      return created(order, true);
    }

    const shiftId = options.openShiftId();
    if (shiftId === null) throw new PosError("SHIFT_REQUIRED");

    // The sample shop has no loyalty members (see the file note).
    if (input.member_customer_id !== null) throw new PosError("MEMBER_NOT_FOUND");

    const priced = priceLines(channel, input.lines);
    const subtotal = priced.subtotal;

    // One discount at most: a stored promo code (any staff) or a manual amount (OWNER/MANAGER).
    let discount = 0;
    if (promo !== null && manual > 0) throw new PosError("INVALID");
    if (channel.kind === "PLATFORM" && (promo !== null || manual > 0)) throw new PosError("DISCOUNT_FORBIDDEN");
    if (promo !== null) {
      // No promo code exists in the sample shop, so none has a per-customer limit and none is VALID.
      throw new PosError("PROMO_INVALID");
    } else if (manual > 0) {
      if (!privileged) throw new PosError("DISCOUNT_FORBIDDEN");
      if (reason === null) throw new PosError("REASON_REQUIRED");
      if (manual > subtotal) throw new PosError("DISCOUNT_TOO_LARGE");
      discount = manual;
    } else {
      reason = null;
    }

    const total = subtotal - discount;
    if (total <= 0) throw new PosError("ZERO_TOTAL");
    if (channel.kind === "PLATFORM" && reference === null) throw new PosError("REFERENCE_REQUIRED");
    if (channel.kind === "POS" && reference !== null) throw new PosError("INVALID");
    // A platform collects the money itself: the order is paid when it is entered.
    if (channel.kind === "PLATFORM" && !input.pay_now) throw new PosError("PAYMENT_METHOD");
    let change: number | null = null;
    if (input.pay_now && method === "CASH") {
      const cash = input.cash_received_satang;
      if (cash === null || cash < total || cash > MAX_CASH_SATANG) throw new PosError("CASH_INSUFFICIENT");
      change = cash - total;
    }

    // Platform commission is a snapshot of the channel's GP% at the time of the order.
    let gp: number | null = null;
    let fee: number | null = null;
    let net: number | null = null;
    if (channel.kind === "PLATFORM") {
      gp = channel.gp_percent ?? 0;
      fee = Math.round((total * gp) / 100);
      net = total - fee;
    }

    // Insert trigger: one live order per platform reference.
    if (reference !== null && orders.some((o) => o.channel.id === channel.id && o.external_reference !== null
      && o.external_reference.trim().toLowerCase() === reference.toLowerCase() && o.status !== "CANCELLED")) {
      throw new PosError("DUPLICATE_REFERENCE");
    }
    // Insert trigger: the next queue number of the Bangkok day.
    const queueDate = shopDate(at.getTime());
    const queueNumber = (queueCounters.get(queueDate) ?? 0) + 1;
    queueCounters.set(queueDate, queueNumber);
    lastOrderNumber += 1;

    const order: DemoOrder = {
      id: newId(),
      order_number: lastOrderNumber,
      queue_number: queueNumber,
      queue_date: queueDate,
      channel,
      service_mode: input.service_mode,
      status: "AWAITING_PAYMENT",
      created_at: at.toISOString(),
      item_subtotal_satang: subtotal,
      discount_satang: discount,
      discount_reason: reason,
      promo_code: null,
      total_satang: total,
      external_reference: reference,
      gp_percent: gp,
      platform_fee_satang: fee,
      platform_net_satang: net,
      shift_id: shiftId,
      items: priced.lines,
      payment: { method, status: "PENDING", amount_satang: total, amount_received_satang: null, change_satang: null, promptpay_reference: null },
      refunds: [],
    };
    if (input.pay_now) {
      order.payment.status = "PAID";
      order.payment.amount_received_satang = method === "CASH" ? input.cash_received_satang : null;
      order.payment.change_satang = method === "CASH" ? change : null;
      order.payment.promptpay_reference = ppReference;
      order.status = "COMPLETED";
    }
    orders.push(order);
    keys.set(input.idempotency_key, { requestHash: input.request_hash, orderId: order.id });
    return created(order, false);
  }

  /** Real `pos_confirm_payment`. */
  function confirmPayment(orderId: string, cashReceived: number | null, promptpayReference: string | null) {
    const ppReference = promptpayReference?.trim() || null;
    if (ppReference !== null && ppReference.length > 40) throw new PosError("INVALID");
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new PosError("NOT_FOUND");
    if (order.channel.kind === "ONLINE") throw new PosError("NOT_FOUND");
    const payment = order.payment;
    if (["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status) && order.status !== "CANCELLED") {
      return { order_id: order.id, status: order.status, change_satang: payment.change_satang ?? 0, replayed: true };
    }
    if (order.status !== "AWAITING_PAYMENT" || payment.status !== "PENDING") throw new PosError("ORDER_STATE");
    if (ppReference !== null && payment.method !== "PROMPTPAY") throw new PosError("INVALID");
    let change: number | null = null;
    if (payment.method === "CASH") {
      if (cashReceived === null || cashReceived < payment.amount_satang || cashReceived > MAX_CASH_SATANG) throw new PosError("CASH_INSUFFICIENT");
      change = cashReceived - payment.amount_satang;
    }
    payment.status = "PAID";
    payment.amount_received_satang = payment.method === "CASH" ? cashReceived : null;
    payment.change_satang = payment.method === "CASH" ? change : null;
    payment.promptpay_reference = ppReference;
    order.status = "COMPLETED";
    return { order_id: order.id, status: "COMPLETED", change_satang: change ?? 0, replayed: false };
  }

  const refunded = (order: DemoOrder) => order.refunds.reduce((sum, r) => sum + r.amount_satang, 0);

  /** Real `pos_cancel_order`. */
  function cancelOrder(orderId: string, reasonText: string) {
    const reason = reasonText.trim() || null;
    if (reason === null || reason.length > 300) throw new PosError("INVALID");
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new PosError("NOT_FOUND");
    if (order.channel.kind === "ONLINE") throw new PosError("NOT_FOUND");
    const payment = order.payment;
    if (order.status === "CANCELLED") {
      return { order_id: order.id, status: order.status, refund_id: order.refunds[0]?.id ?? null, refunded_satang: refunded(order), replayed: true };
    }
    if (order.status === "COMPLETED") {
      // Refund after the drink was handed over: OWNER/MANAGER only, a paid order only, and only on
      // the Bangkok day the order was placed.
      if (!privileged) throw new PosError("CANCEL_FORBIDDEN");
      if (payment.status !== "PAID" && payment.status !== "PARTIALLY_REFUNDED") throw new PosError("ORDER_STATE");
      if (shopDate(Date.parse(order.created_at)) !== shopDate(now().getTime())) throw new PosError("CANCEL_TOO_LATE");
    } else if (!ACTIVE_STATES.includes(order.status)) {
      throw new PosError("ORDER_STATE");
    }

    let refundId: string | null = null;
    if (payment.status === "PAID" || payment.status === "PARTIALLY_REFUNDED") {
      if (!privileged) throw new PosError("CANCEL_FORBIDDEN");
      // The drawer pays a cash refund, so a sales round must be open to record it against.
      if (options.openShiftId() === null && payment.method === "CASH") throw new PosError("SHIFT_REQUIRED");
      refundId = newId();
      order.refunds.push({ id: refundId, amount_satang: payment.amount_satang - refunded(order), shift_id: options.openShiftId() });
      // Completing the refund marks the payment refunded in full (or in part).
      payment.status = refunded(order) === payment.amount_satang ? "REFUNDED" : "PARTIALLY_REFUNDED";
    } else if (payment.status !== "PENDING") {
      throw new PosError("ORDER_STATE");
    }
    order.status = "CANCELLED";
    return { order_id: order.id, status: "CANCELLED", refund_id: refundId, refunded_satang: refunded(order), replayed: false };
  }

  function summary(order: DemoOrder): PosOrderSummary {
    return {
      order_id: order.id,
      order_number: order.order_number,
      queue_number: order.queue_number,
      channel_code: order.channel.code,
      channel_name: order.channel.name,
      channel_kind: order.channel.kind,
      external_reference: order.external_reference,
      service_mode: order.service_mode,
      status: order.status,
      created_at: order.created_at,
      total_satang: order.total_satang,
      payment_method: order.payment.method,
      payment_status: order.payment.status,
      item_count: order.items.reduce((sum, i) => sum + i.quantity, 0),
      lines: order.items.map((i) => ({ product_name: i.product_name, quantity: i.quantity, options: i.options.map((o) => o.option_name).filter(Boolean), note: i.note })),
    };
  }

  /** Real `listOrders` (repository.ts): every filter before the page limit. */
  function listOrders({ filter, channelCode, counterOnly, day, search, beforeNumber }: PosOrderQuery): PosOrderPage {
    let list = orders.slice();
    if (channelCode) {
      const channel = channels.find((c) => c.code === channelCode);
      if (!channel) return { orders: [], next_before: null };
      list = list.filter((o) => o.channel.id === channel.id);
    }
    // DEMO CHANGE: the real query leaves out the seeded LINE channel by its id (LINE_CHANNEL_ID);
    // the sample channels have no such id, so the demo leaves out the online channel, which is LINE.
    if (counterOnly) list = list.filter((o) => o.channel.kind !== "ONLINE");
    if (filter === "ACTIVE") list = list.filter((o) => o.status !== "COMPLETED" && o.status !== "CANCELLED");
    else if (filter !== "ALL") list = list.filter((o) => o.status === filter);
    if (day) list = list.filter((o) => shopDate(Date.parse(o.created_at)) === day);
    if (search !== null) list = list.filter((o) => o.order_number === search || o.queue_number === search);
    const active = filter === "ACTIVE";
    if (!active && beforeNumber !== null) list = list.filter((o) => o.order_number < beforeNumber);
    list = active ? list.sort((a, b) => a.created_at.localeCompare(b.created_at)) : list.sort((a, b) => b.order_number - a.order_number);
    const page = list.slice(0, POS_ORDER_PAGE_SIZE);
    const nextBefore = !active && page.length === POS_ORDER_PAGE_SIZE ? page[page.length - 1].order_number : null;
    return { orders: (active ? page.slice().reverse() : page).map(summary), next_before: nextBefore };
  }

  /** Real `getOrder` (repository.ts). */
  function getOrder(orderId: string): PosOrderDetail | null {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.channel.kind === "ONLINE") return null;
    const { lines: _lines, item_count: _count, ...base } = summary(order);
    void _lines;
    void _count;
    return {
      ...base,
      item_subtotal_satang: order.item_subtotal_satang,
      discount_satang: order.discount_satang,
      discount_reason: order.discount_reason,
      promo_code: order.promo_code,
      amount_received_satang: order.payment.amount_received_satang,
      change_satang: order.payment.change_satang,
      platform_fee_satang: order.platform_fee_satang,
      platform_net_satang: order.platform_net_satang,
      gp_percent: order.gp_percent,
      has_member: false,
      lines: order.items.map((i) => ({
        product_name: i.product_name,
        quantity: i.quantity,
        line_total_satang: i.line_total_satang,
        note: i.note,
        options: i.options.map((o) => ({ group_name: o.group_name, option_name: o.option_name, additional_price_satang: o.additional_price_satang })),
      })),
    };
  }

  /** Real `pos_find_member`: the sample shop has no members. */
  function findMember(phone: string): PosMember {
    void phone;
    throw new PosError("MEMBER_NOT_FOUND");
  }

  return { createOrder, confirmPayment, cancelOrder, listOrders, getOrder, findMember, orders };
}

export type DemoOrderBook = ReturnType<typeof createDemoOrderBook>;

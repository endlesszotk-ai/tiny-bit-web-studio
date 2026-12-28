import type { PublicCatalog } from "../../../line-ordering/lib/catalog/types.ts";
import type { StaffRole } from "../staff-auth/permissions.ts";

/**
 * Phase 2 POS (docs/PHASE2_PLAN.md). Money is integer satang. Every price, total, change and
 * permission is decided by the database; these types only carry what it returns.
 */

export type PosMode = "off" | "owner_only" | "on";
export type PosServiceMode = "DINE_IN" | "TAKEAWAY";
export type PosPaymentMethod = "CASH" | "PROMPTPAY" | "PLATFORM";
export type ChannelKind = "ONLINE" | "POS" | "PLATFORM";

export type PosSettings = { pos_mode: PosMode; module_platforms: boolean };

/** Shop details printed on the POS receipt (set by the OWNER in Admin; null = not printed). */
export type PosReceiptInfo = { shop_name: string | null; address: string | null; footer: string | null };

export type PosChannel = {
  id: string;
  code: string;
  name: string;
  kind: ChannelKind;
  is_active: boolean;
  /** Only sent to OWNER/MANAGER. */
  gp_percent: number | null;
};

export type PosShiftTotals = {
  cash_sales_satang: number;
  cash_refunds_satang: number;
  promptpay_sales_satang: number;
  platform_sales_satang: number;
  /** Orders that were not cancelled. Shifts closed before 2026-12-09 also counted cancelled ones. */
  order_count: number;
  /** Cancelled orders; null for shifts closed before the count existed. */
  cancelled_order_count: number | null;
  /** Cash put into / taken out of the drawer and expenses paid from it (0 for shifts closed before they existed). */
  cash_in_satang: number;
  cash_out_satang: number;
  drawer_expenses_satang: number;
};

export const EXPENSE_CATEGORIES = ["INGREDIENTS", "PACKAGING", "LABOR", "RENT_UTILITIES", "EQUIPMENT", "OTHER"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type ExpensePaidFrom = "DRAWER" | "OUTSIDE";

/** One line of a shift's drawer log: cash in/out or a drawer expense (cancelled ones stay listed). */
export type PosCashEntry = {
  entry_type: "CASH_IN" | "CASH_OUT" | "EXPENSE";
  id: string;
  amount_satang: number;
  /** The reason (cash in/out) or the expense category. */
  label: string;
  note: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
};
export type PosCashLog = { entries: PosCashEntry[]; drawer_cash_satang: number };

export type PosExpense = {
  id: string;
  expense_number: number;
  category: ExpenseCategory;
  amount_satang: number;
  paid_from: ExpensePaidFrom;
  note: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
};

export type PosShift = {
  id: string;
  shift_number: number;
  status: "OPEN" | "CLOSED";
  opened_at: string;
  opening_float_satang: number;
  closed_at: string | null;
  counted_cash_satang: number | null;
  expected_cash_satang: number | null;
  variance_satang: number | null;
  variance_note: string | null;
  /** A6: a round closed with a variance by STAFF waits for an OWNER/MANAGER review. */
  needs_review: boolean;
  /** When the variance was reviewed (a manager close reviews at once); null when not reviewed or not needed. */
  variance_reviewed_at: string | null;
  totals: PosShiftTotals;
  /** Cash the drawer should hold now (float + cash sales - refunds + cash in - cash out - drawer expenses); open shifts only. */
  expected_cash_now_satang: number | null;
};

/** A3: one PromptPay payment of a round, for the round check in Admin. */
export type PosPromptpayEntry = {
  order_id: string;
  order_number: number;
  queue_number: number | null;
  paid_at: string | null;
  amount_satang: number;
  status: string;
  reference: string | null;
};

export type PosCloseShiftResult = {
  shift_id: string;
  shift_number: number;
  expected_cash_satang: number;
  counted_cash_satang: number;
  variance_satang: number;
  /** A6: true when STAFF closed with a variance; an OWNER/MANAGER reviews it later. */
  needs_review: boolean;
  totals: PosShiftTotals;
};

export type PosCreateOrderInput = {
  channel_code: string;
  service_mode: PosServiceMode;
  lines: Array<{ product_id: string; quantity: number; options: Array<{ option_value_id: string }>; note?: string }>;
  promo_code: string | null;
  manual_discount_satang: number;
  discount_reason: string | null;
  member_customer_id: string | null;
  payment_method: PosPaymentMethod;
  pay_now: boolean;
  cash_received_satang: number | null;
  external_reference: string | null;
  /** A3: optional short PromptPay reference (≤ 40 characters), only for PROMPTPAY paid now. */
  promptpay_reference: string | null;
};

export type PosCreateOrderCall = PosCreateOrderInput & { idempotency_key: string; request_hash: string };

export type PosCreatedOrder = {
  order_id: string;
  order_number: number;
  queue_number: number;
  total_satang: number;
  change_satang: number;
  status: string;
  replayed: boolean;
};

export type PosOrderLine = {
  product_name: string;
  quantity: number;
  line_total_satang: number;
  note: string | null;
  options: Array<{ group_name: string; option_name: string; additional_price_satang: number }>;
};

export type PosOrderSummary = {
  order_id: string;
  order_number: number;
  queue_number: number | null;
  channel_code: string;
  channel_name: string;
  channel_kind: ChannelKind;
  external_reference: string | null;
  service_mode: PosServiceMode | null;
  status: string;
  created_at: string;
  total_satang: number;
  payment_method: string | null;
  payment_status: string | null;
  item_count: number;
  lines: Array<{ product_name: string; quantity: number; options: string[]; note: string | null }>;
};

export type PosOrderDetail = Omit<PosOrderSummary, "lines" | "item_count"> & {
  item_subtotal_satang: number;
  discount_satang: number;
  discount_reason: string | null;
  promo_code: string | null;
  amount_received_satang: number | null;
  change_satang: number | null;
  platform_fee_satang: number | null;
  platform_net_satang: number | null;
  gp_percent: number | null;
  has_member: boolean;
  lines: PosOrderLine[];
};

export type PosOrderFilter = "ACTIVE" | "AWAITING_PAYMENT" | "CONFIRMED" | "PREPARING" | "READY_FOR_HANDOFF" | "COMPLETED" | "CANCELLED" | "ALL";
export const POS_ORDER_FILTERS: readonly PosOrderFilter[] = [
  "ACTIVE", "AWAITING_PAYMENT", "CONFIRMED", "PREPARING", "READY_FOR_HANDOFF", "COMPLETED", "CANCELLED", "ALL",
];

/**
 * Read-only filters of GET /api/pos/orders (POS_SHELL_PLAN S4). Each is applied in the
 * database query before the page limit, so a busy day with many LINE orders cannot push
 * counter orders off the page. Leaving them all out gives the earlier list.
 */
export type PosOrderQuery = {
  filter: PosOrderFilter;
  channelCode: string | null;
  /** Leave out LINE (ONLINE) orders: open bills and receipt history. */
  counterOnly: boolean;
  /** One Asia/Bangkok day, YYYY-MM-DD (the order's created_at). */
  day: string | null;
  /** An order number or a queue number. */
  search: number | null;
  /** Next page: orders with a smaller order number (every filter but ACTIVE). */
  beforeNumber: number | null;
};

/** Orders a page holds at most. */
export const POS_ORDER_PAGE_SIZE = 100;

/**
 * An order or queue number typed in a search box, as the server compares it: spaces and a
 * leading "#" are ignored, and so are leading zeros, because queue numbers are printed padded
 * ("007" = queue 7). Returns "" for an empty box and null when it is not a number (or all zeros).
 */
export function normalizeOrderSearch(text: string): string | null {
  const clean = text.trim().replace(/^#\s*/, "");
  if (clean === "") return "";
  if (!/^\d{1,12}$/.test(clean)) return null;
  const number = clean.replace(/^0+/, "");
  return /^[1-9]\d{0,8}$/.test(number) ? number : null;
}

/** One page of orders; `next_before` is the cursor for the next (older) page, null when this is the last. */
export type PosOrderPage = { orders: PosOrderSummary[]; next_before: number | null };

/** Opening float cap (Owner decision 2026-12-09): 20,000 baht. */
export const MAX_OPENING_FLOAT_SATANG = 2_000_000;

/** A3: longest PromptPay reference staff may type (the database checks it again). */
export const PROMPTPAY_REFERENCE_MAX = 40;

export type PosMember = { customer_id: string; display_name: string; points_balance: number };

export type ChannelPrices = {
  products: Array<{ product_id: string; price_satang: number }>;
  options: Array<{ option_value_id: string; additional_price_satang: number }>;
};

export type PosErrorCode =
  | "DISABLED" | "FORBIDDEN" | "INVALID" | "NOT_FOUND" | "CONFLICT" | "SHIFT_REQUIRED" | "SHIFT_OPEN" | "SHIFT_CLOSED"
  | "UNPAID_ORDERS" | "VARIANCE_NEEDS_MANAGER" | "NOTE_REQUIRED" | "CATALOG_CHANGED" | "NOT_SOLD" | "PROMO_INVALID"
  | "DISCOUNT_FORBIDDEN" | "REASON_REQUIRED" | "DISCOUNT_TOO_LARGE" | "ZERO_TOTAL" | "CASH_INSUFFICIENT" | "PAYMENT_METHOD"
  | "REFERENCE_REQUIRED" | "MEMBER_NOT_FOUND" | "MEMBER_AMBIGUOUS" | "IDEMPOTENCY_CONFLICT" | "ORDER_STATE"
  | "DRAWER_INSUFFICIENT" | "ALREADY_VOIDED" | "CANCEL_FORBIDDEN" | "CHANNEL_UNSUPPORTED" | "CODE_TAKEN" | "CANCEL_TOO_LATE" | "PROMO_NEEDS_MEMBER" | "DUPLICATE_REFERENCE"
  | "REVIEW_NOT_NEEDED";

export class PosError extends Error {
  readonly code: PosErrorCode;
  constructor(code: PosErrorCode) {
    super(code);
    this.name = "PosError";
    this.code = code;
  }
}

export type PosDatabase = {
  getSettings(): Promise<PosSettings>;
  getReceiptInfo(): Promise<PosReceiptInfo>;
  listChannels(includeGp: boolean): Promise<PosChannel[]>;
  getCurrentShift(): Promise<PosShift | null>;
  listShifts(limit: number): Promise<PosShift[]>;
  openShift(actorId: string, openingFloatSatang: number): Promise<{ shift_id: string; shift_number: number }>;
  closeShift(actorId: string, shiftId: string, countedCashSatang: number, note: string | null): Promise<PosCloseShiftResult>;
  reviewShift(actorId: string, shiftId: string): Promise<{ shift_id: string; shift_number: number; reviewed_at: string; replayed: boolean }>;
  listShiftPromptpay(shiftId: string): Promise<PosPromptpayEntry[]>;
  recordCashMovement(actorId: string, shiftId: string, kind: "CASH_IN" | "CASH_OUT", amountSatang: number, reason: string, idempotencyKey: string | null): Promise<{ id: string }>;
  recordExpense(actorId: string, input: { shift_id: string | null; category: ExpenseCategory; amount_satang: number; paid_from: ExpensePaidFrom; note: string | null }, idempotencyKey: string | null): Promise<{ id: string }>;
  voidCashMovement(actorId: string, id: string, reason: string): Promise<void>;
  voidExpense(actorId: string, id: string, reason: string): Promise<void>;
  getCashLog(actorId: string, shiftId: string): Promise<PosCashLog>;
  listExpenses(actorId: string, fromIso: string, toIso: string): Promise<PosExpense[]>;
  loadMenu(channelCode: string): Promise<{ channel: PosChannel; catalog: PublicCatalog } | null>;
  createOrder(actorId: string, call: PosCreateOrderCall): Promise<PosCreatedOrder>;
  confirmPayment(actorId: string, orderId: string, cashReceivedSatang: number | null, promptpayReference: string | null): Promise<{ order_id: string; status: string; change_satang: number; replayed: boolean }>;
  cancelOrder(actorId: string, orderId: string, reason: string): Promise<{ order_id: string; status: string; refund_id: string | null; refunded_satang: number; replayed: boolean }>;
  listOrders(query: PosOrderQuery): Promise<PosOrderPage>;
  getOrder(orderId: string): Promise<PosOrderDetail | null>;
  findMember(actorId: string, phone: string): Promise<PosMember>;
  upsertChannel(actorId: string, input: { channel_id: string | null; code: string; name: string; gp_percent: number; is_active: boolean }): Promise<string>;
  getChannelPrices(channelId: string): Promise<ChannelPrices | null>;
  setChannelPrices(actorId: string, channelId: string, prices: { products: Array<{ product_id: string; price_satang: number | null }>; options: Array<{ option_value_id: string; additional_price_satang: number | null }> }): Promise<void>;
};

export type PosActor = { userId: string; role: StaffRole };

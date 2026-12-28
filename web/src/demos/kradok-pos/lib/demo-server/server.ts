/**
 * The Kradok POS demo's stand-in for the real server. It runs in the browser and never calls the
 * network.
 *
 * It answers the requests the ported POS screens make, with the real response shapes, by running
 * the real rules on sample data (real code: `lib/pos/handlers.ts`, `lib/pos/errors.ts`,
 * `lib/pos/repository.ts` `loadMenu`, `lib/staff-auth/handlers.ts` `getStaffSession`):
 *
 *   GET /api/admin/session → the signed-in sample staff member (role STAFF, its real permissions)
 *   GET /api/pos/session   → module state, the channels the counter sells on, the open round,
 *                            the receipt header (same channel filter as `getPosSession`)
 *   GET /api/pos/menu?channel=CODE
 *                          → same checks as `getPosMenu` (code format 422, platform module off
 *                            404, missing or LINE channel 404), then buildPublicCatalog(rows)
 *
 *   POST /api/pos/orders   → `postCreatePosOrder` (Idempotency-Key, `parseCreateOrderBody`), then
 *                            the real `pos_create_order` rules (orders.ts); 201, or 200 on a replay
 *   GET  /api/pos/orders   → `listPosOrders` (status, channel, counter, date, q, before checks)
 *   GET  /api/pos/orders/:id → `getPosOrder` (receipt and kitchen ticket)
 *   POST /api/pos/orders/:id/confirm-payment → `postConfirmPosPayment` + `pos_confirm_payment`
 *   POST /api/pos/orders/:id/cancel          → `postCancelPosOrder` + `pos_cancel_order`
 *   GET  /api/pos/members?phone= → `getPosMember` (phone check, then no member found)
 *
 *   POST /api/pos/shifts   → `postOpenPosShift` + `pos_open_shift` (shifts.ts); 201
 *   POST /api/pos/shifts/:id/close          → `postClosePosShift` + `pos_close_shift`
 *   GET  /api/pos/shifts/:id/cash-log       → `getPosCashLog` + `pos_cash_log`
 *   POST /api/pos/shifts/:id/cash-movements → `postRecordCashMovement` + `pos_record_cash_movement`; 201
 *   POST /api/pos/expenses → `postRecordExpense` + `pos_record_shop_expense`; 201
 *   POST /api/pos/cash-movements/:id/void, POST /api/pos/expenses/:id/void
 *                          → `voidMutation` (needs `view_financial_reports`, so the sample STAFF
 *                            member gets the real 403 FORBIDDEN; the real screen never offers it)
 *
 * Errors go through the real `posErrorResponse` (../pos/errors.ts). Anything else answers 404
 * NOT_FOUND, like a route that does not exist. Open bills and receipt history use the same order
 * list (status, counter, date, q, before); parked bills stay in the browser and never reach this
 * server, as in the real app. The round history, the round review, the PromptPay list and the
 * expense list (back office, OWNER/MANAGER only) are not part of the demo and answer 404.
 *
 * DEMO CHANGE: there is no sign-in. The visitor counts as one signed-in sample staff member,
 * "พนักงานตัวอย่าง", and one sales round (#1) is already open when the page loads, with no
 * starting cash (Owner 2026-12-17: "0 บาท"). Besides the counter, the shop sells on one sample
 * platform channel, "แพลตฟอร์ม A", whose price table holds every menu item and option at the
 * counter price (Owner 2026-12-17: "เท่าหน้าร้าน"); it has no GP percent set, so its fee is 0.
 * The real origin check, the member-lookup rate limit and the Owner's LINE alerts are left out
 * (nothing leaves the browser). Menu ids in the sample shop are short names, not UUIDs, so the
 * order body accepts those (`SAMPLE_ID`); order ids are real UUIDs. Round, cash entry and expense
 * ids are UUIDs too, so the real id checks run unchanged.
 */
import { buildPublicCatalog } from "../../../line-ordering/lib/catalog/build.ts";
import type { CatalogRows } from "../../../line-ordering/lib/catalog/types.ts";
import { SAMPLE_CATALOG_ROWS, SHOP_INFO } from "../../../line-ordering/data/sampleShop.ts";
import { permissionsForRole, type StaffPermission, type StaffRole } from "../staff-auth/permissions.ts";
import { jsonError, posErrorResponse } from "../pos/errors.ts";
import {
  EXPENSE_CATEGORIES,
  MAX_OPENING_FLOAT_SATANG,
  normalizeOrderSearch,
  POS_ORDER_FILTERS,
  PROMPTPAY_REFERENCE_MAX,
  type ChannelPrices,
  type PosChannel,
  type PosCreateOrderInput,
  type PosOrderFilter,
  type PosPaymentMethod,
  type PosReceiptInfo,
  type PosServiceMode,
  type PosSettings,
  type ExpenseCategory,
} from "../pos/types.ts";
import { applyChannelPrices } from "../pos/menu.ts";
import { createDemoOrderBook, type DemoOrderBook } from "./orders.ts";
import { createDemoShiftBook } from "./shifts.ts";

/** A short wait so loading states show as they do against the real server (same as the LINE demo). */
export const DEMO_LATENCY_MS = 350;

/** The sample staff member's name, shown where the real app shows the signed-in email. */
export const DEMO_STAFF_NAME = "พนักงานตัวอย่าง";

/** Real `CHANNEL_CODE` from `lib/pos/handlers.ts`. */
const CHANNEL_CODE = /^[A-Z][A-Z0-9_]{1,31}$/;

/**
 * The sales channels as the real seed has them (LINE for online orders, the counter), plus
 * DEMO CHANGE: one sample platform channel named "แพลตฟอร์ม A" (Owner 2026-12-17).
 */
export const SAMPLE_CHANNELS: PosChannel[] = [
  { id: "demo-channel-line", code: "LINE", name: "LINE", kind: "ONLINE", is_active: true, gp_percent: null },
  { id: "demo-channel-pos", code: "POS", name: "POS", kind: "POS", is_active: true, gp_percent: null },
  { id: "demo-channel-platform-a", code: "PLATFORM_A", name: "แพลตฟอร์ม A", kind: "PLATFORM", is_active: true, gp_percent: null },
];

/** DEMO CHANGE: a platform price table with every item and option at the counter price ("เท่าหน้าร้าน"). */
export function counterPriceTable(rows: CatalogRows): ChannelPrices {
  return {
    products: rows.products.map((p) => ({ product_id: p.id, price_satang: p.base_price_satang })),
    options: rows.optionValues.map((v) => ({ option_value_id: v.id, additional_price_satang: v.additional_price_satang })),
  };
}

/** Real `UUID`, `IDEMPOTENCY_KEY`, `DAY` and `CURSOR_NUMBER` from `lib/pos/handlers.ts`. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,128}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CURSOR_NUMBER = /^[1-9]\d{0,14}$/;
const MAX_SATANG = 100_000_000;
/** Real `MAX_ENTRY_SATANG` (drawer cash and expenses). */
const MAX_ENTRY_SATANG = 1_000_000_000;
/** DEMO CHANGE: the sample menu's ids (for example `p-matcha-latte`) in place of the real UUID check. */
const SAMPLE_ID = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** Real `validDay`: a real calendar date written YYYY-MM-DD. */
function validDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < 2000 || year > 2999) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

function isObject(body: unknown): body is Record<string, unknown> {
  return typeof body === "object" && body !== null && !Array.isArray(body);
}

function satang(value: unknown, max = MAX_SATANG): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
}

/** Real `validationResponse` (lib/staff-auth/http.ts), without the request id. */
function validationResponse(problems: string[]): Response {
  return json({ error: { code: "VALIDATION_FAILED", message: "The submitted data is not valid.", details: { problems } } }, 422);
}

/**
 * The real `posOrderRequestHash` fingerprint text (same fields, `v: 1`, the PromptPay reference
 * only when present). DEMO CHANGE: compared as text, not as its SHA-256 (`node:crypto` is server
 * code); two requests match exactly when their hashes would.
 */
export function posOrderFingerprint(input: PosCreateOrderInput): string {
  return JSON.stringify({
    v: 1,
    c: input.channel_code,
    s: input.service_mode,
    l: input.lines.map((l) => ({ p: l.product_id, q: l.quantity, o: l.options.map((o) => o.option_value_id).sort(), n: l.note ?? null })),
    pr: input.promo_code,
    md: input.manual_discount_satang,
    dr: input.discount_reason,
    m: input.member_customer_id,
    pm: input.payment_method,
    pn: input.pay_now,
    cr: input.cash_received_satang,
    er: input.external_reference,
    ...(input.promptpay_reference ? { ppr: input.promptpay_reference } : {}),
  });
}

/** Real `parsePromptpayReference`. */
function parsePromptpayReference(value: unknown, problems: string[]): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    problems.push("promptpay_reference must be text.");
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > PROMPTPAY_REFERENCE_MAX) {
    problems.push(`promptpay_reference must be at most ${PROMPTPAY_REFERENCE_MAX} characters.`);
    return null;
  }
  return trimmed || null;
}

/** Real `parseCreateOrderBody` (menu ids checked with `SAMPLE_ID`, see the file note). */
export function parseCreateOrderBody(body: unknown): { ok: true; value: PosCreateOrderInput } | { ok: false; problems: string[] } {
  if (!isObject(body)) return { ok: false, problems: ["The request body must be a JSON object."] };
  const problems: string[] = [];

  const channel = body.channel_code === undefined ? "POS" : body.channel_code;
  if (typeof channel !== "string" || !CHANNEL_CODE.test(channel)) problems.push("channel_code is not valid.");

  const serviceMode = body.service_mode;
  if (serviceMode !== "DINE_IN" && serviceMode !== "TAKEAWAY") problems.push("service_mode must be DINE_IN or TAKEAWAY.");

  const lines: PosCreateOrderInput["lines"] = [];
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 50) {
    problems.push("lines must be a list of 1 to 50 items.");
  } else {
    for (const raw of body.lines) {
      if (!isObject(raw) || typeof raw.product_id !== "string" || !SAMPLE_ID.test(raw.product_id.toLowerCase())) {
        problems.push("Every line needs a product_id.");
        continue;
      }
      const qty = raw.quantity;
      if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 20) problems.push("quantity must be 1 to 20.");
      const options: Array<{ option_value_id: string }> = [];
      if (raw.options !== undefined && !Array.isArray(raw.options)) problems.push("options must be a list.");
      for (const o of Array.isArray(raw.options) ? raw.options : []) {
        if (!isObject(o) || typeof o.option_value_id !== "string" || !SAMPLE_ID.test(o.option_value_id.toLowerCase())) problems.push("Every option needs an option_value_id.");
        else options.push({ option_value_id: o.option_value_id.toLowerCase() });
      }
      let note: string | undefined;
      if (raw.note !== undefined && raw.note !== null) {
        if (typeof raw.note !== "string" || raw.note.length > 140) problems.push("note must be at most 140 characters.");
        else note = raw.note.trim() || undefined;
      }
      if (typeof qty === "number") lines.push({ product_id: raw.product_id.toLowerCase(), quantity: qty, options, ...(note ? { note } : {}) });
    }
  }

  let promo: string | null = null;
  if (body.promo_code !== undefined && body.promo_code !== null) {
    if (typeof body.promo_code !== "string" || body.promo_code.length > 40) problems.push("promo_code is not valid.");
    else promo = body.promo_code.trim() || null;
  }
  let manual = 0;
  if (body.manual_discount_satang !== undefined && body.manual_discount_satang !== null) {
    const v = satang(body.manual_discount_satang);
    if (v === null) problems.push("manual_discount_satang must be a non-negative integer.");
    else manual = v;
  }
  let reason: string | null = null;
  if (body.discount_reason !== undefined && body.discount_reason !== null) {
    if (typeof body.discount_reason !== "string" || body.discount_reason.length > 200) problems.push("discount_reason must be at most 200 characters.");
    else reason = body.discount_reason.trim() || null;
  }
  let member: string | null = null;
  if (body.member_customer_id !== undefined && body.member_customer_id !== null) {
    if (typeof body.member_customer_id !== "string" || !UUID.test(body.member_customer_id)) problems.push("member_customer_id is not valid.");
    else member = body.member_customer_id.toLowerCase();
  }
  const method = body.payment_method;
  if (method !== "CASH" && method !== "PROMPTPAY" && method !== "PLATFORM") problems.push("payment_method must be CASH, PROMPTPAY or PLATFORM.");
  if (typeof body.pay_now !== "boolean") problems.push("pay_now must be true or false.");
  let cash: number | null = null;
  if (body.cash_received_satang !== undefined && body.cash_received_satang !== null) {
    cash = satang(body.cash_received_satang);
    if (cash === null || cash === 0) problems.push("cash_received_satang must be a positive integer.");
  }
  let reference: string | null = null;
  if (body.external_reference !== undefined && body.external_reference !== null) {
    if (typeof body.external_reference !== "string" || body.external_reference.length > 60) problems.push("external_reference must be at most 60 characters.");
    else reference = body.external_reference.trim() || null;
  }
  const promptpayReference = parsePromptpayReference(body.promptpay_reference, problems);
  if (promptpayReference !== null && (method !== "PROMPTPAY" || body.pay_now !== true)) {
    problems.push("promptpay_reference is only for a PromptPay sale paid now.");
  }
  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    value: {
      channel_code: channel as string,
      service_mode: serviceMode as PosServiceMode,
      lines,
      promo_code: promo,
      manual_discount_satang: manual,
      discount_reason: reason,
      member_customer_id: member,
      payment_method: method as PosPaymentMethod,
      pay_now: body.pay_now as boolean,
      cash_received_satang: cash,
      external_reference: reference,
      promptpay_reference: promptpayReference,
    },
  };
}

/** Shop details printed on the receipt: the sample shop's name only. */
export const SAMPLE_RECEIPT: PosReceiptInfo = { shop_name: SHOP_INFO.name, address: null, footer: null };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

const NOT_FOUND = () => jsonError(404, "NOT_FOUND", "Not found.");

export type DemoPosServerOptions = {
  rows?: CatalogRows;
  channels?: PosChannel[];
  settings?: PosSettings;
  /** The signed-in sample staff member's role (STAFF on the demo page). */
  role?: StaffRole;
  now?: () => Date;
  /** New order, refund, round, cash entry and expense ids (UUIDs). */
  newId?: () => string;
};

export function createDemoPosServer(options: DemoPosServerOptions = {}) {
  const rows = options.rows ?? SAMPLE_CATALOG_ROWS;
  const channels = options.channels ?? SAMPLE_CHANNELS;
  const settings: PosSettings = options.settings ?? { pos_mode: "on", module_platforms: true };
  const now = options.now ?? (() => new Date());
  const role: StaffRole = options.role ?? "STAFF";
  const newId = options.newId ?? (() => crypto.randomUUID());
  // The order book and the round book read each other: orders are sold in the open round, and the
  // round's totals count its orders.
  let book: DemoOrderBook | null = null;
  const shifts = createDemoShiftBook({ role, orders: () => book?.orders ?? [], now, newId });
  // DEMO CHANGE: sales round #1 is open when the page loads, with no starting cash (Owner
  // 2026-12-17: "0 บาท"), so the visitor can sell straight away. The real shop opens each round on
  // the round screen ("รอบปัจจุบัน"), which the demo also has for the next rounds.
  shifts.openShift(0);
  // DEMO CHANGE: every platform channel sells the whole menu at the counter price (see above).
  const channelPrices: Record<string, ChannelPrices> = Object.fromEntries(channels.filter((c) => c.kind === "PLATFORM").map((c) => [c.id, counterPriceTable(rows)]));
  book = createDemoOrderBook({
    rows,
    channels,
    channelPrices,
    modulePlatforms: () => settings.module_platforms,
    role,
    openShiftId: () => shifts.openShiftId(),
    now,
    newId,
  });
  const orders: DemoOrderBook = book;

  /** Real `guard`: the POS module off (or owner-only for a non-OWNER) answers 404. */
  const posDisabled = () => settings.pos_mode === "off" || (settings.pos_mode === "owner_only" && role !== "OWNER");

  function staffSession(): Response {
    return json({ authenticated: true, user_id: "demo-staff", role, email: null, permissions: [...permissionsForRole(role)] });
  }

  function posSession(): Response {
    if (posDisabled()) return NOT_FOUND();
    return json({
      role,
      pos_mode: settings.pos_mode,
      module_platforms: settings.module_platforms,
      // Real `listChannels(privileged)`: only OWNER/MANAGER get the GP percent.
      channels: channels
        .map((c) => (role === "OWNER" || role === "MANAGER" ? c : { ...c, gp_percent: null }))
        .filter((c) => c.kind !== "ONLINE" && c.is_active && (c.kind !== "PLATFORM" || settings.module_platforms)),
      current_shift: shifts.currentShift(),
      receipt: SAMPLE_RECEIPT,
      server_time: now().toISOString(),
    });
  }

  function posMenu(url: URL): Response {
    if (posDisabled()) return NOT_FOUND();
    const code = url.searchParams.get("channel") ?? "POS";
    if (!CHANNEL_CODE.test(code)) return jsonError(422, "VALIDATION_FAILED", "channel is not valid.");
    if (code !== "POS" && !settings.module_platforms) return NOT_FOUND();
    // Real `loadMenu`: an active channel with this code that is not the online (LINE) channel.
    const channel = channels.find((c) => c.code === code && c.is_active);
    if (!channel || channel.kind === "ONLINE") return NOT_FOUND();
    // Real `loadMenu`: a platform channel shows only what its price table sells, at those prices.
    const menuRows = channel.kind === "PLATFORM" ? applyChannelPrices(rows, channelPrices[channel.id] ?? { products: [], options: [] }) : rows;
    return json({ channel: { code: channel.code, name: channel.name, kind: channel.kind }, catalog: buildPublicCatalog(menuRows) });
  }

  /** Real `fail`: a domain error, or 500 with the route's own message. */
  function fail(error: unknown, fallback: string): Response {
    return posErrorResponse(error) ?? jsonError(500, "INTERNAL", fallback);
  }

  /** Real `requireStaffPermission` failing, answered by the real `mapStaffAuthError` (403 FORBIDDEN). */
  const forbidden = (permission: StaffPermission): Response | null =>
    permissionsForRole(role).includes(permission) ? null : jsonError(403, "FORBIDDEN", "You do not have permission for this action.");

  /** Real `runPosMutation` (the origin check is left out: nothing leaves the browser). */
  function mutation<T>(
    init: RequestInit,
    parse: (body: unknown) => { ok: true; value: T } | { ok: false; problems: string[] },
    persist: (value: T) => { body: unknown; status?: number },
    permission: StaffPermission = "use_pos",
  ): Response {
    // Real `guard`: the permission first, then the module switch.
    const denied = forbidden(permission);
    if (denied) return denied;
    if (posDisabled()) return NOT_FOUND();
    let body: unknown = null;
    try {
      body = typeof init.body === "string" ? JSON.parse(init.body) : null;
    } catch {
      return jsonError(400, "INVALID_JSON", "The request body must be JSON.");
    }
    const parsed = parse(body);
    if (!parsed.ok) return validationResponse(parsed.problems);
    try {
      const result = persist(parsed.value);
      return json(result.body, result.status ?? 200);
    } catch (error) {
      return fail(error, "The change could not be saved. Please try again.");
    }
  }

  function headerOf(init: RequestInit, name: string): string {
    const headers = new Headers(init.headers ?? {});
    return headers.get(name) ?? "";
  }

  /** POST /api/pos/orders (real `postCreatePosOrder`). */
  function createOrder(init: RequestInit): Response {
    const key = headerOf(init, "idempotency-key");
    return mutation(
      init,
      (body) => {
        if (!IDEMPOTENCY_KEY.test(key)) return { ok: false, problems: ["An Idempotency-Key header (16–128 letters, digits, - or _) is required."] };
        return parseCreateOrderBody(body);
      },
      (input) => {
        const order = orders.createOrder({ ...input, idempotency_key: key, request_hash: posOrderFingerprint(input) });
        return { body: { order }, status: order.replayed ? 200 : 201 };
      },
    );
  }

  /** POST /api/pos/orders/:id/confirm-payment (real `postConfirmPosPayment`). */
  function confirmPayment(orderId: string, init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!UUID.test(orderId)) problems.push("The id in the URL must be a UUID.");
        let cash: number | null = null;
        if (isObject(body) && body.cash_received_satang !== undefined && body.cash_received_satang !== null) {
          cash = satang(body.cash_received_satang);
          if (cash === null || cash === 0) problems.push("cash_received_satang must be a positive integer.");
        }
        const reference = isObject(body) ? parsePromptpayReference(body.promptpay_reference, problems) : null;
        return problems.length ? { ok: false, problems } : { ok: true, value: { cash, reference } };
      },
      (v) => ({ body: orders.confirmPayment(orderId.toLowerCase(), v.cash, v.reference) }),
    );
  }

  /** POST /api/pos/orders/:id/cancel (real `postCancelPosOrder`). */
  function cancelOrder(orderId: string, init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!UUID.test(orderId)) problems.push("The id in the URL must be a UUID.");
        const reason = isObject(body) && typeof body.reason === "string" ? body.reason.trim() : "";
        if (!reason || reason.length > 300) problems.push("reason is required (at most 300 characters).");
        return problems.length ? { ok: false, problems } : { ok: true, value: reason };
      },
      (reason) => ({ body: orders.cancelOrder(orderId.toLowerCase(), reason) }),
    );
  }

  /** GET /api/pos/orders (real `listPosOrders`). */
  function listOrders(url: URL): Response {
    if (posDisabled()) return NOT_FOUND();
    const params = url.searchParams;
    const status = params.get("status") ?? "ACTIVE";
    if (!POS_ORDER_FILTERS.includes(status as PosOrderFilter)) return jsonError(422, "VALIDATION_FAILED", "status is not a valid order filter.");
    const channel = params.get("channel");
    if (channel !== null && !CHANNEL_CODE.test(channel)) return jsonError(422, "VALIDATION_FAILED", "channel is not valid.");
    const counter = params.get("counter");
    if (counter !== null && counter !== "1") return jsonError(422, "VALIDATION_FAILED", "counter must be 1.");
    const day = params.get("date");
    if (day !== null && !validDay(day)) return jsonError(422, "VALIDATION_FAILED", "date must be a calendar date YYYY-MM-DD.");
    const rawSearch = normalizeOrderSearch(params.get("q") ?? "");
    if (rawSearch === null) return jsonError(422, "VALIDATION_FAILED", "q must be an order number or a queue number.");
    const before = params.get("before");
    if (before !== null && (!CURSOR_NUMBER.test(before) || status === "ACTIVE")) {
      return jsonError(422, "VALIDATION_FAILED", "before must be the next_before of a previous page (not for ACTIVE).");
    }
    return json(
      orders.listOrders({
        filter: status as PosOrderFilter,
        channelCode: channel,
        counterOnly: counter === "1",
        day,
        search: rawSearch === "" ? null : Number(rawSearch),
        beforeNumber: before === null ? null : Number(before),
      }),
    );
  }

  /** GET /api/pos/orders/:id (real `getPosOrder`). */
  function getOrder(orderId: string): Response {
    if (posDisabled()) return NOT_FOUND();
    const order = UUID.test(orderId) ? orders.getOrder(orderId.toLowerCase()) : null;
    if (!order) return jsonError(404, "NOT_FOUND", "The order was not found.");
    return json({ order });
  }

  /** GET /api/pos/members?phone= (real `getPosMember`; the rate limit is left out). */
  function findMember(url: URL): Response {
    if (posDisabled()) return NOT_FOUND();
    const phone = url.searchParams.get("phone") ?? "";
    if (!/^\+?[0-9 -]{9,20}$/.test(phone)) return jsonError(422, "VALIDATION_FAILED", "phone is not valid.");
    try {
      return json({ member: orders.findMember(phone) });
    } catch (error) {
      return fail(error, "The member lookup is temporarily unavailable.");
    }
  }

  // ---- Sales round, drawer cash and shop expenses -------------------------------------------

  /** Real `optionalIdempotencyKey`: a repeated key returns the first entry. */
  function optionalKey(init: RequestInit, problems: string[]): string | null {
    const key = headerOf(init, "idempotency-key");
    if (key === "") return null;
    if (!IDEMPOTENCY_KEY.test(key)) {
      problems.push("Idempotency-Key must be 16–128 letters, digits, - or _.");
      return null;
    }
    return key;
  }

  /** Real `reasonText`. */
  function reasonText(value: unknown, label: string, problems: string[], required: boolean): string | null {
    if (value === undefined || value === null || value === "") {
      if (required) problems.push(`${label} is required.`);
      return null;
    }
    if (typeof value !== "string" || value.length > 200) {
      problems.push(`${label} must be text of at most 200 characters.`);
      return null;
    }
    const trimmed = value.trim();
    if (!trimmed && required) problems.push(`${label} is required.`);
    return trimmed || null;
  }

  /** POST /api/pos/shifts (real `postOpenPosShift`). */
  function openShift(init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const float = isObject(body) ? satang(body.opening_float_satang, MAX_OPENING_FLOAT_SATANG) : null;
        return float === null ? { ok: false, problems: ["opening_float_satang must be an integer from 0 to 2,000,000 (20,000 baht)."] } : { ok: true, value: float };
      },
      (float) => ({ body: shifts.openShift(float), status: 201 }),
    );
  }

  /** POST /api/pos/shifts/:id/close (real `postClosePosShift`; the Owner's variance alert is left out). */
  function closeShift(shiftId: string, init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!UUID.test(shiftId)) problems.push("The id in the URL must be a UUID.");
        if (!isObject(body)) return { ok: false, problems: [...problems, "The request body must be a JSON object."] };
        const counted = satang(body.counted_cash_satang, 1_000_000_000);
        if (counted === null) problems.push("counted_cash_satang must be a non-negative integer.");
        let note: string | null = null;
        if (body.note !== undefined && body.note !== null) {
          if (typeof body.note !== "string" || body.note.length > 300) problems.push("note must be at most 300 characters.");
          else note = body.note.trim() || null;
        }
        return problems.length ? { ok: false, problems } : { ok: true, value: { counted: counted as number, note } };
      },
      (v) => ({ body: shifts.closeShift(shiftId.toLowerCase(), v.counted, v.note) }),
    );
  }

  /** GET /api/pos/shifts/:id/cash-log (real `getPosCashLog`). */
  function cashLog(shiftId: string): Response {
    const denied = forbidden("use_pos");
    if (denied) return denied;
    if (posDisabled()) return NOT_FOUND();
    if (!UUID.test(shiftId)) return validationResponse(["The id in the URL must be a UUID."]);
    try {
      return json(shifts.cashLog(shiftId.toLowerCase()));
    } catch (error) {
      return fail(error, "The drawer log is temporarily unavailable.");
    }
  }

  /** POST /api/pos/shifts/:id/cash-movements (real `postRecordCashMovement`; the Owner's payout alert is left out). */
  function recordCashMovement(shiftId: string, init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!UUID.test(shiftId)) problems.push("The id in the URL must be a UUID.");
        if (!isObject(body)) return { ok: false, problems: [...problems, "The request body must be a JSON object."] };
        if (body.kind !== "CASH_IN" && body.kind !== "CASH_OUT") problems.push("kind must be CASH_IN or CASH_OUT.");
        const amount = satang(body.amount_satang, MAX_ENTRY_SATANG);
        if (amount === null || amount === 0) problems.push("amount_satang must be a positive integer.");
        const reason = reasonText(body.reason, "reason", problems, true);
        const key = optionalKey(init, problems);
        return problems.length ? { ok: false, problems } : { ok: true, value: { kind: body.kind as "CASH_IN" | "CASH_OUT", amount: amount as number, reason: reason as string, key } };
      },
      (v) => ({ body: shifts.recordCashMovement(shiftId.toLowerCase(), v.kind, v.amount, v.reason, v.key), status: 201 }),
    );
  }

  /** POST /api/pos/expenses (real `postRecordExpense`; the Owner's payout alert is left out). */
  function recordExpense(init: RequestInit): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!isObject(body)) return { ok: false, problems: ["The request body must be a JSON object."] };
        if (typeof body.category !== "string" || !(EXPENSE_CATEGORIES as readonly string[]).includes(body.category)) problems.push("category is not one of the allowed categories.");
        const amount = satang(body.amount_satang, MAX_ENTRY_SATANG);
        if (amount === null || amount === 0) problems.push("amount_satang must be a positive integer.");
        if (body.paid_from !== "DRAWER" && body.paid_from !== "OUTSIDE") problems.push("paid_from must be DRAWER or OUTSIDE.");
        let shiftId: string | null = null;
        if (body.paid_from === "DRAWER") {
          if (typeof body.shift_id !== "string" || !UUID.test(body.shift_id)) problems.push("shift_id is required for an expense paid from the drawer.");
          else shiftId = body.shift_id.toLowerCase();
        } else if (body.shift_id !== undefined && body.shift_id !== null) {
          problems.push("shift_id must not be sent for an expense paid outside the drawer.");
        }
        const note = reasonText(body.note, "note", problems, false);
        const key = optionalKey(init, problems);
        return problems.length
          ? { ok: false, problems }
          : { ok: true, value: { shift_id: shiftId, category: body.category as ExpenseCategory, amount_satang: amount as number, paid_from: body.paid_from as "DRAWER" | "OUTSIDE", note, key } };
      },
      ({ key, ...input }) => ({ body: shifts.recordExpense(input, key), status: 201 }),
    );
  }

  /** POST /api/pos/cash-movements/:id/void and /api/pos/expenses/:id/void (real `voidMutation`). */
  function voidEntry(id: string, init: RequestInit, kind: "movement" | "expense"): Response {
    return mutation(
      init,
      (body) => {
        const problems: string[] = [];
        if (!UUID.test(id)) problems.push("The id in the URL must be a UUID.");
        if (!isObject(body)) return { ok: false, problems: [...problems, "The request body must be a JSON object."] };
        const reason = reasonText(body.reason, "reason", problems, true);
        return problems.length ? { ok: false, problems } : { ok: true, value: reason as string };
      },
      (reason) => {
        if (kind === "movement") shifts.voidCashMovement(id.toLowerCase(), reason);
        else shifts.voidExpense(id.toLowerCase(), reason);
        return { body: { ok: true } };
      },
      "view_financial_reports", // OWNER/MANAGER; the round book checks the role again
    );
  }

  /** Answers one request the way the real route would. */
  function handle(path: string, init: RequestInit = {}): Response {
    const url = new URL(path, "https://demo.invalid");
    const method = (init.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === "/api/admin/session") return staffSession();
    if (method === "GET" && url.pathname === "/api/pos/session") return posSession();
    if (method === "GET" && url.pathname === "/api/pos/menu") return posMenu(url);
    if (url.pathname === "/api/pos/orders") {
      if (method === "GET") return listOrders(url);
      if (method === "POST") return createOrder(init);
    }
    if (method === "GET" && url.pathname === "/api/pos/members") return findMember(url);
    if (method === "POST" && url.pathname === "/api/pos/shifts") return openShift(init);
    if (method === "POST" && url.pathname === "/api/pos/expenses") return recordExpense(init);
    const shift = /^\/api\/pos\/shifts\/([^/]+)\/(close|cash-log|cash-movements)$/.exec(url.pathname);
    if (shift) {
      const id = decodeURIComponent(shift[1]);
      if (method === "POST" && shift[2] === "close") return closeShift(id, init);
      if (method === "GET" && shift[2] === "cash-log") return cashLog(id);
      if (method === "POST" && shift[2] === "cash-movements") return recordCashMovement(id, init);
    }
    const voided = /^\/api\/pos\/(cash-movements|expenses)\/([^/]+)\/void$/.exec(url.pathname);
    if (voided && method === "POST") return voidEntry(decodeURIComponent(voided[2]), init, voided[1] === "cash-movements" ? "movement" : "expense");
    const order = /^\/api\/pos\/orders\/([^/]+)(\/confirm-payment|\/cancel)?$/.exec(url.pathname);
    if (order) {
      const id = decodeURIComponent(order[1]);
      if (method === "GET" && !order[2]) return getOrder(id);
      if (method === "POST" && order[2] === "/confirm-payment") return confirmPayment(id, init);
      if (method === "POST" && order[2] === "/cancel") return cancelOrder(id, init);
    }
    return NOT_FOUND();
  }

  return { handle, shifts, book: orders };
}

export type DemoPosServer = ReturnType<typeof createDemoPosServer>;

let browserServer: DemoPosServer | null = null;

/** Waits like a network call would; resolves early if the request is aborted. */
function demoDelay(signal?: AbortSignal | null, ms: number = DEMO_LATENCY_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

/**
 * Stand-in for `fetch` used by the ported POS clients: same arguments, a real `Response` back,
 * answered by one demo server per page load.
 */
export async function demoFetch(path: string, init: RequestInit = {}): Promise<Response> {
  await demoDelay(init.signal);
  browserServer ??= createDemoPosServer();
  return browserServer.handle(path, init);
}

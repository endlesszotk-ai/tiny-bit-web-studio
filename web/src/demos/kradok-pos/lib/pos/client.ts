import type { ApiFailure, ApiResult } from "../admin-catalog/client.ts";
import type { PublicCatalog } from "../../../line-ordering/lib/catalog/types.ts";

import type {
  ChannelPrices,
  PosChannel,
  ExpenseCategory,
  ExpensePaidFrom,
  PosCashLog,
  PosCloseShiftResult,
  PosExpense,
  PosCreatedOrder,
  PosCreateOrderInput,
  PosMember,
  PosMode,
  PosOrderDetail,
  PosReceiptInfo,
  PosOrderFilter,
  PosOrderPage,
  PosPromptpayEntry,
  PosShift,
} from "./types.ts";
import { normalizeOrderSearch } from "./types.ts";
// DEMO CHANGE: POS requests are answered by the in-browser demo server (see SOURCE.md).
import { demoFetch } from "../demo-server/server.ts";

/**
 * Browser client for the POS APIs. The server decides identity, permissions, prices and totals;
 * this module only shapes requests. Same-origin fetch sends the Origin header the server checks.
 */

export type PosSessionDto = {
  role: "OWNER" | "MANAGER" | "STAFF";
  pos_mode: PosMode;
  module_platforms: boolean;
  channels: PosChannel[];
  current_shift: PosShift | null;
  receipt: PosReceiptInfo;
  server_time: string;
};

/**
 * How long a background list read (the order queue) may take before it counts as no answer. A
 * request on a dead connection (tablet woke from sleep) can otherwise hang for minutes, and the
 * queue would stop refreshing without any sign (S4 review 2).
 */
export const ORDER_LIST_TIMEOUT_MS = 20_000;

async function posRequest<T>(path: string, init: RequestInit & { idempotencyKey?: string; timeoutMs?: number } = {}): Promise<ApiResult<T>> {
  const { idempotencyKey, timeoutMs, ...rest } = init;
  // With a time limit, the request (and reading its body) is aborted after it: a network failure.
  const controller = timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await posResponse<T>(path, rest, idempotencyKey, controller?.signal);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function posResponse<T>(path: string, rest: RequestInit, idempotencyKey: string | undefined, signal: AbortSignal | undefined): Promise<ApiResult<T>> {
  let response: Response;
  try {
    // DEMO CHANGE: demoFetch in place of fetch; nothing leaves the browser.
    response = await demoFetch(path, {
      ...rest,
      ...(signal ? { signal } : {}),
      cache: "no-store",
      headers: {
        accept: "application/json",
        ...(rest.body ? { "content-type": "application/json" } : {}),
        ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
      },
    });
  } catch {
    return { ok: false, status: 0, code: "NETWORK", problems: [] };
  }
  const body = (await response.json().catch(() => null)) as unknown;
  if (signal?.aborted) return { ok: false, status: 0, code: "NETWORK", problems: [] };
  if (!response.ok) {
    const error = (body as { error?: { code?: string; details?: { problems?: string[] } } } | null)?.error;
    const failure: ApiFailure = {
      ok: false,
      status: response.status,
      code: error?.code ?? "UNKNOWN",
      problems: Array.isArray(error?.details?.problems) ? error.details.problems : [],
    };
    return failure;
  }
  return { ok: true, value: body as T };
}

const json = (value: unknown) => JSON.stringify(value);

export const fetchPosSession = () => posRequest<PosSessionDto>("/api/pos/session");

export const fetchPosMenu = (channelCode: string) =>
  posRequest<{ channel: { code: string; name: string; kind: string }; catalog: PublicCatalog }>(`/api/pos/menu?channel=${encodeURIComponent(channelCode)}`);

/** Read-only list filters (S4); each is optional and applied on the server before the page limit. */
export type PosOrderListOptions = { counterOnly?: boolean; day?: string | null; search?: string | null; before?: number | null };

/** The query string for GET /api/pos/orders. */
export function posOrdersPath(status: PosOrderFilter, channelCode: string | null, options: PosOrderListOptions = {}): string {
  const params = new URLSearchParams({ status });
  if (channelCode) params.set("channel", channelCode);
  if (options.counterOnly) params.set("counter", "1");
  if (options.day) params.set("date", options.day);
  const search = normalizeOrderSearch(options.search ?? "") ?? "";
  if (search) params.set("q", search);
  if (options.before !== undefined && options.before !== null) params.set("before", String(options.before));
  return `/api/pos/orders?${params.toString()}`;
}

export const fetchPosOrders = (status: PosOrderFilter, channelCode: string | null, options: PosOrderListOptions = {}, timeoutMs = ORDER_LIST_TIMEOUT_MS) =>
  posRequest<PosOrderPage>(posOrdersPath(status, channelCode, options), { timeoutMs });

export const fetchPosOrder = (id: string) => posRequest<{ order: PosOrderDetail }>(`/api/pos/orders/${encodeURIComponent(id)}`);

export const createPosOrder = (input: PosCreateOrderInput, idempotencyKey: string) =>
  posRequest<{ order: PosCreatedOrder }>("/api/pos/orders", { method: "POST", body: json(input), idempotencyKey });

export const confirmPosPayment = (id: string, cashReceivedSatang: number | null, promptpayReference: string | null = null) =>
  posRequest<{ order_id: string; status: string; change_satang: number }>(`/api/pos/orders/${encodeURIComponent(id)}/confirm-payment`, {
    method: "POST",
    body: json({
      ...(cashReceivedSatang === null ? {} : { cash_received_satang: cashReceivedSatang }),
      ...(promptpayReference ? { promptpay_reference: promptpayReference } : {}),
    }),
  });

export const cancelPosOrder = (id: string, reason: string) =>
  posRequest<{ order_id: string; status: string; refunded_satang: number }>(`/api/pos/orders/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: json({ reason }),
  });

export const findPosMember = (phone: string) => posRequest<{ member: PosMember }>(`/api/pos/members?phone=${encodeURIComponent(phone)}`);

export const openPosShift = (openingFloatSatang: number) =>
  posRequest<{ shift_id: string; shift_number: number }>("/api/pos/shifts", { method: "POST", body: json({ opening_float_satang: openingFloatSatang }) });

export const closePosShift = (shiftId: string, countedCashSatang: number, note: string | null) =>
  posRequest<PosCloseShiftResult>(`/api/pos/shifts/${encodeURIComponent(shiftId)}/close`, {
    method: "POST",
    body: json({ counted_cash_satang: countedCashSatang, ...(note ? { note } : {}) }),
  });

export const fetchPosShifts = () => posRequest<{ shifts: PosShift[] }>("/api/pos/shifts");

export const reviewPosShift = (shiftId: string) =>
  posRequest<{ shift_id: string; shift_number: number; reviewed_at: string; replayed: boolean }>(
    `/api/pos/shifts/${encodeURIComponent(shiftId)}/review`,
    { method: "POST" },
  );

export const fetchPosShiftPromptpay = (shiftId: string) =>
  posRequest<{ payments: PosPromptpayEntry[] }>(`/api/pos/shifts/${encodeURIComponent(shiftId)}/promptpay`);

export const fetchPosChannels = () => posRequest<{ channels: PosChannel[]; module_platforms: boolean }>("/api/admin/pos/channels");

export const savePosChannel = (input: { channel_id: string | null; code: string; name: string; gp_percent: number; is_active: boolean }) =>
  posRequest<{ channel_id: string }>("/api/admin/pos/channels", { method: "POST", body: json(input) });

export const fetchPosChannelPrices = (channelId: string) =>
  posRequest<{ prices: ChannelPrices }>(`/api/admin/pos/channels/${encodeURIComponent(channelId)}/prices`);

export const savePosChannelPrices = (
  channelId: string,
  prices: {
    products: Array<{ product_id: string; price_satang: number | null }>;
    options: Array<{ option_value_id: string; additional_price_satang: number | null }>;
  },
) => posRequest<{ ok: true }>(`/api/admin/pos/channels/${encodeURIComponent(channelId)}/prices`, { method: "PUT", body: json(prices) });

export const fetchPosCashLog = (shiftId: string) => posRequest<PosCashLog>(`/api/pos/shifts/${encodeURIComponent(shiftId)}/cash-log`);

export const recordPosCashMovement = (shiftId: string, kind: "CASH_IN" | "CASH_OUT", amountSatang: number, reason: string, idempotencyKey: string) =>
  posRequest<{ id: string }>(`/api/pos/shifts/${encodeURIComponent(shiftId)}/cash-movements`, {
    method: "POST",
    idempotencyKey,
    body: json({ kind, amount_satang: amountSatang, reason }),
  });

export const recordPosExpense = (
  input: { category: ExpenseCategory; amount_satang: number; paid_from: ExpensePaidFrom; shift_id?: string; note?: string },
  idempotencyKey: string,
) => posRequest<{ id: string }>("/api/pos/expenses", { method: "POST", idempotencyKey, body: json(input) });

export const voidPosCashMovement = (id: string, reason: string) =>
  posRequest<{ ok: true }>(`/api/pos/cash-movements/${encodeURIComponent(id)}/void`, { method: "POST", body: json({ reason }) });

export const voidPosExpense = (id: string, reason: string) =>
  posRequest<{ ok: true }>(`/api/pos/expenses/${encodeURIComponent(id)}/void`, { method: "POST", body: json({ reason }) });

export const fetchPosExpenses = () => posRequest<{ expenses: PosExpense[] }>("/api/pos/expenses");

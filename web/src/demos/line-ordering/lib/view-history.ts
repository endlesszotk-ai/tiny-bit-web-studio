import type { AppView } from "../types/ordering.ts";

/**
 * Browser back button / LINE back / Android swipe-back inside the single-page
 * storefront (UX review 2026-12-07). Each page the customer reaches is a
 * history entry (state `{ view }`), so "back" returns to the previous page
 * instead of leaving the app. The product sheet is not a page of its own.
 */

const PAGE_VIEWS: readonly AppView[] = ["store", "cart", "checkout", "quote", "fee_request", "payment", "orders", "member"];

export function isPageView(value: unknown): value is AppView {
  return typeof value === "string" && (PAGE_VIEWS as readonly string[]).includes(value);
}

/**
 * Where a history entry can really go. A quote, fee request or payment page needs
 * server data that is only in memory, so after a reload (or when stepping back
 * to it later) it falls back to the nearest page that can be shown.
 */
export function restorableView(
  target: AppView,
  have: { quote: boolean; feeRequest: boolean; order: boolean; cart: boolean },
): AppView {
  if (target === "quote") return have.quote ? "quote" : have.cart ? "checkout" : "store";
  if (target === "fee_request") return have.feeRequest ? "fee_request" : have.cart ? "checkout" : "store";
  if (target === "payment") return have.order ? "payment" : "orders";
  if ((target === "cart" || target === "checkout") && !have.cart) return "store";
  return target;
}

/** What a page history entry holds: the page itself and the page the customer came from. */
export type HistoryState = { view?: unknown; prev?: unknown; sheet?: boolean } | null;

/**
 * True when the entry just before the current one is `target`, so the in-app Back
 * arrow can step back with the browser (history.back) instead of adding a new
 * entry, which would make Back and the device back button loop between two pages.
 */
export function canPopTo(state: HistoryState, target: AppView): boolean {
  return !state?.sheet && isPageView(state?.view) && state?.prev === target;
}

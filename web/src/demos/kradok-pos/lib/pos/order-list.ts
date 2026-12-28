import type { ApiResult } from "../admin-catalog/client.ts";

import type { PosOrderPage } from "./types.ts";

/**
 * Most pages a counter list keeps loaded ("ดูเพิ่ม" up to 10 × 100 orders). Past that the screen
 * says so and staff narrow the list with a day or a search, so the 15-second refresh stays light.
 */
export const MAX_ORDER_PAGES = 10;

/**
 * Load the first `pages` pages of a counter order list, following each page's `next_before`
 * cursor. Refreshing reloads every page shown, so an action on an older order (cancel, confirm)
 * shows its new status. Orders seen twice (a new order moved the page boundary) are kept once.
 * A failure of any page fails the whole load, so the screen never shows a list with a hole.
 */
export async function loadOrderPages(fetchPage: (before: number | null) => Promise<ApiResult<PosOrderPage>>, pages: number): Promise<ApiResult<PosOrderPage>> {
  const wanted = Math.min(Math.max(Math.trunc(pages), 1), MAX_ORDER_PAGES);
  const seen = new Set<string>();
  const orders: PosOrderPage["orders"] = [];
  let before: number | null = null;
  for (let page = 0; page < wanted; page += 1) {
    const result = await fetchPage(before);
    if (!result.ok) return result;
    for (const order of result.value.orders) {
      if (seen.has(order.order_id)) continue;
      seen.add(order.order_id);
      orders.push(order);
    }
    before = result.value.next_before;
    if (before === null) break;
  }
  return { ok: true, value: { orders, next_before: before } };
}

/**
 * The shop is open 24 hours, so a receipt list left open over midnight must move on: when the
 * Bangkok day changes, "today" becomes the new day, and a list that was showing today follows it.
 * A list on another day (or every day) stays where staff put it.
 */
export function rollShopDay(state: { today: string; day: string }, nowDay: string): { today: string; day: string } {
  if (nowDay === state.today) return state;
  return { today: nowDay, day: state.day === state.today ? nowDay : state.day };
}

/**
 * A running load blocks a background refresh (15-second tick, back to the app) only while it is
 * younger than this. Each request already gives up after 20 s; this also covers a multi-page load
 * that keeps going, so the queue never stays frozen behind one slow load.
 */
export const REFRESH_STALE_MS = 25_000;

/** Whether a background refresh should start: nothing is loading, or the running load is stale. */
export function backgroundRefreshDue(loadStartedAt: number | null, now: number): boolean {
  return loadStartedAt === null || now - loadStartedAt >= REFRESH_STALE_MS;
}

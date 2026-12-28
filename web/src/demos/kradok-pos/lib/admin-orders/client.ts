import { request } from "../admin-catalog/client.ts";

import type { OrderStatus } from "../../../line-ordering/lib/customer-orders/client.ts";

/**
 * DEMO CHANGE: only `transitionAdminOrder` is kept from the real `lib/admin-orders/client.ts`
 * (the order queue's kitchen steps call it), with the one type it needs copied in from
 * `lib/admin-orders/types.ts`. The demo's counter orders never reach a kitchen step (a paid
 * counter sale is completed at once, as in the real app) and the demo has no LINE orders, so the
 * demo server does not serve this route.
 */
export const TRANSITION_TARGETS = ["PREPARING", "READY_FOR_HANDOFF", "COMPLETED", "CANCELLED"] as const;
export type TransitionTarget = (typeof TRANSITION_TARGETS)[number];

export const transitionAdminOrder = (id: string, input: { expected_status: OrderStatus; to_status: TransitionTarget; reason?: string }) =>
  request<{ order_status: OrderStatus; changed_at: string }>(`/api/admin/orders/${encodeURIComponent(id)}/transitions`, {
    method: "POST",
    body: JSON.stringify(input),
  });

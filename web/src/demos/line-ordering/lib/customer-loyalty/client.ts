/**
 * Copied from Line-direct-order @ 3aad793 (web/src/lib/customer-loyalty/client.ts).
 * DEMO CHANGE: `call` answers from the demo server in the browser (after the demo latency)
 * instead of fetch; the types come from ./types.ts. Everything else is as the real file.
 */
import type { LoyaltyState } from "./types.ts";
import { demoDelay, demoServer } from "../demo-server/server.ts";

export type { LoyaltyState } from "./types.ts";

export type LoyaltyResult = { ok: true; state: LoyaltyState } | { ok: false; code: string };

async function call(path: string, init: RequestInit): Promise<LoyaltyResult> {
  try {
    // DEMO CHANGE: the demo server answers instead of the network.
    await demoDelay();
    const res = demoServer.loyaltyRequest(path, init);
    const body = res.body as (LoyaltyState & { error?: { code?: string } }) | null;
    if (res.status < 200 || res.status >= 300 || !body || typeof body.balance !== "number") return { ok: false, code: body?.error?.code ?? "ERROR" };
    return { ok: true, state: body };
  } catch {
    return { ok: false, code: "NETWORK" };
  }
}

export const fetchLoyalty = () => call("/api/me/loyalty", {});

/** With an order id, that one paid order of the customer earns its points (once). */
export const joinLoyalty = (orderId?: string) =>
  call("/api/me/loyalty", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(orderId ? { order_id: orderId } : {}),
  });

export const redeemLoyaltyReward = () =>
  call("/api/me/loyalty/redeem", { method: "POST", headers: { "idempotency-key": crypto.randomUUID() } });

/** "Keep my account": restarts the one-year retention clock. */
export const renewMembership = () => call("/api/me/loyalty/renew", { method: "POST" });

export const POINTS_PER_COUPON = 10;
export const COUPON_BAHT = 50;
export const BAHT_PER_POINT = 50;

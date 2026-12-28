/**
 * The demo server's membership and points (stands in for the real GET/POST /api/me/loyalty,
 * POST /api/me/loyalty/redeem and POST /api/me/loyalty/renew, and for the database rules
 * behind them). Memory only: gone when the page reloads. Nothing leaves the browser.
 *
 * The rules are the real ones from Line-direct-order @ 3aad793 (supabase/migrations
 * 20261231120000_loyalty_points.sql, 20270101120000_loyalty_rewards.sql and
 * 20270105120000_loyalty_audit_fixes.sql):
 * - 1 point for every full 50 baht of (item subtotal − discount); delivery earns nothing
 *   (`loyalty_points_for_satang`).
 * - A member earns an order's points once, when its payment becomes PAID
 *   (`loyalty_on_payment_paid` → `loyalty_award_order`).
 * - Joining is idempotent. The order passed in earns its points only on the call that
 *   creates the membership, and only while that order is the customer's own and PAID.
 * - 10 points → one 50-baht coupon: a private promo code `RWD-` + 10 characters,
 *   idempotent per key (`customer_redeem_loyalty_reward`).
 * - The coupon is the customer's own (other customers get NOT_FOUND); an order with it
 *   marks it USED, and an order cancelled before payment gives it back.
 * - Reading gives the 30 newest ledger rows and the 30 newest coupons.
 *
 * DEMO CHANGE: the demo has one visitor, so there is one customer. The real refund,
 * staff adjustment and one-year retention steps (REVERSE, ADJUST, RETURN, FORFEIT) have
 * no shop screens in the demo and never happen here; "keep my account" only answers.
 */
import type { LoyaltyEntry, LoyaltyReward, LoyaltyState, RedeemResult } from "../customer-loyalty/types.ts";

export const POINT_SATANG = 5000;
export const REWARD_POINTS = 10;
export const REWARD_DISCOUNT_SATANG = 5000;
const READ_LIMIT = 30;

/** Real `loyalty_points_for_satang`: whole points for every full 5000 satang; under 5000 earns 0. */
export function loyaltyPointsForSatang(satang: number): number {
  if (!Number.isFinite(satang) || satang < POINT_SATANG) return 0;
  return Math.floor(satang / POINT_SATANG);
}

type Entry = LoyaltyEntry & { order_id: string | null };
type Reward = LoyaltyReward & { idempotency_key: string; used_order_id: string | null };

/** What the loyalty rules need to know about an order (read from the order book). */
export type LoyaltyOrderFacts = {
  order_id: string;
  order_number: number;
  item_subtotal_satang: number;
  discount_satang: number;
  paid: boolean;
};

export type CouponEvaluation =
  | { status: "VALID"; code: string; discount_satang: number }
  | { status: "NOT_FOUND" | "INACTIVE"; code: null; discount_satang: 0 };

export function createDemoLoyalty(now: () => Date, randomHex: () => string = defaultRandomHex) {
  let member = false;
  const ledger: Entry[] = [];
  const rewards: Reward[] = [];
  let counter = 0;

  const balance = () => ledger.reduce((sum, entry) => sum + entry.points, 0);

  /** Real `loyalty_award_order`: idempotent, one EARN row per order, nothing for 0 points. */
  function awardOrder(order: LoyaltyOrderFacts): number {
    if (!member) return 0;
    const points = loyaltyPointsForSatang(order.item_subtotal_satang - order.discount_satang);
    if (points <= 0) return 0;
    if (ledger.some((entry) => entry.kind === "EARN" && entry.order_id === order.order_id)) return points;
    ledger.push({ kind: "EARN", points, order_id: order.order_id, order_number: order.order_number, created_at: now().toISOString() });
    return points;
  }

  return {
    /** As the real `readLoyalty`. */
    read(): LoyaltyState {
      if (!member) return { is_member: false, balance: 0, history: [], rewards: [] };
      const history = ledger
        .slice()
        .reverse()
        .slice(0, READ_LIMIT)
        .map(({ kind, points, order_number, created_at }) => ({ kind, points, order_number, created_at }));
      const coupons = rewards
        .slice()
        .reverse()
        .slice(0, READ_LIMIT)
        .map(({ id, code, discount_satang, status, created_at }) => ({ id, code, discount_satang, status, created_at }));
      return { is_member: true, balance: balance(), history, rewards: coupons };
    },

    /** As the real `customer_join_loyalty` (with the audit fix). `order` is the passed order, if any. */
    join(order: LoyaltyOrderFacts | null): void {
      const joinedNow = !member;
      member = true;
      if (joinedNow && order && order.paid) awardOrder(order);
    },

    /** As the real trigger when a payment becomes PAID. */
    onPaid(order: LoyaltyOrderFacts): void {
      awardOrder(order);
    },

    /** As the real `customer_redeem_loyalty_reward`. */
    redeem(idempotencyKey: string): RedeemResult {
      if (!member) return "NOT_MEMBER";
      if (rewards.some((r) => r.idempotency_key === idempotencyKey)) return "REDEEMED";
      if (balance() < REWARD_POINTS) return "INSUFFICIENT_POINTS";
      counter += 1;
      const code = `RWD-${randomHex().slice(0, 10).toUpperCase()}`;
      const at = now().toISOString();
      rewards.push({
        id: `demo-reward-${counter}`,
        code,
        discount_satang: REWARD_DISCOUNT_SATANG,
        status: "AVAILABLE",
        created_at: at,
        idempotency_key: idempotencyKey,
        used_order_id: null,
      });
      ledger.push({ kind: "REDEEM", points: -REWARD_POINTS, order_id: null, order_number: null, created_at: at });
      return "REDEEMED";
    },

    /** As the real `renewMembership`: false when not a member. */
    renew(): boolean {
      return member;
    },

    /**
     * As the real `evaluate_promo_code_for_customer` for a loyalty coupon: the code is the
     * customer's own private promo code; a used one is INACTIVE. The discount is at most
     * the item subtotal.
     */
    evaluateCoupon(code: string, itemSubtotalSatang: number): CouponEvaluation {
      const reward = rewards.find((r) => r.code === code);
      if (!reward) return { status: "NOT_FOUND", code: null, discount_satang: 0 };
      if (reward.status !== "AVAILABLE") return { status: "INACTIVE", code: null, discount_satang: 0 };
      return { status: "VALID", code: reward.code, discount_satang: Math.min(reward.discount_satang, Math.max(0, itemSubtotalSatang)) };
    },

    /** As the real order-insert trigger: false when the coupon is no longer available. */
    useCoupon(code: string, orderId: string): boolean {
      const reward = rewards.find((r) => r.code === code);
      if (!reward) return true; // not a loyalty coupon
      if (reward.status !== "AVAILABLE") return false;
      reward.status = "USED";
      reward.used_order_id = orderId;
      return true;
    },

    /** As the real order-cancel trigger: an order cancelled before payment gives its coupon back. */
    releaseCoupon(orderId: string): void {
      for (const reward of rewards) {
        if (reward.used_order_id === orderId) {
          reward.status = "AVAILABLE";
          reward.used_order_id = null;
        }
      }
    },

    /** True when the code is one of the customer's loyalty coupons. */
    isCoupon(code: string): boolean {
      return rewards.some((r) => r.code === code);
    },
  };
}

export type DemoLoyalty = ReturnType<typeof createDemoLoyalty>;

function defaultRandomHex(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

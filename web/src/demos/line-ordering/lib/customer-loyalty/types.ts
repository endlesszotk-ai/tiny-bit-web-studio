/**
 * Copied from Line-direct-order @ 3aad793 (web/src/lib/customer-loyalty/handlers.ts):
 * the response types only. DEMO CHANGE: the real file also holds the API route handlers,
 * which need the real server, so only its types are kept here.
 */
export type LoyaltyEntry = {
  kind: "EARN" | "REVERSE" | "REDEEM" | "ADJUST" | "RETURN" | "FORFEIT";
  points: number;
  order_number: number | null;
  created_at: string;
};

export type LoyaltyReward = {
  id: string;
  code: string;
  discount_satang: number;
  status: "AVAILABLE" | "USED";
  created_at: string;
};

export type LoyaltyState = {
  is_member: boolean;
  balance: number;
  history: LoyaltyEntry[];
  /** Redeemed coupons, newest first. A coupon is a private promo code the customer enters at checkout. */
  rewards: LoyaltyReward[];
};

export type RedeemResult = "REDEEMED" | "INSUFFICIENT_POINTS" | "NOT_MEMBER";

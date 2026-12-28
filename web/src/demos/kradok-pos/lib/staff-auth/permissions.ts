/**
 * Phase 1 staff permission matrix (BACKEND_FOUNDATION_DECISIONS.md).
 * Server-only. Never accept role/permission claims from the browser.
 *
 * Refund completion: manager limits are not configured. Until an approved
 * limit model exists, manage_refunds is OWNER-only (zero/unspecified limit).
 */

export type StaffRole = "OWNER" | "MANAGER" | "STAFF";

export type StaffPermission =
  | "manage_staff"
  | "manage_payment_settings"
  | "manage_store_settings"
  | "manage_catalog"
  | "manage_promotions"
  | "manage_loyalty"
  | "set_manual_delivery_fee"
  | "view_orders"
  | "update_order_ops"
  | "verify_payments"
  | "manage_refunds"
  | "record_delivery_ops"
  | "manage_provider_costs"
  | "view_audit_logs"
  | "view_financial_reports"
  | "view_operational_events"
  // Phase 2 POS (docs/PHASE2_PLAN.md): sell at the counter, open/close the shift, see the queue.
  | "use_pos"
  // Sales channels and their price tables (Grab, LINE MAN, ...).
  | "manage_pos_channels"
  // Stock, recipes and cost (Phase 2 P2-3): OWNER and MANAGER.
  | "manage_stock";

const ROLE_PERMISSIONS: Record<StaffRole, readonly StaffPermission[]> = {
  OWNER: [
    "manage_staff",
    // The shop's PromptPay receiving account decides where customers send
    // money: OWNER only (high-risk setting, BACKEND_FOUNDATION_DECISIONS §3).
    "manage_payment_settings",
    "manage_store_settings",
    "manage_catalog",
    "manage_promotions",
    // Members and points: OWNER and MANAGER (A-LOYALTY, Owner decision 2026-12-04).
    "manage_loyalty",
    "set_manual_delivery_fee",
    "view_orders",
    "update_order_ops",
    "verify_payments",
    "manage_refunds",
    "record_delivery_ops",
    "manage_provider_costs",
    "view_audit_logs",
    "view_financial_reports",
    "view_operational_events",
    "use_pos",
    "manage_pos_channels",
    "manage_stock",
  ],
  MANAGER: [
    "manage_store_settings",
    "manage_catalog",
    // Promo codes: OWNER and MANAGER (Owner decision 2026-12-01).
    "manage_promotions",
    "manage_loyalty",
    "set_manual_delivery_fee",
    "view_orders",
    "update_order_ops",
    "verify_payments",
    // manage_refunds intentionally omitted: manager refund limits are not configured.
    "record_delivery_ops",
    "manage_provider_costs",
    "view_audit_logs",
    "view_financial_reports",
    "view_operational_events",
    "use_pos",
    "manage_pos_channels",
    "manage_stock",
  ],
  STAFF: [
    // Any active staff member may set a manual delivery fee (Owner decision 2026-12-01).
    "set_manual_delivery_fee",
    "view_orders",
    "update_order_ops",
    "record_delivery_ops",
    "view_operational_events",
    // STAFF sell and open/close the shift (Owner decision 2026-12-09: no CASHIER role).
    "use_pos",
  ],
};

export function isStaffRole(value: string): value is StaffRole {
  return value === "OWNER" || value === "MANAGER" || value === "STAFF";
}

export function permissionsForRole(role: StaffRole): readonly StaffPermission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(
  role: StaffRole,
  permission: StaffPermission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

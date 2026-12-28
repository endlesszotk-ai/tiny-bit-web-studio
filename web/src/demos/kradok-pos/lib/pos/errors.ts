import { PosError } from "./types.ts";

/**
 * The real `lib/pos/errors.ts` `posErrorResponse`: a domain error → HTTP status and error code.
 *
 * DEMO CHANGE: `mapPosDatabaseError` is left out (the demo server raises `PosError` itself, with
 * the code the real mapping gives each database message), and `jsonError` is written here
 * without the request id (there is no server log in the demo).
 */
export function jsonError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

const NOT_FOUND = () => jsonError(404, "NOT_FOUND", "Not found.");

export function posErrorResponse(error: unknown): Response | null {
  if (!(error instanceof PosError)) return null;
  switch (error.code) {
    case "DISABLED":
      return NOT_FOUND(); // the module is off: indistinguishable from a missing route
    case "NOT_FOUND":
      return NOT_FOUND();
    case "FORBIDDEN":
      return jsonError(403, "FORBIDDEN", "You do not have permission for this action.");
    case "CANCEL_FORBIDDEN":
      return jsonError(403, "CANCEL_FORBIDDEN", "A paid order can only be cancelled by a manager or the owner.");
    case "DISCOUNT_FORBIDDEN":
      return jsonError(403, "DISCOUNT_FORBIDDEN", "Only a manager or the owner can give a custom discount.");
    case "VARIANCE_NEEDS_MANAGER":
      return jsonError(403, "VARIANCE_NEEDS_MANAGER", "The cash count differs from the expected amount: a manager or the owner must close the shift.");
    case "SHIFT_OPEN":
      return jsonError(409, "SHIFT_ALREADY_OPEN", "A shift is already open.");
    case "SHIFT_REQUIRED":
      return jsonError(409, "SHIFT_REQUIRED", "Open a shift first.");
    case "SHIFT_CLOSED":
      return jsonError(409, "SHIFT_CLOSED", "This shift is already closed.");
    case "DRAWER_INSUFFICIENT":
      return jsonError(422, "DRAWER_INSUFFICIENT", "The drawer does not hold that much cash.");
    case "ALREADY_VOIDED":
      return jsonError(409, "ALREADY_VOIDED", "This entry was already cancelled.");
    case "UNPAID_ORDERS":
      return jsonError(409, "SHIFT_HAS_UNPAID_ORDERS", "Pay or cancel the waiting orders before closing the shift.");
    case "CATALOG_CHANGED":
      return jsonError(409, "CART_CHANGED", "Some items are no longer available. Please review the cart.");
    case "NOT_SOLD":
      return jsonError(409, "NOT_SOLD_ON_CHANNEL", "Some items are not sold on this channel.");
    case "ORDER_STATE":
      return jsonError(409, "INVALID_ORDER_STATE", "This action is not allowed for the order in its current state.");
    case "CANCEL_TOO_LATE":
      return jsonError(409, "CANCEL_TOO_LATE", "A completed order can only be refunded on the day it was placed.");
    case "MEMBER_AMBIGUOUS":
      return jsonError(409, "MEMBER_AMBIGUOUS", "More than one member has this phone number.");
    case "DUPLICATE_REFERENCE":
      return jsonError(409, "DUPLICATE_REFERENCE", "An open order with this reference already exists on this channel.");
    case "IDEMPOTENCY_CONFLICT":
      return jsonError(409, "IDEMPOTENCY_CONFLICT", "This Idempotency-Key was already used for a different request.");
    case "CODE_TAKEN":
      return jsonError(409, "CODE_TAKEN", "A channel with this code already exists.");
    case "MEMBER_NOT_FOUND":
      return jsonError(404, "MEMBER_NOT_FOUND", "No member was found for this phone number.");
    case "PROMO_INVALID":
      return jsonError(422, "PROMO_INVALID", "The promo code cannot be used.");
    case "PROMO_NEEDS_MEMBER":
      return jsonError(422, "PROMO_NEEDS_MEMBER", "This promo code has a per-customer limit: link the member first.");
    case "REASON_REQUIRED":
      return jsonError(422, "REASON_REQUIRED", "A reason is required for a custom discount.");
    case "REVIEW_NOT_NEEDED":
      return jsonError(409, "REVIEW_NOT_NEEDED", "This round has no cash variance to review.");
    case "NOTE_REQUIRED":
      return jsonError(422, "NOTE_REQUIRED", "A note is required when the counted cash differs from the expected amount.");
    case "DISCOUNT_TOO_LARGE":
      return jsonError(422, "DISCOUNT_TOO_LARGE", "The discount cannot be more than the items total.");
    case "ZERO_TOTAL":
      return jsonError(422, "ZERO_TOTAL_UNSUPPORTED", "Orders with nothing to pay are not supported.");
    case "CASH_INSUFFICIENT":
      return jsonError(422, "CASH_INSUFFICIENT", "The cash received is less than the total.");
    case "PAYMENT_METHOD":
      return jsonError(422, "PAYMENT_METHOD_NOT_ALLOWED", "This payment method is not allowed for the channel.");
    case "REFERENCE_REQUIRED":
      return jsonError(422, "REFERENCE_REQUIRED", "The platform order reference is required.");
    case "CHANNEL_UNSUPPORTED":
      return jsonError(422, "CHANNEL_UNSUPPORTED", "This channel cannot be used at the counter.");
    default:
      return jsonError(422, "VALIDATION_FAILED", "The request is not valid.");
  }
}

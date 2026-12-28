import type { PosCreateOrderInput } from "./types.ts";

/**
 * Canonical text of an order request, used only in the browser to decide whether the
 * Idempotency-Key can be reused (same content) or must be replaced (edited ticket). The server
 * computes its own fingerprint; this one never leaves the browser.
 *
 * The optional PromptPay reference is left out on purpose: typing it after a lost response must
 * reuse the same key, so the sale is never recorded a second time (#369 review). The server's own
 * fingerprint does include the reference, so a reference typed only on the retry is refused with
 * 409 IDEMPOTENCY_CONFLICT (no second sale); resending the exact same request gets the saved sale
 * back (#374 review).
 */
export function posOrderRequestHash(input: PosCreateOrderInput): string {
  return JSON.stringify({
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
  });
}

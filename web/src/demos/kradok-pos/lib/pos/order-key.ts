/**
 * The Idempotency-Key for sending the counter ticket (POST /api/pos/orders). It belongs to the
 * ticket, not to the payment sheet: the ticket lives in the staff shell, so the key survives
 * staff leaving the sale screen (queue, open bills, shift, a bell event) and coming back. A
 * retry of the same request body after a lost answer reuses the key, so the server answers with
 * the order it already saved instead of saving a second one. An edited ticket gets a new key;
 * the key is dropped only once an order is placed.
 */
export type PosOrderKey = {
  hash: string;
  key: string;
  /** When this key was made (ISO, this device's clock): the server keeps a used key for 24 hours. */
  createdAt?: string;
};

/** The key to send for a request with this body hash: the pending one when the body is unchanged. */
export function orderKeyFor(
  current: PosOrderKey | null,
  hash: string,
  makeKey: () => string,
  unanswered = false,
  now: () => string = () => new Date().toISOString(),
): PosOrderKey {
  // After a send with no answer the key is kept whatever the body: the same bill gets the order
  // the shop already saved, and a different body is refused by the server (409, "ตรวจคิวก่อน")
  // instead of saving a second order.
  if (current && (unanswered || current.hash === hash)) return current;
  return { hash, key: makeKey(), createdAt: now() };
}

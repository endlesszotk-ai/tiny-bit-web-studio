import type { PosCartLine } from "./cart.ts";
import type { PosOrderKey } from "./order-key.ts";
import type { ParkedCart, ParkedSend } from "./parked-carts.ts";
import type { PosCreatedOrder, PosMember, PosOrderDetail, PosPaymentMethod, PosServiceMode } from "./types.ts";

export type PosPlaced = { order: PosCreatedOrder; method: PosPaymentMethod; payNow: boolean };

/**
 * What staff typed in the payment sheet when they last pressed send. Kept on the ticket with the
 * key, so after leaving the sale screen and coming back the sheet opens with the same values and
 * a retry sends the same body (same key, the server answers with the order it already saved).
 * It belongs to one bill: parking, clearing, switching channel or opening another bill drops it.
 */
export type PosCheckoutDraft = {
  method: PosPaymentMethod;
  payNow: boolean;
  cash: string;
  reference: string;
  ppReference: string;
  promo: string;
  phone: string;
  member: PosMember | null;
  discount: string;
  discountReason: string;
};

/**
 * The counter ticket being built. It lives in the staff shell (not in the sale screen), so it
 * stays when staff open another screen and come back. Nothing here is sent anywhere until
 * "ชำระเงิน". All money shown from it is an estimate; the server prices the order.
 */
export type PosTicket = {
  /** Changes whenever a different bill starts; the payment sheet is keyed on it. */
  billId: number;
  channelCode: string;
  lines: PosCartLine[];
  service: PosServiceMode;
  /** A parked cart waiting to be put back once its channel's menu has loaded. */
  restore: ParkedCart | null;
  /** Idempotency-Key of the pending send; dropped when an order is placed or the bill changes. */
  orderKey: PosOrderKey | null;
  /**
   * The last send with `orderKey` got no answer (network drop or server error), so the shop may
   * have saved it. The key then stays with the bill whatever happens to it: kept on clear and
   * channel switch, moved into the parked bill on park, until a send with it gets an answer or
   * staff say they checked the queue.
   */
  unanswered: boolean;
  /**
   * A parked bill was opened whose last send got no answer, but its key cannot protect a resend
   * here: another staff member sent it (keys are kept per staff member) or the key is older than
   * the server keeps it. No key is kept, so staff must check the queue first: sending is blocked
   * until they press "พบในคิวแล้ว" or "ไม่พบในคิว". `send` goes back into the bill if it is
   * parked again, so the step is not lost.
   */
  queueCheck: { reason: PosQueueCheckReason; send: ParkedSend } | null;
  /** A send is in flight: the bill is locked (no edit, park, clear, reopen or channel switch). */
  sending: boolean;
  /** Payment sheet values of the last send of this bill. */
  checkoutDraft: PosCheckoutDraft | null;
  /** The last send's error, shown on the sale screen too (the sheet may have been closed). */
  sendError: string | null;
  /** The last placed order, shown until staff press "ออเดอร์ถัดไป" (queue number, change, print). */
  placed: { result: PosPlaced; detail: PosOrderDetail | null; printError: string | null } | null;
};

export type PosQueueCheckReason = "OTHER_STAFF" | "EXPIRED" | "UNKNOWN";

/**
 * How long a parked bill's key is trusted to still be on the server: 23 hours, one hour under
 * the server's 24 (the key is made a moment before the first send, and device clocks drift).
 */
export const PARKED_KEY_TRUST_MS = 23 * 60 * 60 * 1000;

export const EMPTY_TICKET: PosTicket = {
  billId: 0,
  channelCode: "POS",
  lines: [],
  service: "DINE_IN",
  restore: null,
  orderKey: null,
  unanswered: false,
  queueCheck: null,
  sending: false,
  checkoutDraft: null,
  sendError: null,
  placed: null,
};

/** Whether the bill may change (edit, park, clear, reopen another, switch channel). */
export function ticketLocked(ticket: PosTicket): boolean {
  return ticket.sending;
}

/**
 * Start a different bill on the ticket (cleared, emptied, channel switched): a new bill id, so
 * the payment sheet starts empty, and the last bill's sheet values (member, promo, discount,
 * cash) and error go. The send key goes too, unless the last send got no answer: then it stays,
 * so keying the same bill again gets the order the shop may already have saved, and a
 * different bill is refused by the server ("ตรวจคิวก่อน") rather than saved twice. A pending
 * queue check (`queueCheck`) stays as well, and keeps blocking the send. Null while
 * a send is in flight; the caller then keeps the bill as it is.
 */
export function startNewBill(ticket: PosTicket, next: Partial<Pick<PosTicket, "channelCode" | "lines" | "service" | "restore">> = {}): PosTicket | null {
  if (ticketLocked(ticket)) return null;
  return {
    ...ticket,
    billId: ticket.billId + 1,
    lines: [],
    restore: null,
    ...next,
    orderKey: ticket.unanswered ? ticket.orderKey : null,
    // A pending queue check stays too (no key to protect a resend), so a bill keyed again after
    // clearing still waits for "พบในคิวแล้ว" / "ไม่พบในคิว" before it can be sent.
    queueCheck: ticket.queueCheck,
    checkoutDraft: null,
    sendError: null,
  };
}

/** Change the lines. Emptying the cart (last line removed) starts a new bill like "ล้าง". */
export function withLines(ticket: PosTicket, lines: PosCartLine[]): PosTicket {
  if (ticketLocked(ticket)) return ticket;
  if (lines.length === 0 && ticket.lines.length > 0) return startNewBill(ticket) ?? ticket;
  return { ...ticket, lines };
}

/**
 * What to store with a parked bill: the unanswered send's key, the staff member parking it (who
 * sent it, the key moves with the ticket on this device's sign-in) and when the key was made, so
 * reopening it reuses the key only where the server still protects it. A bill opened with a
 * pending queue check keeps that send as it was.
 */
export function parkedSend(ticket: PosTicket, staffId: string, now: Date): ParkedSend | null {
  if (ticket.unanswered && ticket.orderKey) return { key: ticket.orderKey.key, by: staffId, at: ticket.orderKey.createdAt ?? now.toISOString() };
  return ticket.queueCheck ? ticket.queueCheck.send : null;
}

/** After parking: a new, empty bill. An unanswered send's key went into the parked bill. */
export function ticketAfterPark(ticket: PosTicket): PosTicket | null {
  const next = startNewBill(ticket);
  return next ? { ...next, orderKey: null, unanswered: false, queueCheck: null } : null;
}

/**
 * Open a parked bill (put back once its channel's menu has loaded). Null while a send is in
 * flight. If its last send got no answer, the key is reused only when the staff member opening
 * it is the one who sent it and the key is under 23 hours old: the server keeps keys per staff
 * member for 24 hours, so only then does a resend return the saved order. Otherwise no key is
 * kept and the bill opens with a queue check (`queueCheck`) that blocks sending until staff say
 * what they found in the queue. Replaces this ticket's own unanswered key, so the caller asks
 * staff to check the queue first (`ticket.unanswered`).
 */
export function openParkedBill(ticket: PosTicket, cart: ParkedCart, who: { staffId: string; now: Date }): PosTicket | null {
  const next = startNewBill(ticket, { channelCode: cart.channel_code, service: cart.service_mode, restore: cart });
  if (!next) return null;
  const clean = { ...next, orderKey: null, unanswered: false, queueCheck: null };
  if (!cart.pending_key) return clean;
  const sentAt = cart.pending_at ? Date.parse(cart.pending_at) : NaN;
  const age = who.now.getTime() - sentAt;
  // A clock set back more than an hour is not trusted either.
  const fresh = Number.isFinite(age) && age < PARKED_KEY_TRUST_MS && age > -60 * 60 * 1000;
  if (cart.pending_by === who.staffId && fresh) {
    return { ...clean, orderKey: { hash: "", key: cart.pending_key, createdAt: cart.pending_at }, unanswered: true };
  }
  const reason: PosQueueCheckReason = !cart.pending_by || !cart.pending_at ? "UNKNOWN" : cart.pending_by !== who.staffId ? "OTHER_STAFF" : "EXPIRED";
  return { ...clean, queueCheck: { reason, send: { key: cart.pending_key, by: cart.pending_by ?? "", at: cart.pending_at ?? "" } } };
}

/**
 * The last send of this ticket may have been saved and staff have not said what they found in
 * the queue: an unanswered key, or a parked bill's send reopened without its key (`queueCheck`).
 * Replacing the bill (open another parked bill) then needs the danger confirm.
 */
export function ticketHasUncheckedSend(ticket: PosTicket): boolean {
  return ticket.unanswered || ticket.queueCheck !== null;
}

/** Staff checked the queue: forget the unanswered send, the next send gets a new key. */
export function forgetUnansweredSend(ticket: PosTicket): PosTicket {
  if (ticketLocked(ticket)) return ticket;
  return { ...ticket, orderKey: null, unanswered: false, queueCheck: null, sendError: null };
}

/**
 * How a send ended without an order: no answer (network drop or a server error, the shop may
 * have saved it), a key conflict (this key was used for a different body: an order may exist)
 * or refused (the server answered, nothing was saved under this key).
 */
export type PosSendFailure = "NO_ANSWER" | "CONFLICT" | "REFUSED";

/**
 * Once a send got no answer the bill stays "unanswered" whatever later sends answer: a refusal
 * can come before the database looks the key up (channel closed meanwhile, module off, invalid
 * body, permission), so it does not prove that the first send was not saved. Staff end it with
 * "พบในคิวแล้ว" / "ไม่พบในคิว" after checking the queue, or a send with the key is placed.
 */
export function ticketAfterSendFailed(ticket: PosTicket, sentKey: string, failure: PosSendFailure, message: string): PosTicket {
  const same = ticket.orderKey?.key === sentKey;
  const unanswered = !same ? ticket.unanswered : ticket.unanswered || failure === "NO_ANSWER";
  return { ...ticket, sending: false, sendError: message, unanswered };
}

/**
 * The send with this key was saved. Bound to the bill it came from: the lines, key and sheet
 * values are cleared only when the ticket still carries that key (the bill is locked while
 * sending, so it normally does). The placed pop-up always shows.
 */
export function ticketAfterPlaced(ticket: PosTicket, sentKey: string, result: PosPlaced): PosTicket {
  const same = ticket.orderKey?.key === sentKey;
  return {
    ...ticket,
    ...(same ? { billId: ticket.billId + 1, lines: [], orderKey: null, unanswered: false, queueCheck: null, checkoutDraft: null } : {}),
    sending: false,
    sendError: null,
    placed: { result, detail: null, printError: null },
  };
}

/** Sort a failed send by what it means for the bill (status 0 = network drop, 5xx = no reliable answer). */
export function sendFailureKind(result: { status: number; code: string }): PosSendFailure {
  if (result.code === "NETWORK" || result.status === 0 || result.status >= 500) return "NO_ANSWER";
  if (result.code === "IDEMPOTENCY_CONFLICT") return "CONFLICT";
  return "REFUSED";
}

/**
 * What signing out on this device loses from the counter ticket (it lives in the open page only),
 * shown in the sign-out confirm step. Null when nothing is lost.
 */
export function ticketSignOutWarning(ticket: PosTicket): string | null {
  if (ticket.sending) return "กำลังส่งบิลอยู่ ถ้าออกตอนนี้จะไม่รู้ว่าร้านบันทึกบิลนี้หรือไม่ ดูในคิวออเดอร์หลังเข้าระบบใหม่";
  if (ticket.unanswered || ticket.queueCheck) {
    return "บิลที่ส่งล่าสุดยังไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ถ้าออกตอนนี้บิลและระบบกันบันทึกซ้ำจะหายไป พักบิลไว้ก่อน หรือดูในคิวออเดอร์ก่อนออก";
  }
  if (ticket.lines.length > 0) return `บิลในหน้าขายที่ยังไม่ได้ส่ง (${ticket.lines.length} รายการ) จะหายไป พักบิลไว้ก่อนถ้าต้องการเก็บ`;
  return null;
}

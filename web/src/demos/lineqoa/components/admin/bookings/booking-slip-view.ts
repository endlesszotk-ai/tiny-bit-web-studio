/**
 * Pure display and form logic for the booking slip review and refund screens.
 * It only guides staff: the server re-checks every amount and state.
 */

import type { RefundBooking } from "../../../lib/booking-payments/types.ts";
import type { BookingStatus } from "../../../lib/bookings/types.ts";
import { parseBahtInput } from "../../../lib/format.ts";
import { keepUnits } from "../../../lib/time/format.ts";

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "กำลังรอโอน",
  PENDING_VERIFY: "รอตรวจสลิป",
  CONFIRMED: "ยืนยันแล้ว",
  REJECTED: "ปฏิเสธแล้ว",
  CANCELLED: "ยกเลิกแล้ว",
  EXPIRED: "หมดเวลาถือห้อง",
  NO_SHOW: "ไม่มาตามนัด",
};

export type AmountVerdict =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "short"; amount: number }
  | { kind: "exact"; amount: number }
  | { kind: "over"; amount: number; extra: number };

/** Compares the typed baht amount seen in the account with the booking price. */
export function amountVerdict(text: string, priceSatang: number): AmountVerdict {
  if (!text.trim()) return { kind: "empty" };
  const amount = parseBahtInput(text);
  if (amount === null) return { kind: "invalid" };
  if (amount < priceSatang) return { kind: "short", amount };
  if (amount > priceSatang) return { kind: "over", amount, extra: amount - priceSatang };
  return { kind: "exact", amount };
}

/** What staff say about the money when they reject without typing an amount. */
export type NoAmountChoice = "none_found" | "unknown";

export type RejectAmount = { ok: true; value: number | null } | { ok: false; problem: "invalid" | "missing_choice" };

/** A typed amount wins; otherwise 0 (no money found) or null (not known yet). */
export function rejectAmount(text: string, choice: NoAmountChoice | null): RejectAmount {
  if (text.trim()) {
    const amount = parseBahtInput(text);
    return amount === null ? { ok: false, problem: "invalid" } : { ok: true, value: amount };
  }
  if (choice === "none_found") return { ok: true, value: 0 };
  if (choice === "unknown") return { ok: true, value: null };
  return { ok: false, problem: "missing_choice" };
}

const SHOP_TZ = "Asia/Bangkok";

const weekdayFormat = new Intl.DateTimeFormat("th-TH", { timeZone: SHOP_TZ, weekday: "long" });
const dayMonthFormat = new Intl.DateTimeFormat("th-TH", { timeZone: SHOP_TZ, day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone: SHOP_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Bangkok calendar day, e.g. "อังคาร 22 ธ.ค.". */
export function bookingDateText(iso: string): string {
  const date = new Date(iso);
  return keepUnits(`${weekdayFormat.format(date).replace(/^วัน/, "")} ${dayMonthFormat.format(date)}`);
}

/** Date(s) and time range. A booking across midnight names both days; an end at midnight reads 24:00. */
export function bookingSlotText(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const firstDay = bookingDateText(startsAt);
  // The last instant inside the booking, so that an end at 00:00 does not add a day.
  const lastDay = bookingDateText(new Date(end.getTime() - 1).toISOString());
  const endTime = timeFormat.format(end);
  const days = firstDay === lastDay ? firstDay : `${firstDay} – ${lastDay}`;
  return keepUnits(`${days} · ${timeFormat.format(start)}–${endTime === "00:00" ? "24:00" : endTime} น.`);
}

export type RefundFormState =
  | { kind: "needs_review" }
  | { kind: "nothing_left" }
  /** `remaining` is null while the amount received is not recorded. */
  | { kind: "open"; remaining: number | null };

type RefundMoney = Pick<RefundBooking, "received_amount_satang" | "refunded_satang">;

export function refundFormState(booking: RefundMoney & Pick<RefundBooking, "status" | "slip_is_late" | "reviewed">): RefundFormState {
  const underReview =
    booking.status === "PENDING_PAYMENT" || booking.status === "PENDING_VERIFY" || (booking.slip_is_late && !booking.reviewed);
  if (underReview) return { kind: "needs_review" };
  const remaining = refundMaximum(booking, null);
  if (remaining !== null && remaining <= 0) return { kind: "nothing_left" };
  return { kind: "open", remaining };
}

/** The most that can still be recorded. The recorded amount received wins over the typed one. */
export function refundMaximum(booking: RefundMoney, typedReceived: number | null): number | null {
  const received = booking.received_amount_satang ?? typedReceived;
  return received === null ? null : Math.max(0, received - booking.refunded_satang);
}

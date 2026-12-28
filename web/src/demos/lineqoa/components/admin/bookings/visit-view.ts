/**
 * Pure display and form logic for the meeting-room visit screen.
 * It only previews: the server re-checks every amount, time and state.
 */

import { bookingDateText } from "./booking-slip-view.ts";
import { formatBaht, khunName, parseBahtInput } from "../../../lib/format.ts";
import { keepUnits } from "../../../lib/time/format.ts";
import { billEndsAt, leftToPaySatang, visitBlocks, type VisitTerms } from "../../../lib/visits/time.ts";
import type { VisitBoardRoom, VisitEvent } from "../../../lib/visits/types.ts";

const MINUTE_MS = 60_000;
/** Bangkok is UTC+7 all year, so a fixed shift is exact whatever the device's zone. */
const BANGKOK_OFFSET_MS = 7 * 60 * MINUTE_MS;
const MAX_BILL_SATANG = 10_000_000;
const LATE_AFTER_MINUTES = 30;

export type TimeLeft = { level: "ok" | "soon" | "last" | "over"; text: string };

function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return keepUnits(`${rest} นาที`);
  return keepUnits(rest === 0 ? `${hours} ชม.` : `${hours} ชม. ${rest} นาที`);
}

export function timeLeft(endsAt: string, nowMs: number): TimeLeft {
  const remaining = Date.parse(endsAt) - nowMs;
  if (remaining <= 0) {
    const over = Math.floor(-remaining / MINUTE_MS);
    return { level: "over", text: over === 0 ? "หมดเวลาแล้ว" : `เกินเวลา ${durationText(over)}` };
  }
  const level = remaining <= 10 * MINUTE_MS ? "last" : remaining <= 30 * MINUTE_MS ? "soon" : "ok";
  return { level, text: `เหลือ ${durationText(Math.ceil(remaining / MINUTE_MS))}` };
}

export type BillPreview =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "ok"; bill: number; blocks: number; added: number; ends_at: string; left_to_pay: number };

/** What the typed bill total (baht) would give, compared with the saved one. */
export function billPreview(terms: VisitTerms, currentBill: number, text: string): BillPreview {
  if (!text.trim()) return { kind: "empty" };
  const bill = parseBahtInput(text);
  if (bill === null || bill > MAX_BILL_SATANG) return { kind: "invalid" };
  const blocks = visitBlocks(terms, bill);
  return {
    kind: "ok",
    bill,
    blocks,
    added: blocks - visitBlocks(terms, currentBill),
    ends_at: billEndsAt(terms, bill),
    left_to_pay: leftToPaySatang(terms, bill),
  };
}

/** A jump of more than one step is often a typing mistake. */
export function needsBlockConfirm(added: number): boolean {
  return added > 1;
}

/** "YYYY-MM-DDTHH:mm" in Bangkok, the value of a datetime-local input. */
export function toBangkokInput(iso: string): string {
  return new Date(Date.parse(iso) + BANGKOK_OFFSET_MS).toISOString().slice(0, 16);
}

export function fromBangkokInput(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+07:00` : null;
}

/** The time alone on the same Bangkok date as `relativeToMs`, otherwise with its date. */
export function timeText(iso: string, relativeToMs: number): string {
  const [date, time] = toBangkokInput(iso).split("T");
  const sameDay = date === toBangkokInput(new Date(relativeToMs).toISOString()).slice(0, 10);
  return keepUnits(sameDay ? `${time} น.` : `${bookingDateText(iso)} ${time} น.`);
}

export function closedDayText(closed: NonNullable<VisitBoardRoom["next_closed_day"]>): string {
  const { booking, day } = closed;
  if (!booking) return `ปิดรับวันที่ ${bookingDateText(`${day}T12:00:00+07:00`)}`;
  const start = keepUnits(`${bookingDateText(booking.starts_at)} ${toBangkokInput(booking.starts_at).slice(11)} น.`);
  return `${khunName(booking.contact_name)} เริ่ม ${start} (${booking.booking_code})`;
}

export function eventText(event: VisitEvent): string {
  const at = Date.parse(event.at);
  const time = (iso: string | undefined) => (iso === undefined ? undefined : timeText(iso, at));
  const money = (satang: number | undefined) => (satang === undefined ? undefined : formatBaht(satang));
  const join = (parts: Array<string | undefined>, separator: string) => parts.filter(Boolean).join(separator);
  const oldEnd = time(event.old_values.ends_at);
  const newEnd = time(event.new_values.ends_at);

  switch (event.type) {
    case "OPENED":
      return join(["เปิดห้อง", newEnd && `ถึง ${newEnd}`], " ");
    case "BILL_CHANGED": {
      const amounts = join([money(event.old_values.bill_total_satang), money(event.new_values.bill_total_satang)], " → ");
      return join([join(["ยอดบิล", amounts], " "), newEnd && `หมดเวลา ${newEnd}`], " · ");
    }
    case "END_CHANGED":
      return join(["แก้เวลาหมด", join([oldEnd, newEnd], " → ")], " ");
    case "EXTENSION_STOPPED":
      return newEnd ? `ต่อเวลาถึง ${newEnd} ไม่ได้ ติดวันที่ปิดรับ` : "ต่อเวลาไม่ได้ ติดวันที่ปิดรับ";
    case "CLOSED":
      return "ปิดบิล";
  }
}

/** Whole minutes past the booked start, or 0 while under 30. */
export function lateMinutes(startsAt: string, nowMs: number): number {
  const minutes = Math.floor((nowMs - Date.parse(startsAt)) / MINUTE_MS);
  return minutes >= LATE_AFTER_MINUTES ? minutes : 0;
}

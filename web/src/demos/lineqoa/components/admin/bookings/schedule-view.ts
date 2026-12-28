/**
 * Pure display logic for the staff schedule screen.
 * It only guides staff: the server re-checks every state and time.
 */

import { BOOKING_STATUS_LABEL, bookingDateText } from "./booking-slip-view.ts";
import { lateMinutes, toBangkokInput } from "./visit-view.ts";
import type { BookingStatus } from "../../../lib/bookings/types.ts";
import type { NotificationNotice } from "../../../lib/notification-settings/types.ts";
import { scheduleRange, type ScheduleItem } from "../../../lib/schedule/types.ts";
import { addDays } from "../../../lib/time/bangkok.ts";
import { keepUnits } from "../../../lib/time/format.ts";

const DAY_MS = 24 * 60 * 60_000;
const MIN_BAR_PERCENT = 2;

export type ItemState = BookingStatus | "IN_USE" | "FINISHED";

export function itemState(item: ScheduleItem): ItemState {
  if (item.visit) return item.visit.closed_at === null ? "IN_USE" : "FINISHED";
  // Without a visit there is always a booking.
  return item.booking?.status ?? "FINISHED";
}

export const ITEM_STATE_LABEL: Record<ItemState, string> = {
  ...BOOKING_STATUS_LABEL,
  IN_USE: "กำลังใช้ห้อง",
  FINISHED: "ปิดบิลแล้ว",
};

/** A confirmed booking, not yet used, that no staff member has acknowledged in LINE. */
export function awaitsAcknowledgement(item: ScheduleItem): boolean {
  return !item.visit && item.booking?.status === "CONFIRMED" && item.booking.acknowledged_by_name === null;
}

/** The state as shown on the schedule, with the LINE acknowledgement of a confirmed booking. */
export function itemStatusText(item: ScheduleItem): string {
  const state = itemState(item);
  const label = ITEM_STATE_LABEL[state];
  if (awaitsAcknowledgement(item)) return `${label} · รอรับทราบ`;
  if (state === "CONFIRMED" && item.booking && item.booking.acknowledged_by_name !== null) return `${label} · รับทราบแล้ว`;
  return label;
}

/** The colour of the state: amber where staff must act, blue while a slip waits for its check, grey once it is over. */
export function itemStatusClass(item: ScheduleItem): string {
  if (awaitsAcknowledgement(item) || (item.booking?.slip_is_late && item.booking.awaiting_review)) return "text-warning";
  switch (itemState(item)) {
    case "PENDING_VERIFY":
      return "text-info";
    case "CONFIRMED":
    case "IN_USE":
    case "PENDING_PAYMENT":
      return "text-foreground";
    default:
      return "text-muted-foreground";
  }
}

/** A test message is resent from the notification settings, not from a booking. */
export function canResendNotice(notice: NotificationNotice): boolean {
  // STATE_CHANGED means the booking has moved on, so a resend would only be skipped again.
  return (
    (notice.status === "FAILED" || notice.status === "SKIPPED") &&
    notice.event_type !== "TEST" &&
    notice.error !== "STATE_CHANGED"
  );
}

export type ScheduleFilter = "active" | "waiting" | "confirmed" | "ended";

export const SCHEDULE_FILTERS: ReadonlyArray<{ value: ScheduleFilter; label: string }> = [
  { value: "active", label: "ที่ใช้ห้อง" },
  { value: "waiting", label: "รอโอน/รอตรวจ" },
  { value: "confirmed", label: "ยืนยันแล้ว" },
  { value: "ended", label: "ยกเลิก/ปฏิเสธ/หมดเวลา" },
];

const FILTER_STATES: Record<ScheduleFilter, readonly ItemState[]> = {
  active: ["PENDING_PAYMENT", "PENDING_VERIFY", "CONFIRMED", "IN_USE", "FINISHED", "NO_SHOW"],
  waiting: ["PENDING_PAYMENT", "PENDING_VERIFY"],
  confirmed: ["CONFIRMED", "IN_USE", "FINISHED"],
  ended: ["CANCELLED", "REJECTED", "EXPIRED"],
};

export function matchesFilter(item: ScheduleItem, filter: ScheduleFilter): boolean {
  if (filter === "waiting" && item.booking?.awaiting_review) return true;
  return FILTER_STATES[filter].includes(itemState(item));
}

/** Confirmed bookings (used or not) booked to start on the days `from` to `to`. */
export function daySummary(
  items: ScheduleItem[],
  from: string,
  to: string,
): { count: number; totalSatang: number; unacknowledged: number } {
  const { start, end } = scheduleRange(from, to);
  let count = 0;
  let totalSatang = 0;
  let unacknowledged = 0;
  for (const item of items) {
    const { booking } = item;
    if (booking?.status !== "CONFIRMED") continue;
    const startsAt = Date.parse(booking.starts_at);
    if (startsAt < start.getTime() || startsAt >= end.getTime()) continue;
    count += 1;
    totalSatang += booking.total_satang;
    if (awaitsAcknowledgement(item)) unacknowledged += 1;
  }
  return { count, totalSatang, unacknowledged };
}

/** Position of an instant within a Bangkok day, in percent; outside the day it is below 0 or above 100. */
export function dayPercent(instantMs: number, day: string): number {
  return ((instantMs - scheduleRange(day, day).start.getTime()) / DAY_MS) * 100;
}

/**
 * The hour a day's timetable opens at, on an even hour line: an hour before `nowMs`, or earlier for a room in use
 * since before then, but never so early that `nowMs` drops out of sight. Without `nowMs`, the first booking.
 */
export function openingHour(items: ScheduleItem[], day: string, nowMs: number | null): number {
  const hourOf = (instantMs: number) => (dayPercent(instantMs, day) / 100) * 24;
  const shown = itemsOnDay(items, day);
  let hour = 0;
  if (nowMs !== null) {
    const running = shown.filter((item) => Date.parse(item.starts_at) <= nowMs && Date.parse(item.ends_at) > nowMs);
    const now = hourOf(nowMs);
    hour = Math.max(now - 8, Math.min(now - 1, ...running.map((item) => hourOf(Date.parse(item.starts_at)))));
  } else if (shown.length > 0) hour = Math.min(...shown.map((item) => hourOf(Date.parse(item.starts_at))));
  return Math.floor(Math.max(0, hour) / 2) * 2;
}

/** Start and length of a bar in percent of the day, clipped to it. */
export function barPosition(item: ScheduleItem, day: string): { start: number; length: number } {
  const clip = (percent: number) => Math.min(100, Math.max(0, percent));
  const start = clip(dayPercent(Date.parse(item.starts_at), day));
  const end = clip(dayPercent(Date.parse(item.ends_at), day));
  const length = Math.max(MIN_BAR_PERCENT, end - start);
  return { start: Math.min(start, 100 - length), length };
}

export function byStart(a: ScheduleItem, b: ScheduleItem): number {
  return Date.parse(a.starts_at) - Date.parse(b.starts_at);
}

/** A lane number for each item, in the order given, so that bars overlapping in time never share one. `minMs` is the time the shortest bar takes up. */
export function assignLanes(items: ScheduleItem[], minMs = 0): number[] {
  const lanes = new Array<number>(items.length).fill(0);
  const laneEnds: number[] = [];
  const order = items.map((item, index) => ({ item, index })).sort((a, b) => byStart(a.item, b.item));
  for (const { item, index } of order) {
    const start = Date.parse(item.starts_at);
    const free = laneEnds.findIndex((end) => end <= start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = Math.max(Date.parse(item.ends_at), start + minMs);
    lanes[index] = lane;
  }
  return lanes;
}

export function itemsOnDay(items: ScheduleItem[], day: string): ScheduleItem[] {
  const range = scheduleRange(day, day);
  const dayStart = range.start.getTime();
  const dayEnd = range.end.getTime();
  return items.filter((item) => {
    const start = Date.parse(item.starts_at);
    // The second test keeps a zero-length item at 00:00 on its day.
    return start < dayEnd && (Date.parse(item.ends_at) > dayStart || start >= dayStart);
  });
}

export function canCancel(item: ScheduleItem): boolean {
  const status = item.booking?.status;
  return !item.visit && (status === "PENDING_PAYMENT" || status === "PENDING_VERIFY" || status === "CONFIRMED");
}

export function canMarkNoShow(item: ScheduleItem, nowMs: number): boolean {
  const booking = item.booking;
  return !item.visit && booking?.status === "CONFIRMED" && lateMinutes(booking.starts_at, nowMs) > 0;
}

/** The Monday of the week that holds `day`. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function dayText(day: string): string {
  return bookingDateText(`${day}T12:00:00+07:00`);
}

export function itemKey(item: ScheduleItem): string {
  return item.booking?.id ?? item.visit?.id ?? "";
}

export function itemTitle(item: ScheduleItem): string {
  return item.booking?.contact_name ?? "ลูกค้าหน้าร้าน";
}

/** Time range as seen from `day`: a side on another day carries its date; an end at midnight reads 24:00. */
export function itemTimeText(item: ScheduleItem, day: string): string {
  const [startDay, startTime] = toBangkokInput(item.starts_at).split("T");
  let [endDay, endTime] = toBangkokInput(item.ends_at).split("T");
  if (endTime === "00:00" && Date.parse(item.ends_at) > Date.parse(item.starts_at)) {
    endDay = addDays(endDay, -1);
    endTime = "24:00";
  }
  // Two sides with a date may part between them; the hours of one day never do.
  if (endDay === day) return keepUnits(`${startDay === day ? "" : `${dayText(startDay)} `}${startTime}–${endTime}`);
  const side = (date: string, time: string) => (date === day ? time : `${dayText(date)} ${time}`.replaceAll(" ", "\u00a0"));
  return `${side(startDay, startTime)}–${side(endDay, endTime)}`;
}

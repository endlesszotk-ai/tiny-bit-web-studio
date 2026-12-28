/**
 * Display logic for the customer booking pages. Pure: the clock is passed in and
 * calendar days are Bangkok "YYYY-MM-DD". The server still decides everything.
 */

import { pick, type Language } from "../i18n/language.ts";
import { addDays, bangkokDate, bangkokInstant, isCalendarDate } from "../time/bangkok.ts";
import { keepUnits } from "../time/format.ts";

import type { BookingStatus, ClosedRoomDay, CustomerBooking, CustomerVisit, Room } from "./types.ts";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const BLOCK_HOURS = 2;
const MIN_NOTICE_MS = HOUR_MS;
const MAX_AHEAD_DAYS = 30;

/** Today and every day that can still be booked after it. */
export function bookingDates(nowMs: number): string[] {
  const today = bangkokDate(new Date(nowMs));
  return Array.from({ length: MAX_AHEAD_DAYS + 1 }, (_, offset) => addDays(today, offset));
}

export function hourState(date: string, hour: number, nowMs: number): "ok" | "too_soon" | "too_far" {
  const start = bangkokInstant(date, hour).getTime();
  if (start < nowMs + MIN_NOTICE_MS) return "too_soon";
  return start > nowMs + MAX_AHEAD_DAYS * DAY_MS ? "too_far" : "ok";
}

export function bookingPriceSatang(room: Pick<Room, "first_block_satang" | "next_block_satang">, blocks: number): number {
  return room.first_block_satang + (blocks - 1) * room.next_block_satang;
}

/** The days a booking occupies; ending exactly at midnight does not touch the next day. */
export function touchedDays(date: string, hour: number, blocks: number): string[] {
  const end = bangkokInstant(date, hour).getTime() + blocks * BLOCK_HOURS * HOUR_MS;
  const last = bangkokDate(new Date(end - 1));
  const days = [date];
  while (days[days.length - 1] < last) days.push(addDays(days[days.length - 1], 1));
  return days;
}

export function isRoomClosedOn(closed: ClosedRoomDay[], roomId: string, day: string): boolean {
  return closed.some((entry) => entry.room_id === roomId && entry.day === day);
}

export type Selection = { room: string; date: string; hour: number; blocks: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGITS = /^\d{1,2}$/;

export function selectionQuery(s: Selection): string {
  return new URLSearchParams({ room: s.room, date: s.date, hour: String(s.hour), blocks: String(s.blocks) }).toString();
}

function wholeNumber(value: string | null, min: number, max: number): number | null {
  if (value === null || !DIGITS.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

export function parseSelection(params: URLSearchParams): Selection | null {
  const room = params.get("room");
  const date = params.get("date");
  const hour = wholeNumber(params.get("hour"), 0, 23);
  const blocks = wholeNumber(params.get("blocks"), 1, 4);
  if (room === null || !UUID.test(room) || date === null || !isCalendarDate(date)) return null;
  if (hour === null || blocks === null) return null;
  return { room, date, hour, blocks };
}

/** A calendar day has no time zone, so it is formatted as midnight UTC. */
function formatDay(date: string, lang: Language, options: Intl.DateTimeFormatOptions): string {
  const locale = pick(lang, "th-TH-u-ca-buddhist", "en-GB-u-ca-gregory");
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export function dateParts(date: string, lang: Language): { weekday: string; day: string; month: string } {
  return {
    weekday: formatDay(date, lang, { weekday: "short" }),
    day: formatDay(date, lang, { day: "numeric" }),
    month: formatDay(date, lang, { month: "long", year: "numeric" }),
  };
}

export function dateText(date: string, lang: Language): string {
  return keepUnits(formatDay(date, lang, { weekday: "short", day: "numeric", month: "short", year: "numeric" }));
}

export function shortMonth(date: string, lang: Language): string {
  return formatDay(date, lang, { month: "short" });
}

/** Empty cells before this day in a calendar whose weeks start on Monday. */
export function calendarBlanks(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The start hours in four parts of 6 hours each; labels are [Thai, English]. */
export const DAY_PARTS: readonly { from: number; label: readonly [string, string] }[] = [
  { from: 0, label: ["ดึก", "Night"] },
  { from: 6, label: ["เช้า", "Morning"] },
  { from: 12, label: ["บ่าย", "Afternoon"] },
  { from: 18, label: ["ค่ำ", "Evening"] },
];

const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function clockText(iso: string): string {
  return CLOCK.format(new Date(iso));
}

/** An end at exactly midnight after the start day reads "24:00" and counts as the same day. `endDay` is the day `end` is read on. */
export function bandTimes(startsAt: string, endsAt: string): { start: string; end: string; daysLater: number; endDay: string } {
  const startDay = bangkokDate(new Date(startsAt));
  const endDay = bangkokDate(new Date(endsAt));
  const start = clockText(startsAt);
  const end = clockText(endsAt);
  if (end === "00:00" && endDay === addDays(startDay, 1)) return { start, end: "24:00", daysLater: 0, endDay: startDay };
  return { start, end, daysLater: (Date.parse(endDay) - Date.parse(startDay)) / DAY_MS, endDay };
}

export function bookingTimeText(startsAt: string, endsAt: string): string {
  const { start, end, daysLater } = bandTimes(startsAt, endsAt);
  return daysLater > 0 ? `${start}–${end} (+${daysLater})` : `${start}–${end}`;
}

export function hoursText(blocks: number, lang: Language): string {
  const hours = blocks * BLOCK_HOURS;
  return keepUnits(pick(lang, `${hours} ชม.`, `${hours} hours`));
}

/** Staff type the capacity in Thai, e.g. "10–12 คน"; any other wording is shown as typed. */
export function capacityText(label: string, lang: Language): string {
  return lang === "en" ? label.replace(/\s*คน$/, " people") : label;
}

export type CustomerState = BookingStatus | "LATE_REVIEW" | "IN_USE" | "FINISHED";

/** The room visit, once there is one, says more than the booking status. */
export function customerState(b: CustomerBooking): CustomerState {
  if (b.visit) return b.visit.closed_at === null ? "IN_USE" : "FINISHED";
  return b.status === "EXPIRED" && b.awaiting_review ? "LATE_REVIEW" : b.status;
}

export const STATE_LABEL: Record<CustomerState, readonly [string, string]> = {
  PENDING_PAYMENT: ["รอชำระเงิน", "Awaiting payment"],
  PENDING_VERIFY: ["รอตรวจสอบสลิป", "Checking slip"],
  LATE_REVIEW: ["รอตรวจสลิปที่ส่งช้า", "Checking late slip"],
  CONFIRMED: ["ยืนยันแล้ว", "Confirmed"],
  IN_USE: ["กำลังใช้ห้อง", "In use"],
  FINISHED: ["ใช้บริการแล้ว", "Completed"],
  REJECTED: ["ไม่ผ่านการตรวจสอบ", "Not accepted"],
  CANCELLED: ["ยกเลิกแล้ว", "Cancelled"],
  EXPIRED: ["หมดเวลาชำระเงิน", "Payment time expired"],
  NO_SHOW: ["ไม่ได้มาใช้ห้อง", "No-show"],
};

export const STATE_TONE: Record<CustomerState, "amber" | "blue" | "green" | "red" | "grey"> = {
  PENDING_PAYMENT: "amber",
  PENDING_VERIFY: "blue",
  LATE_REVIEW: "blue",
  CONFIRMED: "green",
  IN_USE: "green",
  FINISHED: "grey",
  REJECTED: "red",
  CANCELLED: "grey",
  EXPIRED: "grey",
  NO_SHOW: "grey",
};

function isUpcoming(booking: CustomerBooking, nowMs: number): boolean {
  const state = customerState(booking);
  if (state === "CONFIRMED") return Date.parse(booking.ends_at) >= nowMs;
  return state === "IN_USE" || state === "PENDING_PAYMENT" || state === "PENDING_VERIFY" || state === "LATE_REVIEW";
}

export function splitBookings(bookings: CustomerBooking[], nowMs: number): { upcoming: CustomerBooking[]; history: CustomerBooking[] } {
  const startMs = (b: CustomerBooking) => Date.parse(b.starts_at);
  const inUseRank = (b: CustomerBooking) => (customerState(b) === "IN_USE" ? 0 : 1);
  return {
    upcoming: bookings.filter((b) => isUpcoming(b, nowMs)).sort((a, b) => inUseRank(a) - inUseRank(b) || startMs(a) - startMs(b)),
    history: bookings.filter((b) => !isUpcoming(b, nowMs)).sort((a, b) => startMs(b) - startMs(a)),
  };
}

/** How much more on the bill gives 2 more hours; null when nothing may be promised. */
export function moreToOrderSatang(visit: CustomerVisit): number | null {
  return visit.next_step_satang === null ? null : visit.next_step_satang - visit.bill_total_satang;
}

const LIFF_PATH = /^\/(?:my-bookings|book\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/pay)$/;

/**
 * LINE may open the home page with `?liff.state=<path>`. Only the listed in-app
 * paths are followed, so the parameter cannot redirect anywhere else.
 */
export function liffStatePath(search: string): string | null {
  const path = new URLSearchParams(search).get("liff.state")?.split(/[?#]/)[0];
  return path !== undefined && LIFF_PATH.test(path) ? path : null;
}

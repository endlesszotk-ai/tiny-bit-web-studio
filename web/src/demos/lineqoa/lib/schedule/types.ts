/** Staff room schedule: bookings and visits over a few days, and the changes staff make from it. */

import type { BookingStatus } from "../bookings/types.ts";
import type { NotificationNotice } from "../notification-settings/types.ts";
import { addDays, bangkokInstant } from "../time/bangkok.ts";

export type ScheduleErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "STATE"
  | "HAS_VISIT"
  | "TOO_EARLY"
  | "NOT_CLOSED"
  | "IN_USE";

export class ScheduleError extends Error {
  readonly code: ScheduleErrorCode;
  constructor(code: ScheduleErrorCode) {
    super(code);
    this.name = "ScheduleError";
    this.code = code;
  }
}

export type ScheduleBooking = {
  id: string;
  booking_code: string;
  status: BookingStatus;
  starts_at: string;
  ends_at: string;
  blocks: number;
  total_satang: number;
  received_amount_satang: number | null;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
  /** Set only while the booking is PENDING_PAYMENT. */
  hold_expires_at: string | null;
  has_slip: boolean;
  slip_is_late: boolean;
  awaiting_review: boolean;
  /** Why the booking was cancelled or rejected. */
  end_reason: string | null;
  /** The staff member who acknowledged the booking in LINE. */
  acknowledged_by_name: string | null;
  acknowledged_at: string | null;
  /** Every LINE message about the booking, oldest first. */
  line_notices: NotificationNotice[];
};

export type ScheduleVisit = {
  id: string;
  started_at: string;
  ends_at: string;
  closed_at: string | null;
  bill_total_satang: number;
};

/** One bar of the timeline. At least one of `booking` and `visit` is set; no booking means a walk-in. */
export type ScheduleItem = {
  room_id: string;
  /** The time the timeline draws: the visit's real time when it is in the range, else the booked time. */
  starts_at: string;
  ends_at: string;
  booking: ScheduleBooking | null;
  visit: ScheduleVisit | null;
};

export type ScheduleClosedDay = { room_id: string; day: string; can_reopen: boolean; booking_code: string | null };

export type ScheduleRoom = {
  id: string;
  name: string;
  capacity_label: string;
  color_hex: string;
  is_active: boolean;
};

export type Schedule = {
  from: string;
  to: string;
  rooms: ScheduleRoom[];
  items: ScheduleItem[];
  closed_days: ScheduleClosedDay[];
  server_time: string;
};

/** A booking as stored, before the values that depend on its status are worked out. */
export type StoredScheduleBooking = Omit<ScheduleBooking, "hold_expires_at" | "awaiting_review" | "end_reason"> & {
  room_id: string;
  hold_expires_at: string;
  reviewed_at: string | null;
  cancel_reason: string | null;
  reject_reason: string | null;
};

export type ScheduleData = {
  rooms: ScheduleRoom[];
  /** Bookings whose booked time is in the range, in every status. */
  bookings: Array<{ booking: StoredScheduleBooking; visit: ScheduleVisit | null }>;
  /** Visits that may have run in the range. */
  visits: Array<{ room_id: string; visit: ScheduleVisit; booking: StoredScheduleBooking | null }>;
  closed_days: Array<{
    room_id: string;
    day: string;
    booking_code: string | null;
    /** Null for a day owned by a walk-in visit. */
    booking_status: BookingStatus | null;
    /** The bill of the day's owner (the visit, or the booking's visit) is closed. */
    visit_closed: boolean;
  }>;
  /** Every open visit, whatever the range. */
  open_visits: Array<{ room_id: string; started_at: string; ends_at: string }>;
};

export type ScheduleDatabase = {
  readSchedule(from: string, to: string): Promise<ScheduleData>;
  cancelBooking(actorId: string, bookingId: string, reason: string): Promise<void>;
  markNoShow(actorId: string, bookingId: string): Promise<void>;
  reopenDay(actorId: string, roomId: string, day: string): Promise<void>;
};

/** The instants covered by the Bangkok days `from` to `to`, both included; `end` is excluded. */
export function scheduleRange(from: string, to: string): { start: Date; end: Date } {
  return { start: bangkokInstant(from, 0), end: bangkokInstant(addDays(to, 1), 0) };
}

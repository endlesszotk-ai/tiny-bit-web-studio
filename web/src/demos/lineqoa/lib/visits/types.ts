/** Staff room visits: open, bill, end time and close. Money is integer satang. */

import type { RoomSize } from "../bookings/types.ts";

import type { VisitTerms } from "./time.ts";

export type VisitErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "BOOKING_STATE"
  | "ALREADY_OPENED"
  | "ROOM_CLOSED"
  | "ROOM_BUSY"
  | "DAY_TAKEN"
  | "END_TIME_REQUIRED"
  | "VISIT_CLOSED"
  | "STALE";

export class VisitError extends Error {
  readonly code: VisitErrorCode;
  constructor(code: VisitErrorCode) {
    super(code);
    this.name = "VisitError";
    this.code = code;
  }
}

export type VisitEvent = {
  id: number;
  type: "OPENED" | "BILL_CHANGED" | "END_CHANGED" | "EXTENSION_STOPPED" | "CLOSED";
  at: string;
  old_values: { bill_total_satang?: number; ends_at?: string };
  new_values: { bill_total_satang?: number; ends_at?: string };
};

/** An open visit as stored. `updated_at` is the optimistic-lock stamp: pass it back unchanged. */
export type StoredVisit = VisitTerms & {
  id: string;
  room_id: string;
  room_name: string;
  booking_id: string | null;
  bill_total_satang: number;
  ends_at: string;
  end_decision_needed: boolean;
  updated_at: string;
  booking: { booking_code: string; contact_name: string; contact_phone: string } | null;
  /** Newest first. */
  events: VisitEvent[];
};

/** A confirmed booking that has not been opened yet. */
export type ReadyBooking = {
  id: string;
  booking_code: string;
  room_id: string;
  starts_at: string;
  ends_at: string;
  blocks: number;
  total_satang: number;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
};

export type ClosedDay = {
  room_id: string;
  day: string;
  booking_id: string | null;
  visit_id: string | null;
  /** Null too when that booking is over (bill closed or no-show) and only the day is still closed. */
  booking: { booking_code: string; contact_name: string; starts_at: string } | null;
};

export type VisitRoomRow = {
  id: string;
  name: string;
  size_type: RoomSize;
  capacity_label: string;
  color_hex: string;
  first_block_satang: number;
  next_block_satang: number;
  is_active: boolean;
};

export type VisitBoardData = {
  rooms: VisitRoomRow[];
  visits: StoredVisit[];
  ready: ReadyBooking[];
  closed_days: ClosedDay[];
};

export type OpenVisit = Omit<StoredVisit, "room_id" | "booking_id"> & {
  blocks: number;
  bill_ends_at: string;
  next_step_satang: number;
  minimum_satang: number;
  left_to_pay_satang: number;
};

export type VisitBoardRoom = VisitRoomRow & {
  visit: OpenVisit | null;
  ready_bookings: ReadyBooking[];
  /** The earliest closed day that is not the open visit's own. */
  next_closed_day: Omit<ClosedDay, "room_id"> | null;
};

export type VisitBoard = { rooms: VisitBoardRoom[]; server_time: string };

export type VisitsDatabase = {
  readBoard(now: Date): Promise<VisitBoardData>;
  openVisit(actorId: string, input: { booking_id: string | null; room_id: string | null; ends_at: string | null }): Promise<string>;
  setBill(actorId: string, visitId: string, billTotalSatang: number, expectedUpdatedAt: string): Promise<void>;
  setEnd(actorId: string, visitId: string, endsAt: string, expectedUpdatedAt: string): Promise<void>;
  closeVisit(actorId: string, visitId: string, expectedUpdatedAt: string): Promise<void>;
};

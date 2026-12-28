/** Customer meeting-room bookings. Money is integer satang; the server is authoritative. */

import type { VisitTerms } from "../visits/time.ts";

export type RoomSize = "LARGE" | "SMALL";

export type BookingStatus = "PENDING_PAYMENT" | "PENDING_VERIFY" | "CONFIRMED" | "REJECTED" | "CANCELLED" | "EXPIRED" | "NO_SHOW";

export type Room = {
  id: string;
  code: string;
  name: string;
  size_type: RoomSize;
  capacity_label: string;
  description: string | null;
  image_url: string | null;
  color_hex: string;
  first_block_satang: number;
  next_block_satang: number;
};

export type ClosedRoomDay = { room_id: string; day: string };

/** The customer's own view of a booking. It never carries internal identifiers or staff reasons. */
export type Booking = {
  id: string;
  booking_code: string;
  room_id: string;
  room_name: string;
  starts_at: string;
  ends_at: string;
  blocks: number;
  total_satang: number;
  status: BookingStatus;
  /** Set only while the booking is PENDING_PAYMENT. */
  hold_expires_at: string | null;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
  created_at: string;
};

export type CustomerVisit = {
  started_at: string;
  ends_at: string;
  closed_at: string | null;
  bill_total_satang: number;
  credit_satang: number;
  left_to_pay_satang: number;
  /** The bill total that gives 2 more hours; null when nothing may be promised. */
  next_step_satang: number | null;
  end_decision_needed: boolean;
};

/** A booking in the customer's own list, with the state of the room visit. */
export type CustomerBooking = Booking & {
  reject_reason: string | null;
  awaiting_review: boolean;
  visit: CustomerVisit | null;
};

export type StoredCustomerBooking = {
  booking: Booking;
  reject_reason: string | null;
  slip_is_late: boolean;
  reviewed_at: string | null;
  visit:
    | (VisitTerms & {
        bill_total_satang: number;
        ends_at: string;
        closed_at: string | null;
        end_decision_needed: boolean;
      })
    | null;
};

export type CreateBookingErrorCode =
  | "DAY_TAKEN"
  | "PRICE_CHANGED"
  | "IDEMPOTENCY_CONFLICT"
  | "TOO_MANY_UNPAID"
  | "ROOM_CLOSED"
  | "ROOM_NOT_FOUND"
  | "TOO_SOON"
  | "TOO_FAR"
  | "INVALID"
  | "CUSTOMER_ANONYMIZED";

export class CreateBookingError extends Error {
  readonly code: CreateBookingErrorCode;
  constructor(code: CreateBookingErrorCode) {
    super(code);
    this.name = "CreateBookingError";
    this.code = code;
  }
}

export type CreateBookingCall = {
  customer_id: string;
  room_id: string;
  starts_at: string;
  blocks: number;
  confirmed_total_satang: number;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
  idempotency_key: string;
  request_hash: string;
};

export type BookingsDatabase = {
  resolveCustomerProfileId(sessionSecretHash: string): Promise<string | null>;
  listActiveRooms(): Promise<Room[]>;
  readHoldMinutes(): Promise<number>;
  listClosedRoomDays(from: string, to: string): Promise<ClosedRoomDay[]>;
  /** A-PDPA: has the customer accepted this privacy notice + terms version? */
  hasAcceptedPolicy(customerId: string, version: string): Promise<boolean>;
  createBooking(call: CreateBookingCall): Promise<{ booking_id: string; replayed: boolean }>;
  getBookingForCustomer(customerId: string, bookingId: string): Promise<Booking | null>;
  listBookingsForCustomer(customerId: string): Promise<StoredCustomerBooking[]>;
  expireBookingHolds(): Promise<void>;
};

/** Booking payment: slips, staff review and OWNER refunds. Money is integer satang. */

import type { Booking, BookingStatus } from "../bookings/types.ts";
import type { ProofImageType } from "../payment-settings/image.ts";
import type { PaymentSettings } from "../payment-settings/types.ts";

export type BookingPaymentErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "STATE"
  | "TOO_LATE"
  | "IDEMPOTENCY_CONFLICT"
  | "CUSTOMER_ANONYMIZED"
  | "DAY_TAKEN"
  | "BOOKING_ENDED"
  | "AMOUNT_SHORT"
  | "EXCEEDS_RECEIVED"
  | "RECEIVED_CONFLICT"
  | "RECEIVED_REQUIRED";

export class BookingPaymentError extends Error {
  readonly code: BookingPaymentErrorCode;
  constructor(code: BookingPaymentErrorCode) {
    super(code);
    this.name = "BookingPaymentError";
    this.code = code;
  }
}

/** A customer's booking with its slip and review fields, as stored. */
export type BookingPaymentRecord = {
  booking: Booking;
  reject_reason: string | null;
  slip_uploaded_at: string | null;
  slip_is_late: boolean;
  reviewed_at: string | null;
  received_amount_satang: number | null;
};

export type SubmitSlipCall = {
  customer_id: string;
  booking_id: string;
  slip_id: string;
  storage_path: string;
  content_type: ProofImageType;
  byte_size: number;
  content_sha256: string;
  idempotency_key: string;
};

export type ReviewQueueItem = {
  id: string;
  booking_code: string;
  status: BookingStatus;
  room_name: string;
  starts_at: string;
  ends_at: string;
  total_satang: number;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
  slip_uploaded_at: string;
  slip_is_late: boolean;
};

export type BookingRefund = {
  id: string;
  amount_satang: number;
  reason: string;
  external_reference: string;
  recorded_at: string;
};

export type RefundBooking = {
  id: string;
  booking_code: string;
  status: BookingStatus;
  room_name: string;
  starts_at: string;
  total_satang: number;
  received_amount_satang: number | null;
  refunded_satang: number;
  contact_name: string;
  contact_phone: string;
  has_slip: boolean;
  slip_is_late: boolean;
  reviewed: boolean;
  refunds: BookingRefund[];
};

export type RecordRefundCall = {
  booking_id: string;
  amount_satang: number;
  reason: string;
  external_reference: string;
  received_amount_satang: number | null;
  idempotency_key: string;
  request_hash: string;
};

export type RecordedRefund = {
  refund_id: string;
  refunded_total_satang: number;
  received_amount_satang: number;
  replayed: boolean;
};

export type BookingPaymentsDatabase = {
  resolveCustomerProfileId(sessionSecretHash: string): Promise<string | null>;
  getPaymentForCustomer(customerId: string, bookingId: string): Promise<BookingPaymentRecord | null>;
  readPaymentSettings(): Promise<PaymentSettings>;
  uploadSlipObject(path: string, bytes: Uint8Array, contentType: ProofImageType): Promise<void>;
  removeSlipObject(path: string): Promise<void>;
  submitSlip(call: SubmitSlipCall): Promise<{ status: BookingStatus; is_late: boolean; replayed: boolean }>;
  listReviewQueue(): Promise<ReviewQueueItem[]>;
  readSlipImage(bookingId: string): Promise<{ bytes: Uint8Array; content_type: ProofImageType } | null>;
  confirmBooking(actorId: string, bookingId: string, receivedAmountSatang: number): Promise<void>;
  rejectBooking(actorId: string, bookingId: string, reason: string, receivedAmountSatang: number | null): Promise<void>;
  /** Bookings that may need a refund, newest first; `needsRefund` makes the final choice. */
  listRefundCandidates(): Promise<RefundBooking[]>;
  getRefundBookingByCode(bookingCode: string): Promise<RefundBooking | null>;
  recordRefund(actorId: string, call: RecordRefundCall): Promise<RecordedRefund>;
};

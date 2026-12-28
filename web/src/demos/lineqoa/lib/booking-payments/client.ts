import { describeAdminFailure, request, type ApiFailure } from "../admin-api/client.ts";
import { demoSlipDataUrl } from "../demo-server/runtime.ts";

import type { RecordedRefund, RefundBooking, RecordRefundCall, ReviewQueueItem } from "./types.ts";

/** Browser client for the staff booking-payment APIs. The server decides everything. */

const id = encodeURIComponent;

export const fetchBookingReview = () => request<{ bookings: ReviewQueueItem[] }>("/api/admin/bookings/review");

/** DEMO CHANGE: Drawn SVG slip data URL instead of a server route. */
export const bookingSlipUrl = (bookingId: string) => demoSlipDataUrl(bookingId);

export const confirmBooking = (bookingId: string, input: { received_amount_satang: number }) =>
  request<{ status: string }>(`/api/admin/bookings/${id(bookingId)}/confirm`, { method: "POST", body: JSON.stringify(input) });

/** A null amount means it is unknown, 0 that no money was found. */
export const rejectBooking = (bookingId: string, input: { reason: string; received_amount_satang: number | null }) =>
  request<{ status: string }>(`/api/admin/bookings/${id(bookingId)}/reject`, { method: "POST", body: JSON.stringify(input) });

/** Without a code: the bookings that probably need a refund. */
export const fetchBookingRefunds = (code?: string) =>
  request<{ bookings: RefundBooking[] }>(`/api/admin/bookings/refunds${code === undefined ? "" : `?code=${id(code)}`}`);

export type BookingRefundInput = Omit<RecordRefundCall, "booking_id" | "request_hash">;

export const recordBookingRefund = (bookingId: string, body: BookingRefundInput) =>
  request<RecordedRefund>(`/api/admin/bookings/${id(bookingId)}/refunds`, { method: "POST", body: JSON.stringify(body) });

/** Booking-payment wording first; shared Admin wording otherwise. */
export function describeBookingPaymentFailure(failure: ApiFailure): string {
  switch (failure.code) {
    case "INVALID_STATE":
      return "รายการนี้เปลี่ยนสถานะไปแล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "DAY_TAKEN":
      return "ห้องนี้มีการจองอื่นในวันนั้นแล้ว ยืนยันไม่ได้ ให้ปฏิเสธและแจ้งเจ้าของร้านคืนเงิน";
    case "BOOKING_ENDED":
      return "เวลาที่จองผ่านไปแล้ว ยืนยันไม่ได้ ให้ปฏิเสธและแจ้งเจ้าของร้านคืนเงิน";
    case "AMOUNT_SHORT":
      return "ยอดที่ได้รับน้อยกว่าราคาจอง ยืนยันไม่ได้ ให้ปฏิเสธพร้อมระบุยอดที่ได้รับ";
    case "EXCEEDS_RECEIVED":
      return "ยอดคืนรวมเกินยอดที่ได้รับจริง";
    case "RECEIVED_CONFLICT":
      return "ยอดที่ได้รับไม่ตรงกับที่บันทึกไว้แล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "RECEIVED_REQUIRED":
      return "กรุณากรอกยอดที่ได้รับจริงก่อน";
    case "IDEMPOTENCY_CONFLICT":
      return "รายการนี้ถูกส่งไปแล้วด้วยข้อมูลอื่น กรุณาโหลดข้อมูลล่าสุด";
    default:
      return describeAdminFailure(failure);
  }
}

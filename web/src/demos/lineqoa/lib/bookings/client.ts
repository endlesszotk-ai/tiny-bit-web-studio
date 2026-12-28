/**
 * Browser client for the customer booking and booking-payment APIs. The server
 * decides availability, prices and state; `fetchFn` is injected for tests.
 */

// DEMO CHANGE: requests go to the in-browser demo server.
import { demoFetch } from "../demo-server/runtime.ts";
import { pick, type Language } from "../i18n/language.ts";

import type { Booking, BookingStatus, ClosedRoomDay, CustomerBooking, Room } from "./types.ts";

export type ApiFailure = { status: number; code: string };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };

type FetchFn = typeof fetch;

async function call<T>(fetchFn: FetchFn, path: string, init?: RequestInit): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetchFn(path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: { accept: "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    return { ok: false, error: { status: 0, code: "NETWORK" } };
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (response.ok) return { ok: true, data: body as T };
  const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
  // The hosting refuses a large body itself, with an answer that is not ours.
  const fallback = response.status === 413 ? "REQUEST_TOO_LARGE" : "UNKNOWN";
  return { ok: false, error: { status: response.status, code: typeof code === "string" ? code : fallback } };
}

/** A fresh key per attempt; a retry of the same attempt reuses it. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export const fetchRooms = (fetchFn: FetchFn = demoFetch) => call<{ rooms: Room[]; hold_minutes: number }>(fetchFn, "/api/rooms");

export const fetchAvailability = (from: string, to: string, fetchFn: FetchFn = demoFetch) =>
  call<{ from: string; to: string; closed: ClosedRoomDay[] }>(fetchFn, `/api/availability?${new URLSearchParams({ from, to })}`);

export type CreateBookingInput = {
  room_id: string;
  date: string;
  start_hour: number;
  blocks: number;
  confirmed_total_satang: number;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
};

export const createBooking = (input: CreateBookingInput, key: string, fetchFn: FetchFn = demoFetch) =>
  call<{ booking: Booking; replayed: boolean }>(fetchFn, "/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(input),
  });

export const fetchMyBookings = (fetchFn: FetchFn = demoFetch) => call<{ bookings: CustomerBooking[] }>(fetchFn, "/api/bookings/me");

export type BookingPaymentView = {
  booking: Booking;
  reject_reason: string | null;
  slip: { uploaded_at: string; is_late: boolean; reviewed: boolean } | null;
  can_submit_slip: boolean;
  late_slip_until: string | null;
  promptpay: { id_display: string; account_name: string; qr_payload: string } | null;
  /** A test copy: the QR above cannot be paid. */
  test_mode: boolean;
  server_time: string;
};

export const fetchBookingPayment = (id: string, fetchFn: FetchFn = demoFetch) =>
  call<BookingPaymentView>(fetchFn, `/api/bookings/${encodeURIComponent(id)}/payment`);

export function sendSlip(
  id: string,
  file: File,
  key: string,
  fetchFn: FetchFn = demoFetch,
): Promise<ApiResult<{ status: BookingStatus; is_late: boolean; replayed: boolean }>> {
  const form = new FormData();
  form.append("file", file);
  // No content-type: the browser adds the multipart boundary itself.
  return call(fetchFn, `/api/bookings/${encodeURIComponent(id)}/slip`, {
    method: "POST",
    headers: { "idempotency-key": key },
    body: form,
  });
}

const ERROR_TEXT: Record<string, readonly [string, string]> = {
  NETWORK: ["เชื่อมต่ออินเทอร์เน็ตไม่ได้ กรุณาลองใหม่", "No connection. Please try again."],
  UNAUTHENTICATED: ["หมดเวลาเข้าสู่ระบบ กรุณาโหลดหน้านี้ใหม่", "Your sign-in has expired. Please reload this page."],
  DAY_TAKEN: ["ห้องนี้ถูกจองในวันนั้นแล้ว กรุณาเลือกวันหรือห้องใหม่", "This room is already booked on that day. Please choose another day or room."],
  PRICE_CHANGED: ["ราคามีการเปลี่ยนแปลง กรุณาตรวจยอดใหม่แล้วยืนยันอีกครั้ง", "The price has changed. Please check the new total and confirm again."],
  TOO_MANY_UNPAID: [
    "คุณมีการจองที่ยังไม่ได้ชำระเงิน กรุณาชำระก่อน หรือรอให้หมดเวลา",
    "You have an unpaid booking. Please pay for it first, or wait until it expires.",
  ],
  ROOM_CLOSED: ["ห้องนี้ปิดรับจองชั่วคราว กรุณาเลือกห้องอื่น", "This room is not taking bookings now. Please choose another room."],
  TOO_SOON: ["ต้องจองล่วงหน้าอย่างน้อย 1 ชั่วโมง กรุณาเลือกเวลาใหม่", "Bookings must be made at least 1 hour ahead. Please choose another time."],
  TOO_FAR: ["จองล่วงหน้าได้ไม่เกิน 30 วัน กรุณาเลือกวันใหม่", "Bookings can be made up to 30 days ahead. Please choose another day."],
  POLICY_NOT_ACCEPTED: ["กรุณารับทราบนโยบายความเป็นส่วนตัวและเงื่อนไขก่อนจอง", "Please accept the privacy notice and terms before booking."],
  VALIDATION_FAILED: ["ข้อมูลไม่ถูกต้อง กรุณาตรวจอีกครั้ง", "Some details are not valid. Please check them."],
  NOT_FOUND: ["ไม่พบรายการนี้", "This item was not found."],
  REQUEST_TOO_LARGE: [
    "รูปนี้ใหญ่เกินไป กรุณาแคปหน้าจอสลิปแล้วเลือกรูปนั้นแทน",
    "This image is too large. Please take a screenshot of the slip and choose that instead.",
  ],
  SLIP_UNREADABLE: [
    "เปิดรูปนี้ไม่ได้ กรุณาแคปหน้าจอสลิปแล้วเลือกรูปนั้นแทน",
    "This image cannot be opened. Please take a screenshot of the slip and choose that instead.",
  ],
  UNSUPPORTED_MEDIA_TYPE: ["รองรับเฉพาะรูป JPG, PNG หรือ WebP", "Only JPG, PNG or WebP images are accepted."],
  SLIP_NOT_EXPECTED: ["การจองนี้ไม่ได้รอสลิปแล้ว", "This booking is no longer waiting for a slip."],
  SLIP_TOO_LATE: ["หมดเวลาส่งสลิปแล้ว กรุณาติดต่อร้านทางแชท LINE", "The time to send a slip has passed. Please contact the shop in the LINE chat."],
};

const FALLBACK_ERROR_TEXT = ["ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "Something went wrong. Please try again."] as const;

export function describeBookingError(error: ApiFailure, lang: Language): string {
  const [th, en] = ERROR_TEXT[error.code] ?? FALLBACK_ERROR_TEXT;
  return pick(lang, th, en);
}

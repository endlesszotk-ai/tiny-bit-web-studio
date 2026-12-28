import { describeAdminFailure, request, type ApiFailure } from "../admin-api/client.ts";

import type { Schedule } from "./types.ts";

/** Browser client for the staff schedule APIs. The server decides everything. */

const bookingPath = (bookingId: string, action: string) => `/api/admin/bookings/${encodeURIComponent(bookingId)}/${action}`;

const post = (path: string, body?: unknown) =>
  request<{ ok: true }>(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export const fetchSchedule = (from: string, to: string) =>
  request<Schedule>(`/api/admin/schedule?${new URLSearchParams({ from, to })}`);

export const cancelBooking = (bookingId: string, reason: string) => post(bookingPath(bookingId, "cancel"), { reason });

export const markNoShow = (bookingId: string) => post(bookingPath(bookingId, "no-show"));

export const reopenRoomDay = (roomId: string, day: string) =>
  post(`/api/admin/rooms/${encodeURIComponent(roomId)}/reopen-day`, { day });

/** Schedule wording first; shared Admin wording otherwise. */
export function describeScheduleFailure(failure: ApiFailure): string {
  switch (failure.code) {
    case "INVALID_STATE":
      return "การจองนี้เปลี่ยนสถานะไปแล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "ALREADY_OPENED":
      return "การจองนี้เปิดห้องไปแล้ว ให้จัดการที่หน้าห้องที่ใช้งาน";
    case "TOO_EARLY":
      return "ยังไม่ถึง 30 นาทีหลังเวลานัด บันทึกว่าไม่มาไม่ได้";
    case "NOT_CLOSED":
      return "วันนี้ห้องเปิดรับจองอยู่แล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "DAY_IN_USE":
      return "ยังเปิดรับจองไม่ได้ ต้องปิดบิลหรือบันทึกว่าลูกค้าไม่มาก่อน";
    case "VALIDATION_FAILED":
      return "ข้อมูลไม่ถูกต้อง กรุณาตรวจอีกครั้ง";
    default:
      return describeAdminFailure(failure);
  }
}

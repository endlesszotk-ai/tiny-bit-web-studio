import { describeAdminFailure, request, type ApiFailure } from "../admin-api/client.ts";

import type { NewRecipient, NotificationLog, RecipientList, RecipientUpdate, SendResult } from "./types.ts";

/** Browser client for the notification APIs. The server decides everything. */

const RECIPIENTS = "/api/admin/notification-recipients";
const LOGS = "/api/admin/notification-logs";

export const fetchRecipients = (search = "") =>
  request<RecipientList>(search ? `${RECIPIENTS}?q=${encodeURIComponent(search)}` : RECIPIENTS);

export const addRecipient = (recipient: NewRecipient) =>
  request<{ id: string }>(RECIPIENTS, { method: "POST", body: JSON.stringify(recipient) });

export const updateRecipient = (recipientId: string, update: RecipientUpdate) =>
  request<{ ok: true }>(`${RECIPIENTS}/${encodeURIComponent(recipientId)}`, {
    method: "PATCH",
    body: JSON.stringify(update),
  });

export const sendTestNotification = (recipientId: string) =>
  request<SendResult>(`${RECIPIENTS}/${encodeURIComponent(recipientId)}/test`, { method: "POST" });

export const fetchNotificationLogs = () => request<{ logs: NotificationLog[] }>(LOGS);

export const resendNotification = (logId: string) =>
  request<SendResult>(`${LOGS}/${encodeURIComponent(logId)}/resend`, { method: "POST" });

/** Notification wording first; shared Admin wording otherwise. */
export function describeNotificationFailure(failure: ApiFailure): string {
  switch (failure.code) {
    case "ALREADY_EXISTS":
      return "มีผู้รับนี้อยู่แล้ว";
    case "STALE_UPDATE":
      return "มีคนแก้ไขไปก่อนแล้ว กรุณาตรวจข้อมูลล่าสุดแล้วทำอีกครั้ง";
    case "INVALID_STATE":
      return "ข้อความนี้ส่งซ้ำไม่ได้แล้ว กรุณาโหลดใหม่";
    case "LINE_NOT_CONFIGURED":
      return "ยังไม่ได้เชื่อมต่อ LINE ของร้าน";
    case "NOT_FOUND":
      return "ไม่พบรายการนี้ กรุณาโหลดใหม่";
    case "VALIDATION_FAILED":
      return "ข้อมูลไม่ถูกต้อง กรุณาตรวจอีกครั้ง";
    default:
      return describeAdminFailure(failure);
  }
}

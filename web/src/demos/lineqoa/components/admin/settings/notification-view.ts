/** Thai labels and messages of the LINE notification screen. */

import type {
  NotificationEvent,
  NotificationLog,
  NotificationStatus,
  SendResult,
} from "../../../lib/notification-settings/types.ts";

export const EVENT_LABEL: Record<NotificationEvent, string> = {
  SLIP_SUBMITTED: "สลิปใหม่",
  BOOKING_CONFIRMED: "ยืนยันการจอง",
  BOOKING_REJECTED: "สลิปไม่ผ่าน",
  BOOKING_CANCELLED: "ร้านยกเลิก",
  TEST: "ข้อความทดสอบ",
  VISIT_30_MIN: "เหลือ 30\u00a0นาที",
  VISIT_10_MIN: "เหลือ 10\u00a0นาที",
  VISIT_ENDED: "หมดเวลา",
};

export const STATUS_LABEL: Record<NotificationStatus, string> = {
  PENDING: "รอส่ง",
  SENT: "ส่งแล้ว",
  FAILED: "ไม่สำเร็จ",
  SKIPPED: "ไม่ได้ส่ง",
};

/** Only a message that did not arrive asks staff to do something. */
export const STATUS_CLASS: Record<NotificationStatus, string> = {
  PENDING: "text-info",
  SENT: "text-foreground",
  FAILED: "text-danger-strong",
  SKIPPED: "text-muted-foreground",
};

/** The Thai reason behind a send log error code. */
export function errorText(code: string | null): string | null {
  if (code === null) return null;
  if (code.startsWith("LINE_HTTP_5")) return "ติดต่อ LINE ไม่ได้ชั่วคราว";
  switch (code) {
    case "STALE":
      return "ค้างส่งเกิน 24 ชั่วโมง";
    case "RECIPIENT_OFF":
      return "ผู้รับถูกปิดใช้งาน";
    case "NO_LINE_ID":
      return "ไม่มีบัญชี LINE ของผู้รับ";
    case "STATE_CHANGED":
      return "สถานะการจองเปลี่ยนไปแล้ว";
    case "LINE_TIMEOUT":
    case "LINE_NETWORK":
      return "ติดต่อ LINE ไม่ได้ชั่วคราว";
    case "LINE_HTTP_401":
    case "LINE_HTTP_403":
      return "การเชื่อมต่อ LINE ของร้านมีปัญหา";
    case "LINE_HTTP_429":
      return "ส่งถี่เกินไปหรือโควตาข้อความเต็ม";
    case "LINE_HTTP_400":
      return "LINE ไม่รับปลายทางนี้";
    default:
      return "ส่งไม่สำเร็จ";
  }
}

/** Who a log row was sent to. A customer always has a name on the booking. */
export function recipientText(log: Pick<NotificationLog, "audience" | "target_name">): string {
  if (log.audience === "CUSTOMER") return `ลูกค้า: ${log.target_name ?? "-"}`;
  return log.target_name ?? "ผู้รับที่ลบแล้ว";
}

/** What to tell staff right after a test message or a resend. */
export function sendResultMessage(
  kind: "test" | "resend",
  name: string,
  result: SendResult,
): { tone: "ok" | "error"; text: string } {
  if (result.status === "SENT") {
    return { tone: "ok", text: kind === "test" ? `ส่งข้อความทดสอบถึง ${name} แล้ว` : `ส่งซ้ำถึง ${name} แล้ว` };
  }
  if (result.status === "PENDING") return { tone: "ok", text: "กำลังส่ง ดูผลได้ในประวัติการส่ง" };
  return { tone: "error", text: `ส่งถึง ${name} ไม่สำเร็จ: ${errorText(result.error) ?? "ส่งไม่สำเร็จ"}` };
}

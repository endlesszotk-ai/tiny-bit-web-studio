import type { ApiFailure } from "../admin-catalog/client.ts";
import { describeAdminFailure } from "../admin-catalog/client.ts";
import type { ExpenseCategory } from "./types.ts";

/** Thai wording for the POS screens (staff only; the server still decides everything). */

export const SERVICE_MODE_LABEL: Record<string, string> = { DINE_IN: "ทานที่ร้าน", TAKEAWAY: "กลับบ้าน" };
export const PAYMENT_METHOD_LABEL: Record<string, string> = { CASH: "เงินสด", PROMPTPAY: "PromptPay", PLATFORM: "ชำระผ่านแพลตฟอร์ม" };

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  INGREDIENTS: "วัตถุดิบ",
  PACKAGING: "บรรจุภัณฑ์",
  LABOR: "ค่าแรง",
  RENT_UTILITIES: "ค่าเช่า/ค่าสาธารณูปโภค",
  EQUIPMENT: "อุปกรณ์",
  OTHER: "อื่น ๆ",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "รอชำระเงิน",
  CONFIRMED: "รับออเดอร์แล้ว",
  PREPARING: "กำลังทำ",
  READY_FOR_HANDOFF: "พร้อมรับ",
  COMPLETED: "เสร็จสิ้น",
  CANCELLED: "ยกเลิก",
};

/** Next step in the kitchen for an order that is already paid. */
export const NEXT_STATUS: Record<string, { to: "PREPARING" | "READY_FOR_HANDOFF" | "COMPLETED"; label: string } | undefined> = {
  CONFIRMED: { to: "PREPARING", label: "เริ่มทำ" },
  PREPARING: { to: "READY_FOR_HANDOFF", label: "ทำเสร็จ" },
  READY_FOR_HANDOFF: { to: "COMPLETED", label: "ส่งมอบแล้ว" },
};

export function queueText(queue: number | null | undefined): string {
  return queue == null ? "—" : String(queue).padStart(3, "0");
}

const CODE_TEXT: Record<string, string> = {
  SHIFT_REQUIRED: "ยังไม่ได้เปิดรอบการขาย กรุณาเปิดรอบการขายก่อนขาย",
  SHIFT_ALREADY_OPEN: "มีรอบการขายที่เปิดอยู่แล้ว",
  SHIFT_CLOSED: "รอบการขายนี้ปิดไปแล้ว",
  SHIFT_HAS_UNPAID_ORDERS: "ยังมีออเดอร์รอชำระเงิน กรุณารับเงินหรือยกเลิกให้เรียบร้อยก่อนปิดรอบการขาย",
  VARIANCE_NEEDS_MANAGER: "ยอดเงินสดที่นับไม่ตรงกับที่ควรมี ต้องให้ผู้จัดการหรือเจ้าของร้านเป็นผู้ปิดรอบการขาย",
  NOTE_REQUIRED: "ยอดเงินสดไม่ตรง กรุณาใส่หมายเหตุอธิบาย",
  REVIEW_NOT_NEEDED: "รอบการขายนี้ไม่มียอดเงินสดที่ต้องตรวจ",
  DRAWER_INSUFFICIENT: "ในลิ้นชักมีเงินสดไม่พอสำหรับรายการนี้",
  ALREADY_VOIDED: "รายการนี้ถูกยกเลิกไปแล้ว",
  CART_CHANGED: "เมนูบางรายการเปลี่ยนแปลงหรือหมด กรุณาตรวจตะกร้าแล้วลองใหม่",
  NOT_SOLD_ON_CHANNEL: "มีเมนูที่ไม่ได้ขายในช่องทางนี้",
  INVALID_ORDER_STATE: "ออเดอร์นี้อยู่ในสถานะที่ทำรายการนี้ไม่ได้ กรุณารีเฟรชคิว",
  MEMBER_AMBIGUOUS: "มีสมาชิกมากกว่าหนึ่งคนใช้เบอร์นี้ ขายแบบไม่ระบุสมาชิกก่อน",
  MEMBER_NOT_FOUND: "ไม่พบสมาชิกจากเบอร์นี้ (ลูกค้าต้องสมัครผ่าน LINE ก่อน)",
  DUPLICATE_REFERENCE: "เลขอ้างอิงนี้มีออเดอร์อยู่แล้วในช่องทางนี้ กรุณาเปิดออเดอร์เดิมแทนการบันทึกซ้ำ",
  IDEMPOTENCY_CONFLICT: "รายการนี้ถูกส่งไปแล้วด้วยข้อมูลที่ต่างกัน กรุณาตรวจคิวก่อนบันทึกซ้ำ",
  PROMO_INVALID: "ใช้โค้ดส่วนลดนี้ไม่ได้",
  REASON_REQUIRED: "กรุณาใส่เหตุผลของส่วนลดพิเศษ",
  DISCOUNT_FORBIDDEN: "เฉพาะผู้จัดการหรือเจ้าของร้านเท่านั้นที่ให้ส่วนลดพิเศษได้",
  DISCOUNT_TOO_LARGE: "ส่วนลดมากกว่ายอดสินค้า",
  ZERO_TOTAL_UNSUPPORTED: "ออเดอร์ที่ไม่มียอดต้องชำระยังไม่รองรับ",
  CASH_INSUFFICIENT: "เงินที่รับมาน้อยกว่ายอดที่ต้องชำระ",
  PAYMENT_METHOD_NOT_ALLOWED: "ช่องทางนี้ใช้วิธีชำระเงินนี้ไม่ได้",
  REFERENCE_REQUIRED: "กรุณาใส่เลขออเดอร์ของแพลตฟอร์ม",
  CHANNEL_UNSUPPORTED: "ช่องทางนี้ใช้ที่เคาน์เตอร์ไม่ได้",
  CANCEL_FORBIDDEN: "ออเดอร์ที่ชำระแล้วต้องให้ผู้จัดการหรือเจ้าของร้านเป็นผู้ยกเลิก",
  CANCEL_TOO_LATE: "ออเดอร์ที่เสร็จแล้วคืนเงินได้เฉพาะภายในวันที่สั่งเท่านั้น",
  PROMO_NEEDS_MEMBER: "โค้ดนี้จำกัดการใช้ต่อลูกค้า กรุณาค้นหาและเลือกสมาชิกก่อน",
  CODE_TAKEN: "มีช่องทางที่ใช้รหัสนี้อยู่แล้ว",
  RATE_LIMITED: "ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
};

export function describePosFailure(failure: ApiFailure): string {
  return CODE_TEXT[failure.code] ?? describeAdminFailure(failure);
}

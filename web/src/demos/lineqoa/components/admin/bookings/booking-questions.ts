/** Wording shared by the schedule and the rooms-in-use screen. */

import { bookingDateText } from "./booking-slip-view.ts";
import type { ConfirmOptions } from "../shell/admin-confirm-core.ts";

const dayText = (day: string) => bookingDateText(`${day}T12:00:00+07:00`);

export const noShowQuestion = (code: string): ConfirmOptions => ({
  title: "ลูกค้าไม่มาตามนัด",
  message: `โทรหาลูกค้าแล้วและลูกค้าไม่มา?\nการจอง ${code} จะไม่ได้เงินคืนตามกติกา และย้อนกลับไม่ได้\nห้องยังปิดรับจองอยู่ จนกว่าจะกดเปิดรับจองวันนั้นใหม่`,
  confirmLabel: "บันทึกว่าไม่มา",
  tone: "danger",
});
export const noShowNotice = (code: string) => `บันทึกว่าลูกค้าไม่มาตามนัด (${code}) แล้ว`;

export const reopenQuestion = (roomName: string, day: string): ConfirmOptions => ({
  title: "เปิดรับจองใหม่",
  message: `เปิดรับจอง ${roomName} วันที่ ${dayText(day)} อีกครั้ง?\nลูกค้าคนอื่นจะจองหรือเข้าใช้ห้องในวันนั้นได้ทันที`,
  confirmLabel: "เปิดรับจอง",
});
export const reopenNotice = (roomName: string, day: string) => `เปิดรับจอง ${roomName} วันที่ ${dayText(day)} แล้ว`;

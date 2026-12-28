import React from "react";

/**
 * Thai writes no spaces between words, and a browser that breaks a large title by its dictionary
 * can part a phrase ("ข้อผิด / พลาด"). These stay on one line; longer ones stand first, and each
 * fits the width of a 320 px phone at the size of a title. `Phrases.test.ts` finds one that no text uses.
 */
export const KEEP = [
  "กรุณาลองใหม่อีกครั้ง",
  "หลังไม่ใช้บริการ 2 ปี",
  "คำขอของเจ้าของข้อมูล",
  "(ขอสำเนา / ขอให้ลบ)",
  "เข้าใช้งานหลังร้าน",
  "“เพิ่มไปยังหน้าจอโฮม”",
  "การแจ้งเตือนบนเครื่อง",
  "การแจ้งเตือนไว้",
  "ยืนยันการจองนี้ได้",
  "ดำเนินการไม่สำเร็จ",
  "ยืนยันการจองแล้ว",
  "ปิดรับจองชั่วคราว",
  "ยังไม่พร้อมใช้งาน",
  "ยังไม่เปิดรับจอง",
  "เข้าสู่ระบบด้วย LINE",
  "เข้าสู่ระบบ LINE",
  "เข้าสู่ระบบใหม่",
  "เกิดข้อผิดพลาด",
  "ไม่ได้มาใช้ห้อง",
  "ข้อมูลการจอง",
  "ประมาณ 10 นาที",
  "ลองหลายครั้ง",
  "ยังไม่มีสิทธิ์",
  "ยืนยันตัวตน",
  "ใช้งานไม่ได้",
  "กรุณารับทราบ",
  "แล้วลองใหม่",
  "ไม่มีสิทธิ์",
  "could not start",
  "Please choose",
  "ไม่สำเร็จ",
  "ใน Safari",
  "ของ LINE",
  "แอป LINE",
  "sign-in",
];

/**
 * Words the browser's Thai dictionary does not know, so a line could end inside one ("โฮสติ้ / ง"), with
 * the word before when the dictionary joins the two ("แล้วก / ลุ่ม"), and two that are read as one
 * word though it may part them ("เครื่อง / ดื่ม"). Longer ones stand first here too.
 */
export const WORDS = [
  "ความเป็นส่วนตัว",
  "แชทอัตโนมัติ",
  "เครื่องดื่ม",
  "ของออเดอร์",
  "แล้วกลุ่ม",
  "แล้วกรอก",
  "แล้วกลับ",
  "หลังครบ",
  "โฮสติ้ง",
  "ออเดอร์",
  "ไรเดอร์",
  "แคป",
];

const anyOf = (list: readonly string[]) => new RegExp(`(${list.map((phrase) => phrase.replace(/[()]/g, "\\$&")).join("|")})`);
const WORD = anyOf(WORDS);
const PHRASE = anyOf([...KEEP, ...WORDS]);

/** The text of a title, broken only between phrases. */
export function Phrases({ children }: { children: string }) {
  return keep(children, PHRASE);
}

/** Running text, a label or a message: lines end where they did, only never inside one of `WORDS`. The text itself stays as it is written. */
export function Words({ children }: { children: string }) {
  return keep(children, WORD);
}

function keep(text: string, pattern: RegExp) {
  return text.split(pattern).map((piece, index) =>
    index % 2 === 1 ? (
      <span key={index} className="whitespace-nowrap">
        {piece}
      </span>
    ) : (
      piece
    ),
  );
}

/** What happened and what to do next start on a line of their own each. */
export function Sentences({ children }: { children: string }) {
  return children.split(/ (?=กรุณา|Please )/).map((sentence) => (
    <span key={sentence} className="block text-balance">
      <Phrases>{sentence}</Phrases>{" "}
    </span>
  ));
}

/**
 * Thai text of the darkroom mini-game (drafted 2026-12-24 for the Owner's
 * review). It makes no claims; the photos' names say only what is in them.
 */
import type { Fault, Grade } from "@/town/games/darkroom/logic";

export const DARKROOM_TEXT = {
  filmName: "ฟิล์มกับกรอบเปล่าที่รอรูป",
  start: "เริ่มเลย",
  stripName: "เลือกแสง",
  stripHow: (what: string) => `แตะใบที่เห็น${what}ชัดที่สุด`,
  tests: ["แสงน้อย", "แสงกลาง", "แสงมาก"],
  pickFirst: "แตะเลือกรูปก่อน",
  use: "ใช้ใบนี้",
  exposeName: "ฉายแสง",
  exposeHow: "กดปุ่มค้าง ปล่อยเมื่อเข็มถึงแถบเขียว",
  hold: "กดค้างเพื่อฉายแสง",
  holding: "ค้างไว้",
  letGo: "ปล่อยเลย!",
  developName: "ล้างในถาด",
  developHow: "แตะถาดจนเข็มถึงแถบเขียว แล้วคีบรูปขึ้น",
  tray: "แตะถาดน้ำยา",
  lift: "คีบรูปขึ้น",
  shut: "ปิดประตู!",
  darkName: "ลุ้นหน่อย",
  darkHow: "กำลังจะเปิดไฟ",
  wait: "รอเปิดไฟ",
  retry: "ลองทำรูปนี้ใหม่",
  next: "ทำรูปต่อไป",
  back: "กลับแกลเลอรี่",
  loading: "กำลังหยิบฟิล์ม",
  loadFailed: "โหลดภาพไม่ได้ ลองใหม่",
  chip: "ขึ้นผนัง",
  chipGold: "กรอบทอง",
  score: "คะแนน",
  firstDone: "รูปแรกของคุณขึ้นผนังแล้ว!",
  /** The guided print again, for a visitor whose wall has photos already. */
  guidedDone: "รูปนี้ขึ้นผนังแล้ว!",
  firstNext: "จากฟิล์มกลายเป็นรูปจริงแล้ว มาทำรูปต่อไปให้เต็มผนังกัน",
  full: "ครบทุกภาพแล้ว นิทรรศการนี้เปิดได้เลย! ต่อไปลองทำกรอบทองให้ครบดู",
  allGold: "กรอบทองครบทั้งหกภาพ ผนังนี้ไม่เหลืออะไรให้แก้แล้ว!",
} as const;

/** Jai's guided first print, and one line for each new thing after it. */
export const DARKROOM_GUIDE = {
  film: "ในฟิล์มนี้มีรูปซ่อนอยู่ มาทำเป็นรูปจริงไว้แขวนผนังกัน",
  pick: "ผมลองฉายแสงไว้ 3 แบบ แตะใบที่เห็นรูปชัดที่สุด",
  pale: "ใบนี้ซีดไป แสงน้อยเกิน ลองแตะใบอื่น",
  dark: "ใบนี้ดำไป แสงมากเกิน ลองแตะใบอื่น",
  use: "ใบนี้แหละ! มาฉายแสงให้ได้เท่านี้กัน",
  light: "กดปุ่มค้าง ให้แสงส่องรูปลงกระดาษ ปล่อยเมื่อเข็มถึงแถบเขียว",
  more: "แสงยังไม่พอ กดค้างต่อจนเข็มถึงแถบเขียว",
  rock: "แสงพอดีแล้ว แตะถาดหลายๆ ครั้ง ให้น้ำยาทำรูปโผล่มา",
  again: "รูปเริ่มมาแล้ว แตะถาดต่อจนเข็มถึงแถบเขียว",
  lift: "รูปชัดแล้ว คีบขึ้นจากน้ำยาเลย",
  tray: "คราวนี้ระวังแตะเกินนะ พอเข็มเข้าแถบเขียว หยุดแตะแล้วคีบขึ้น",
  cat: "แมวเปิดประตู! แสงข้างนอกจะทำรูปเสีย กดปิดประตูเลย",
  lamp: "คราวนี้ไฟไม่ดับเองแล้ว ปล่อยปุ่มตอนเข็มอยู่ในแถบเขียวนะ",
  quick: "มือคล่องแล้ว จากนี้เข็มจะเดินเร็วขึ้นนิดหนึ่ง",
  ready: "พร้อมแล้ว",
  pickKeys: "คีย์บอร์ด: ลูกศรซ้ายขวา",
  holdKeys: "คีย์บอร์ด: กด Space ค้าง",
  rockKeys: "คีย์บอร์ด: ลูกศรซ้ายหรือขวา",
} as const;

export const DARKROOM_NOTES = {
  right: "ใบนี้แหละ แสงกำลังดี",
  more: "แสงยังไม่พอ กดค้างต่อได้เลย",
  letGo: "ถึงแถบเขียวแล้ว",
  over: "เลยแถบเขียวแล้ว ปล่อยเลย!",
  ready: "รูปชัดแล้ว คีบขึ้นเลย",
  leak: "แมวเปิดประตู! แสงจะเข้าแล้ว",
  shut: "ปิดทัน! แมวงอนนิดหน่อย",
  spoiled: "ไม่ทัน แสงเข้ากระดาษแล้ว",
  fog: "เลยแถบเขียวแล้ว คีบขึ้นเลย!",
} as const;

/** What the photos show, in the order of DARKROOM_PHOTOS. */
export const DARKROOM_PHOTO_NAMES: readonly string[] = [
  "แมวหลังรูปปั้น",
  "เก้าอี้สามตัว",
  "นกบนเสาไฟ",
  "ไฟต้นคริสต์มาส",
  "นกบนหลังคา",
  "ขอบฟ้าเมือง",
];

/** What to look at on the test prints, which show only a part of each photo. */
export const DARKROOM_SUBJECTS: readonly string[] = ["แมว", "เก้าอี้", "เสาไฟ", "ต้นคริสต์มาส", "หลังคา", "ตึก"];

export const DARKROOM_VERDICTS: Readonly<Record<Exclude<Grade, "bad"> | Fault, string>> = {
  perfect: "ภาพนี้ขึ้นผนังได้เลย!",
  pass: "ใช้ได้ แต่ยังไม่สุด",
  over: "ดำปี๋",
  late: "ขุ่นไปทั้งใบ",
  leak: "แสงเข้าครึ่งใบ",
};

export const DARKROOM_HINTS: Readonly<Record<Fault, string>> = {
  over: "ฉายแสงนานไป รอบหน้าปล่อยตอนเข็มยังอยู่ในแถบเขียว",
  late: "แตะถาดเกินไป รอบหน้าพอเข็มเข้าแถบเขียวก็คีบขึ้นเลย",
  leak: "แสงเข้าตอนแมวเปิดประตู รอบหน้ากดปิดให้ทัน",
};

export const DARKROOM_PRAISE = "ดำสนิท ขาวสะอาด รูปนี้สวยเลย";

export const DARKROOM_LINES = {
  light: "แสง",
  dev: "น้ำยา",
  leak: "ปิดประตูทัน",
  /** After a part that passes but could be better. */
  fair: "(พอใช้)",
} as const;

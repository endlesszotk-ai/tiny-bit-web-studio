/** Words of the stamp book, the festival and its postcard. Drafts until the Owner has read them. */
import type { GiftId, StampPlace } from "@/town/stampBook";
import type { Season, TimeOfDay } from "@/town/townLogic";

export interface PlaceCopy {
  name: string;
  /** What it put by the fountain. */
  decor: string;
}

export const placeCopy: Readonly<Record<StampPlace, PlaceCopy>> = {
  inn: { name: "โรงเตี๊ยม", decor: "กลองกับกีตาร์" },
  guild: { name: "กิลด์ช่างฝีมือ", decor: "โคมไฟคู่" },
  shop: { name: "ร้านค้า", decor: "กระถางดอกไม้" },
  post: { name: "ไปรษณีย์", decor: "นกพิราบ" },
  library: { name: "หอสมุด", decor: "กองหนังสือ" },
  career: { name: "ร้านกาแฟ", decor: "กาแฟร้อน" },
  gallery: { name: "แกลเลอรี่", decor: "รูปถ่ายฟิล์ม" },
  bughunt: { name: "บอร์ดปราบบั๊ก", decor: "รูปปั้นบั๊กทอง" },
};

export const giftCopy: Readonly<Record<GiftId, string>> = {
  cat: "แมวเดินตามคุณไปทั่วเมือง",
  weather: "เลือกฤดูและเวลาของเมือง",
  festival: "พิธีมอบใบเซอร์สุดยอดนักสำรวจ ที่มีชื่อคุณ",
};

export const seasonCopy: Readonly<Record<Season, string>> = { spring: "ใบไม้ผลิ", summer: "ร้อน", autumn: "ใบไม้ร่วง", winter: "หิมะ" };
export const timeCopy: Readonly<Record<TimeOfDay, string>> = { dawn: "รุ่งเช้า", day: "กลางวัน", evening: "เย็น", night: "กลางคืน" };

export const bookCopy = {
  button: "สมุดตรา",
  complete: "ครบ!",
  buttonLabel: (have: number, all: number) => `สมุดตรา ได้แล้ว ${have} จาก ${all} ดวง เปิดดู`,
  title: "สมุดตราของเมือง",
  close: "ปิดสมุดตรา",
  count: (have: number, all: number) => `ได้แล้ว ${have} จาก ${all} ดวง`,
  how: "เล่นเกมผ่านหนึ่งที่ ได้ตราหนึ่งดวง แล้วลานน้ำพุจะมีของเพิ่มหนึ่งชิ้น",
  fun: "เล่นเพื่อความสนุก ดูผลงานได้ครบโดยไม่ต้องเก็บตรา",
  full: "ครบทุกดวงแล้ว! จ๋ายมีใบเซอร์สุดยอดนักสำรวจมาให้คุณ",
  fresh: (names: string) => `ได้ตราใหม่: ${names}`,
  added: (things: string) => `ลานน้ำพุมี${things}เพิ่มแล้ว`,
  gifts: "เก็บแล้วได้อะไร",
  need: (n: number) => `${n} ดวง`,
  left: (n: number) => `อีก ${n} ดวง`,
  stamps: "ตราทั้ง 8 ดวง",
  /** Around the picture of the mark itself. */
  look: ["ในแต่ละที่ เดินไปหาเครื่องหมาย", "แล้วกด A เพื่อเริ่มเกม"],
  go: "พาไป",
  missing: "ยังไม่ได้",
  have: "ได้แล้ว",
  catNear: "แมวกำลังเดินตามคุณ",
  catAway: "แมวอยู่บ้าน",
  catHome: "ส่งกลับบ้าน",
  catCall: "เรียกแมวมา",
  season: "ฤดู",
  time: "เวลา",
  real: "ตามวันเวลาจริง",
  festival: "รับใบเซอร์",
  card: "ดูใบเซอร์",
  decor: "ที่ลานน้ำพุมี",
  note: "ตราเก็บไว้ในเครื่องนี้เท่านั้น",
} as const;

export const festivalCopy = {
  label: "พิธีมอบใบเซอร์สุดยอดนักสำรวจที่ลานน้ำพุ จ๋ายยื่นใบเซอร์ให้คุณ",
  leave: "ข้าม",
  /** From this second on. */
  lines: [
    [0, "จ๋าย: สำรวจทุกตึกเลยหรอเนี่ย ซาบซึ้งใจน้ำตาจะไหล"],
    [4.2, "จ๋าย: รับไปเลย ใบเซอร์สุดยอดนักสำรวจ"],
  ],
} as const;

export const honoraryCopy = {
  title: "ใบเซอร์สุดยอดนักสำรวจ",
  close: "ปิดใบเซอร์",
  name: "ชื่อบนใบเซอร์",
  placeholder: "พิมพ์ชื่อของคุณ",
  private: "ชื่ออยู่ในเครื่องนี้เท่านั้น ไม่ได้ส่งไปที่ไหน",
  save: "แชร์หรือบันทึก",
  saved: "บันทึกแล้ว",
  hold: "แตะรูปค้างไว้ แล้วเลือกบันทึกรูป",
  again: "ดูพิธีอีกรอบ",
  alt: "ใบเซอร์สุดยอดนักสำรวจ มีรูปคุณยืนคู่กับจ๋ายที่ลานน้ำพุ มีแมวรายล้อม ชื่อของคุณ และตรา 8 ดวง",
  file: "tiny-bit-town-explorer.png",
  heading: "ใบเซอร์สุดยอดนักสำรวจ",
  /** Printed while no name is typed. */
  nameless: "นักเดินทาง",
  town: "TINY BIT TOWN",
  earned: (date: string) => `เก็บตราครบ 8 ดวง · ${date}`,
  credit: "Tiny Bit Web Studio · Art by TheTogi, Shade",
} as const;

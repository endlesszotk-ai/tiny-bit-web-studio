/**
 * Thai text of the postcard mini-game (drafted 2026-12-24 for the Owner's
 * review). It makes no claims about anyone or anything.
 */
import type { GameRoom } from "@/town/games/registry";
import type { PhotoTime, SpotId, TagId } from "@/town/games/postcard/scene";
import type { Season } from "@/town/townLogic";

export const POSTCARD_TEXT = {
  step: (n: number) => `ขั้น ${n}/4`,
  blank: "โปสการ์ดเปล่าที่รอรูปและแสตมป์",
  go: "ไปถ่ายรูป",
  film: (n: number) => (n > 0 ? `ถ่ายได้อีก ${n} รูป` : "ถ่ายครบแล้ว"),
  scene: "ภาพสดจากในเมือง แตะพื้นหรือกดลูกศรเพื่อเดิน",
  shootHow: "มุมกรอบเป็นสีทองเมื่อไร กดถ่ายเลย",
  shoot: "ถ่ายเลย",
  waitCat: "รอแมวก่อนนะ",
  winding: "กำลังขึ้นฟิล์ม",
  packed: "ดูรูปกัน",
  inFrame: "ในกรอบ:",
  had: "(ถ่ายแล้ว)",
  got: "ได้แล้ว!",
  smile: "ยิ้ม!",
  pose: "ปล่อยท่า",
  wanted: "ลองหา",
  points: "คะแนน",
  sum: "รวม",
  spot: "ที่",
  season: "ฤดู",
  time: "เวลา",
  walk: "เดินไปตรงที่แตะ",
  pickName: "เลือกรูปที่ชอบมาทำการ์ด",
  photo: (n: number) => `ภาพที่ ${n}`,
  use: "ใช้ใบนี้",
  previous: "ก่อนหน้า",
  next: "ถัดไป",
  own: "พิมพ์เอง (ไม่เกิน 60 ตัวอักษร)",
  line: "ข้อความ",
  noLine: "ไม่เขียนอะไร",
  writeHow: "เลือกคำบนการ์ด หรือพิมพ์เองก็ได้",
  useLine: "ใช้คำนี้",
  stamp: "แสตมป์",
  stampHow: "เลือกแสตมป์ที่ชอบหนึ่งดวง",
  useStamp: "ใช้ดวงนี้",
  golden: "สีทอง",
  privacy: "ข้อความอยู่ในเครื่องคุณเท่านั้น เราไม่ได้ส่งไปไหน",
  markHow: "กดประทับตราลงบนแสตมป์",
  swingHow: "กดตอนตราทับวงเขียว",
  slam: "ประทับตรา!",
  chip: "โมเมนต์",
  toNext: (n: number, name: string) => `อีก ${n} ถึง “${name}”`,
  full: "ครบทุกโมเมนต์!",
  fullNow: "อัลบั้มนี้เต็มเล่มแล้ว จากนี้โปสการ์ดของคุณได้ขอบทองทุกใบเลย",
  done: "โปสการ์ดของคุณเสร็จแล้ว!",
  keep: "กดบันทึกเก็บไว้ในเครื่อง หรือเอาไปส่งให้คนที่คิดถึงก็ได้นะ",
  again: "ทำอีกใบ",
  save: "บันทึกโปสการ์ด",
  saved: "บันทึกแล้ว ✓",
  hold: "กดค้างที่ภาพเพื่อบันทึก",
  back: "กลับไปรษณีย์",
  fresh: "ใหม่",
  freshCount: (n: number) => `โมเมนต์ใหม่ ${n} แบบ`,
  andMore: "และอื่นๆ",
  cardAlt: "โปสการ์ดที่คุณทำ",
  credit: "Tiny Bit Web Studio · Art by TheTogi, Shade",
} as const;

/** On the empty card. */
export const POSTCARD_EMPTY = { photo: "รูปของคุณ", stamp: "แสตมป์" } as const;

/** Jai's guided first card, and one line for each new thing after it. */
export const POSTCARD_GUIDE = {
  hello: "มาทำโปสการ์ดจากเมืองนี้กัน เสร็จแล้วเก็บไว้เป็นที่ระลึกได้เลย",
  frame: "ในกรอบคือรูปบนการ์ด รอแมวเดินมานั่งข้างคุณก่อนนะ",
  shoot: "แมวมานั่งข้างคุณแล้ว กดถ่ายเลย",
  got: "แชะ! ได้รูปแล้ว",
  write: "อ้าว ผมจ๋ายเอง แอบติดมาในรูป! เลือกคำบนการ์ด หรือพิมพ์เองก็ได้",
  stamp: "เลือกแสตมป์ที่ชอบหนึ่งดวง",
  mark: "ขั้นสุดท้าย แค่กดปุ่ม ตราก็ประทับลงบนแสตมป์ให้เลย",
  film: "คราวนี้ถ่ายได้ 3 รูป มุมกรอบเป็นสีทองเมื่อไร กดถ่ายเลย",
  choices: "คราวนี้เปลี่ยนที่ ฤดู และเวลาได้ ลองกดดูก่อน แล้วค่อยไปถ่าย",
  album: "ในเมืองมีจังหวะให้เก็บ 12 แบบ ผมจะบอกทีละแบบว่าลองหาอะไร",
  swing: "คราวนี้ตราแกว่งไปมา กดตอนตราทับวงเขียว",
  ready: "พร้อมแล้ว",
  shootKeys: "คีย์บอร์ด: กด Space",
  walkKeys: "คีย์บอร์ด: ลูกศรเดิน Space ถ่าย",
} as const;

export const POSTCARD_MARKS = {
  perfect: "ตราประทับสวยเป๊ะ!",
  good: "ประทับสวย!",
  off: "ตราเบี้ยวไปนิด แต่ดูมีเสน่ห์ดี",
} as const;

/** What a photo's points are called, best first. */
export const POSTCARD_RANKS: readonly { from: number; name: string }[] = [
  { from: 245, name: "มือกล้องในตำนาน!" },
  { from: 205, name: "มือกล้องตัวจริง!" },
  { from: 150, name: "จังหวะทอง!" },
  { from: 90, name: "จังหวะดี" },
  { from: 0, name: "เรียบๆ แต่น่ารัก" },
];

export const POSTCARD_LINES: readonly string[] = [
  "คิดถึงนะ จากเมืองพิกเซล",
  "ที่นี่แมวเยอะมาก",
  "วันนี้อากาศดี เลยแวะมาส่งข่าว",
  "ไว้มาเที่ยวด้วยกันนะ",
  "",
];

export const POSTCARD_TAGS: Readonly<Record<TagId, { name: string; how: string }>> = {
  cat: { name: "แมวเข้ากล้อง", how: "รอแมวสักตัวเดินเข้ากรอบ" },
  cats: { name: "แมว 2 ตัว", how: "ถ่ายตอนแมวอยู่ในกรอบครบสองตัว" },
  beside: { name: "แมวมานั่งข้างๆ", how: "ยืนนิ่งๆ สักพัก เดี๋ยวแมวเดินมาหาเอง" },
  chase: { name: "แมวไล่กัน", how: "พอแมววิ่งไล่กัน กดตอนอยู่ในกรอบทั้งคู่" },
  sneak: { name: "จ๋ายแอบเข้ากล้อง", how: "พอผมย่องมาข้างหลัง รอผมหันหน้าก่อนนะ" },
  dash: { name: "จ๋ายวิ่งผ่าน", how: "ผมวิ่งเร็วนะ กดตอนอยู่กลางกรอบพอดี" },
  letter: { name: "จดหมายมีปีก", how: "มองฟ้าไว้ จดหมายบินผ่านมาเป็นพักๆ" },
  pose: { name: "จังหวะปล่อยท่า", how: "กดปล่อยท่า แล้วรีบกดถ่ายต่อเลย" },
  night: { name: "ไฟเมืองยามค่ำ", how: "เปลี่ยนเวลาเป็นกลางคืนก่อนถ่าย" },
  wind: { name: "ลมพัดมาพอดี", how: "รอให้ลมพัดเต็มกรอบก่อนกด" },
  team: { name: "จ๋ายกับแมว", how: "ถ่ายตอนผมกับแมวอยู่ในกรอบเดียวกัน" },
  empty: { name: "เมืองทั้งเมืองเป็นของคุณ", how: "ไล่แมวออกนอกกรอบให้หมดก่อนกด" },
};

export const POSTCARD_SPOTS: Readonly<Record<SpotId, { name: string; card: string }>> = {
  fountain: { name: "น้ำพุ", card: "ลานน้ำพุ" },
  post: { name: "ไปรษณีย์", card: "หน้าที่ทำการไปรษณีย์" },
  cafe: { name: "ร้านกาแฟ", card: "หน้าร้านกาแฟ" },
  pond: { name: "ริมบ่อ", card: "ริมบ่อน้ำ" },
  inn: { name: "โรงเตี๊ยม", card: "หน้าโรงเตี๊ยม" },
};

export const POSTCARD_SEASONS: Readonly<Record<Season, string>> = {
  winter: "หนาว",
  spring: "ใบไม้ผลิ",
  summer: "ร้อน",
  autumn: "ใบไม้ร่วง",
};

export const POSTCARD_TIMES: Readonly<Record<PhotoTime, string>> = { day: "กลางวัน", evening: "เย็น", night: "กลางคืน" };

export const POSTCARD_STAMPS: Readonly<Record<GameRoom, string>> = {
  post: "ไปรษณีย์",
  inn: "โรงเตี๊ยม",
  guild: "กิลด์",
  shop: "ร้านค้า",
  library: "หอสมุด",
  career: "ร้านกาแฟ",
  gallery: "แกลเลอรี่",
};

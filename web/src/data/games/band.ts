/**
 * Thai text of the inn's mini-game. Game text drafted 2026-12-24 for the
 * Owner's review; it makes no claims about anyone or anything.
 */
import type { GuestId, RowId, WishId } from "@/town/games/band/logic";

export const BAND_GUESTS: Readonly<Record<GuestId, string>> = {
  warrior: "นักรบ",
  archer: "นักธนู",
  mage: "นักเวท",
  cat: "แมวส้ม",
  jai: "จ๋าย",
};

export const BAND_WISHES: Readonly<Record<WishId, string>> = {
  drum15: "กลองลงช่อง 1 กับ 5",
  drum4: "กลองอย่างน้อย 4 ที",
  drumRoll: "กลองรัวติดกัน 3 ช่อง",
  drumSpread: "กลอง 3 ที ห้ามอยู่ช่องติดกัน",
  shakeEven: "เครื่องเคาะลงช่องเลขคู่ 2 ที",
  shake4: "เครื่องเคาะอย่างน้อย 4 ที",
  shakeBack: "เครื่องเคาะลงช่อง 3 กับ 7",
  shakeApart: "เครื่องเคาะ 3 ที ห้ามลงพร้อมกลอง",
  climb: "ทำนองไต่ขึ้น 3 ช่องติดกัน",
  wide: "ทำนองมีทั้งโน้ตต่ำสุดและสูงสุด",
  fall: "ทำนองไล่ลง 3 ช่องติดกัน",
  tune5: "ทำนองอย่างน้อย 5 ช่อง",
  rest3: "มีทำนอง แต่เว้นว่าง 3 ช่อง",
  endQuiet: "มีทำนอง แต่ช่อง 8 เงียบสนิท",
  hush2: "มีทำนอง แต่มี 2 ช่องที่เงียบสนิท",
  few3: "มีทำนอง แต่ไม่เกิน 3 ช่อง",
  bassDrum: "เบส 3 ที และลงพร้อมกลอง 2 ที",
  oneAll: "ช่อง 1 เล่นพร้อมกันทุกชิ้น",
  bassWalk: "เบสเดินช่อง 1 3 5 7",
  bassApart: "เบส 3 ที ห้ามลงพร้อมกลอง",
};

/** What each guest brings to the band once they are up. */
export const BAND_JOINS: Readonly<Record<GuestId, string>> = {
  warrior: "นักรบลุกแล้ว ช่วยปรบมือด้วย!",
  archer: "นักธนูลุกแล้ว ดีดนิ้วคลอให้!",
  mage: "นักเวทลุกแล้ว เสกเสียงใส ๆ มาเสริม!",
  cat: "แมวส้มลุกแล้ว รอฟังเหมียวท้ายเพลงนะ",
  jai: "จ๋ายลุกแล้ว ฮัมเพลงคลอไปด้วย!",
};

const NOTE_NAMES = ["โด", "เร", "มี", "ซอล", "ลา", "โดสูง"] as const;
export const rowName = (row: RowId): string =>
  typeof row === "number" ? `ทำนอง ${NOTE_NAMES[row]}` : { shaker: "เครื่องเคาะ", bass: "เบส", drum: "กลอง" }[row];

export const BAND_TEXT = {
  goal: "แตะช่องให้เกิดเพลง แล้วทำให้ทุกคนลุกขึ้นเต้น",
  silent: "ตอนนี้ปิดเสียงอยู่ เปิดได้ที่เมนูในเมือง",
  wants: (name: string) => `${name}อยากได้`,
  dancing: (n: number, all: number) => `เต้น ${n}/${all}`,
  last: (name: string) => `เหลือ${name}คนเดียวแล้ว!`,
  sat: (name: string) => `${name}ขอนั่งฟังก่อน`,
  put: "ใส่โน้ต",
  take: "เอาโน้ตออก",
  play: "เล่น",
  stop: "หยุด",
  clear: "ล้าง",
  dice: "สุ่ม",
  diceLabel: "สุ่มเพลง",
  tempo: ["ความเร็ว: ช้า", "ความเร็ว: กลาง", "ความเร็ว: เร็ว"],
  tempoLabel: (name: string) => `จังหวะ${name} แตะเพื่อเปลี่ยน`,
  tabTune: "ทำนอง",
  tabBeat: "จังหวะ",
  cell: (row: string, step: number) => `${row} ช่อง ${step}`,
  guest: (name: string, wish: string) => `${name}อยากได้${wish}`,
  guestUp: (name: string) => `${name}กำลังเต้น`,
  full: (n: number) => `เต้นกันทั้งร้านแล้ว! เพลงที่ ${n}`,
  encore: "ขอเพลงใหม่",
  /** How few changes it took, beside the fewest it could have. */
  edits: (n: number, least: number) =>
    n <= least ? `แก้แค่ ${n} ช่อง น้อยสุดที่ทำได้แล้ว เป๊ะมาก!` : `แก้ไป ${n} ช่อง น้อยสุดที่ทำได้คือ ${least}`,
  best: (over: number) => (over === 0 ? "เป๊ะ ไม่เกินเลย" : `เกินมาแค่ ${over} ช่อง`),
  newBest: "สถิติใหม่!",
  again: "เพลงเดิมยังอยู่ ลองแก้ให้น้อยช่องที่สุด",
  /** What a later full house brings into the room. */
  guests: [
    "เพลงนี้ไม่มีถูกผิด ฟังแล้วขยับก็พอ",
    "แมวเพื่อนบ้านได้ยินแล้ว มากันสองตัว!",
    "ถังไม้ยังเต้นตามเลย!",
    "เสียงดังไปถึงลานน้ำพุแล้ว!",
    "โรงเตี๊ยมแทบจะลอยได้!",
  ],
  /** The finished song as the town's theme, and back. */
  toTown: "ตั้งเป็นเพลงเมือง",
  /** On the narrowest phones. */
  toTownShort: "ใช้ในเมือง",
  toTownDone: "ออกไปที่เมือง จะได้ยินเพลงนี้แทนเพลงเดิม",
  oldTheme: "กลับเพลงเดิม",
  oldThemeDone: "เมืองกลับไปใช้เพลงเดิมแล้ว",
  /** At the start, while the town plays an earlier song. */
  themeOn: "เมืองเล่นเพลงของคุณอยู่ แตะเพื่อกลับเพลงเดิม",
  stage: "โรงเตี๊ยมกับแขกห้าคน และตารางเพลงแปดช่อง",
} as const;

/** Jai's guided first song (town/games/band/lesson.ts). */
export const BAND_GUIDE = {
  drum: "แต่งเพลงให้ทั้งร้านลุกมาเต้นกัน! นักรบอยากได้กลองช่อง 5 แตะตรงนี้เลย",
  keys: "คลิกที่ช่อง หรือกด Space",
  aloneKeys: "คลิกที่ช่อง หรือเลื่อนด้วยลูกศร แล้วกด Space",
  loop: "นักรบลุกเต้นแล้ว! แถบสว่างวิ่งถึงช่องไหน ช่องนั้นก็ดัง",
  loopSilent: "นักรบลุกเต้นแล้ว! แต่ตอนนี้ปิดเสียงอยู่ เปิดได้ที่เมนูในเมือง",
  goOn: "ไปต่อ",
  shaker: "ต่อไปนักธนู อยากได้เสียงเคาะ แตะช่องนี้",
  shakerAgain: "เคาะอีกทีตรงนี้ นักธนูจะลุกแล้ว",
  tune: "นักเวทอยากได้ทำนองไต่ขึ้น 3 ช่อง เริ่มที่เสียงต่ำตรงนี้",
  tuneUp: "ช่องถัดไป ขยับสูงขึ้นหนึ่งขั้น",
  /** The cat has got up as well: say why. */
  tuneUpCat: "แมวส้มลุกด้วย ชอบทำนองที่ช่อง 8 เงียบ! ช่องถัดไป สูงขึ้นหนึ่งขั้น",
  tuneTop: "อีกช่องเดียว สูงขึ้นอีกขั้น",
  alone: (name: string, wish: string) => `เหลือ${name}แล้ว อยากได้${wish} คราวนี้ลองเองนะ เริ่มที่แถวนี้`,
} as const;

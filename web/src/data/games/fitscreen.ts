/**
 * Thai text of the guild's mini-game. Game text drafted 2026-12-24 for the
 * Owner's review; it makes no claims about anyone or anything.
 */
import type { FitResult, RowId, ScreenKind } from "@/town/games/fitscreen/logic";

export const FIT_ROWS: Readonly<Record<RowId, string>> = {
  menu: "เมนู",
  heading: "หัวข้อ",
  image: "รูป",
  cards: "การ์ด",
  button: "ปุ่ม",
};

export const FIT_SCREENS: Readonly<Record<ScreenKind, string>> = {
  tablet: "แท็บเล็ต",
  phone: "มือถือ",
  side: "มือถือแนวนอน",
  small: "มือถือจอเล็ก",
};

export const FIT_TEXT = {
  goal: "ตีบล็อกให้พอดีจอ ก่อนกำแพงจะมาถึง",
  how: "แตะบล็อกที่ล้นเส้นประ ตีตามเลขข้างหน้า เห็น ✓ แล้วหยุด",
  keys: "ลูกศรขึ้นลงเลือกแถว · Space ตี · หรือกดเลข 1–5 ตีแถวนั้นเลย",
  start: "เริ่มตี",
  /** Names the row the button hits. */
  hit: (name: string) => `ตี! ${name}`,
  popup: "ป๊อปอัป",
  wait: "กำแพงถึงแล้ว",
  again: "เริ่มใหม่จากระดับ 1",
  next: (level: number) => `ไปต่อ ระดับ\u00a0${level}`,
  back: "กลับห้อง",
  /** Before the first hit of a screen in the calm levels. */
  waits: "กำแพงยังรออยู่ พร้อมแล้วตีได้เลย",
  /** Two digits of level leave no room for the word beside the game's name on a phone. */
  chip: (level: number, n: number, all: number) => `ระดับ ${level} · ${level < 10 ? "จอ " : ""}${n}/${all}`,
  hearts: (n: number, all: number) => `หัวใจ ${n} จาก ${all}`,
  score: "คะแนน",
  /** Every block fits, only the pop-up is left. */
  popupLeft: "ป๊อปอัปยังบังอยู่ ตีมันให้กระเด็นก่อน",
  row: (n: number, name: string) => `ตีแถว ${n} ${name}`,
  stage: "หน้าเว็บห้าแถวในกรอบจอ จ๋ายกำลังดันกำแพงจอเข้ามา",
} as const;

/** Jai's guided first play, one sentence a step (town/games/fitscreen/lesson.ts). */
export const FIT_GUIDE = {
  block: "เมนูนี้กว้างเกินจอ เลข 1 คือตีอีกหนึ่งที แตะที่มันให้แคบลงพอดีเส้นประ",
  blockKeys: "คลิกที่บล็อก หรือกด Space",
  fit: "ได้ ✓ แปลว่าพอดีจอแล้ว แตะบล็อกที่ยังล้นอยู่ต่อเลย",
  small: "ตีเกินไปหนึ่งที เลยเล็กไป แตะซ้ำจนมันกลับมากว้างก่อน",
  again: "กลับมากว้างแล้ว คราวนี้แตะทีเดียว ให้ขึ้น ✓",
  wall: "กำแพงจะดันมาถึงเส้นประ บล็อกที่ยังล้นจะโดนบีบ เสียหัวใจ",
  wallNext: "ดันมาเลย เดี๋ยวตีต่อ",
  count: (n: number) => `จอนี้แคบกว่าเดิม บล็อกนี้ขึ้นเลข ${n} ต้องตี ${n} ที พอเป็น ✓ แล้วหยุดนะ`,
  tooSmall: "บล็อกนี้ได้ ✓ แล้ว ตีซ้ำเลยเล็กไป แตะต่อจนมันกลับมากว้าง แล้วตีใหม่",
  sprang: "บล็อกนี้ได้ ✓ แล้ว ตีซ้ำมันเลยกลับมากว้าง เห็น ✓ แล้วหยุดนะ",
  hurt: "โดนบีบแล้วเสียหัวใจบล็อกละดวง หมดสามดวงคือจบรอบ",
  turn: "จอนี้กว้างกว่าจอก่อน บล็อกเลยกลับมากว้างหมด ตีใหม่ให้พอดีเส้นนี้",
  popup: "ป๊อปอัปมาบัง! แตะที่มันสองที ให้กระเด็นไป",
  cat: "แมวมานั่งทับ! ห้ามตีแมวนะ ไปตีแถวอื่นก่อน เดี๋ยวมันลุกเอง",
  flip: "ลูกค้าเปลี่ยนจอ! เส้นประย้ายมาตรงนี้ ตีเพิ่มให้พอดีเส้นใหม่",
  noWait: "ตั้งแต่ระดับนี้ กำแพงไม่รอแล้ว พร้อมเมื่อไหร่กดเลย",
  noWaitNext: "พร้อมแล้ว",
  goOn: "ไปต่อ",
} as const;

/** Added to a row's name for screen readers. */
export const FIT_STATE = {
  over: "ล้นจอ",
  exact: "พอดี",
  small: "เล็กไป",
  popup: "ป๊อปอัปบังอยู่",
  cat: "แมวนั่งอยู่",
} as const;

export const FIT_NOTES = {
  turn: "จอหมุน! บล็อกกลับมากว้างหมดเลย",
  change: "จอใหม่! บล็อกกลับมากว้างหมดเลย",
  flip: "ลูกค้าเปลี่ยนจอ! เส้นประย้ายแล้ว",
  popIn: "ป๊อปอัปมาบัง ตีให้กระเด็น!",
  popOff: "กระเด็นไปแล้ว!",
  cat: "ห้ามตีแมว!!!",
  catIn: "แมวมานั่งทับ ไปตีแถวอื่นก่อน",
  small: "เล็กไป อ่านยาก",
  sprang: "เด้งกลับเต็มจอเลย",
  exact: "พอดี!",
  close: "เฉียดฉิว!",
  clean: "พอดีทั้งจอ!",
  early: (bonus: number) => `พอดีทั้งจอ! เสร็จก่อนเวลา +${bonus}`,
  slam: "ครบแล้ว ปิดจอเลย!",
  landSmall: "ผ่าน แต่บางบล็อกเล็กไป",
  over: (names: string) => `ล้นจอ: ${names}`,
} as const;

export const FIT_RESULT = {
  perfect: "พอดีทุกจอ!",
  won: "ผ่านทุกจอแล้ว",
  lost: "หน้าเว็บแบนแต๋",
  exact: (n: number, all: number) => `พอดี ${n} จาก ${all} บล็อก`,
  heartsLeft: (n: number) => `เหลือหัวใจ ${n} ดวง`,
  crushed: (screen: string, names: string) => `${names} ล้น${screen}`,
  newBest: "สถิติใหม่!",
} as const;

export const FIT_JAI = "เว็บเดียวต้องอยู่ได้ทุกจอ";

export const FIT_HINTS: Readonly<Record<Exclude<FitResult["hint"], "perfect">, string>> = {
  start: "แตะแถวที่ล้นเส้นประได้เลย ไม่ต้องรอ",
  watch: "มองเส้นประก่อนตี พอหน้าบล็อกยิ้มก็หยุด",
  slow: "ไม่ทันไม่เป็นไรนะ ลองกดปุ่มโหมดช้าข้างล่าง กำแพงจะเดินช้าลง",
  fast: "ไล่จากบนลงล่างทีละแถว จะไม่หลงว่าตีอันไหนไปแล้ว",
  clean: "ครบทุกแถวเมื่อไหร่ จอปิดทันที ยิ่งเหลือเวลายิ่งได้คะแนน",
};

/** Jai's word on what comes next, after levels 1 to 6 and every later one: one new thing at a time. */
const NEXT = [
  "ระดับต่อไป จอจะหมุนให้กว้างขึ้น บล็อกก็กลับมากว้างด้วย",
  "ระดับต่อไป มีป๊อปอัปมาบังด้วย",
  "ระดับต่อไป มีแมวมาป่วน",
  "ระดับต่อไป ลูกค้าจะเปลี่ยนจอกลางคัน",
  "ระดับต่อไป ป๊อปอัปมาสองรอบเลย",
  "ระดับต่อไป กำแพงไม่รอแล้วนะ มาถึงก็ดันเลย",
  "ระดับต่อไปเร็วขึ้นอีกนะ",
] as const;

export const nextLine = (from: number): string => NEXT[Math.min(from, NEXT.length) - 1];
/** After a round won with ease. */
export const FIT_QUICK = "ตีไวมาก! รอบหน้ากำแพงจะเร็วขึ้นตามมือคุณ";

/** Whether the level after this one brings something new. */
export const bringsNew = (from: number): boolean => from < NEXT.length;

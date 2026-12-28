/**
 * Thai text of the coffee shop's espresso mini-game. Game text drafted
 * 2026-12-24 for the Owner's review; it makes no claims about anyone or anything.
 * Numbers come from the rules in town/coffee/espresso.ts.
 */
import {
  DOSE_G,
  DRIP_G,
  ROAST_GRINDS,
  STOP_G,
  TARGET_G,
  TIME_MAX,
  TIME_MIN,
  type Hint,
  type LatteArt,
  type Lean,
  type Roast,
  type Step,
  type StepNote,
} from "../town/coffee/espresso.ts";

const SHOT_NAME = "สกัดช็อต";
const SHOT_HOW = `กดหยุดที่ ${STOP_G} กรัม น้ำจะไหลต่ออีก ${DRIP_G} กรัม`;

export const COFFEE_STEPS: Readonly<Record<Step, { name: string; how: string; action: string }>> = {
  grind: { name: "บดเมล็ด", how: "เลขน้อยบดละเอียด น้ำไหลช้า เลขมากบดหยาบ น้ำไหลเร็ว", action: "บดเลย" },
  spread: {
    name: "เคาะให้เรียบ",
    how: "เคาะซ้าย ผงไหลไปขวา เคาะขวา ผงไหลไปซ้าย เคาะจนผงเรียบเสมอกัน",
    action: "เรียบแล้ว",
  },
  level: { name: "เกลี่ยหน้ากาแฟ", how: "กดค้างให้ที่เกลี่ยหมุนครบรอบ แล้วปล่อยในช่วงสีเขียว", action: "กดค้างไว้" },
  tamp: { name: "แทมป์", how: "กดตอนเข็มอยู่ในช่วงสีเขียว", action: "แทมป์" },
  lock: { name: "ใส่ด้ามชง", how: "กดตอนด้ามชงตรงหัวชงพอดี", action: "ใส่ด้ามชง" },
  ready: { name: SHOT_NAME, how: SHOT_HOW, action: "เริ่มสกัด" },
  shot: { name: SHOT_NAME, how: SHOT_HOW, action: "หยุด" },
  drip: { name: SHOT_NAME, how: "น้ำหยดสุดท้ายกำลังลงแก้ว", action: "รอสักครู่" },
  result: { name: "ผลช็อต", how: "", action: "ชงใหม่" },
};

/** Jai's guided first cup, one sentence a step (town/coffee/lesson.ts). */
export const COFFEE_GUIDE = {
  grind: "แก้วแรกผมพาชงทีละขั้น ตั้งเบอร์บดตามคำแนะนำข้างล่าง แล้วกดบดเลย",
  heap: "ผงยังเป็นกอง เคาะข้างไหนก็ได้ ให้มันยุบลงก่อน",
  highLeft: "ผงสูงทางซ้าย เคาะซ้าย ให้มันไหลไปทางขวา",
  highRight: "ผงสูงทางขวา เคาะขวา ให้มันไหลไปทางซ้าย",
  even: "ผงเรียบเสมอกันแล้ว กดเรียบแล้วได้เลย",
  level: "กดปุ่มค้างไว้ให้ที่เกลี่ยหมุน พอครบรอบถึงช่วงสีเขียวแล้วปล่อย",
  tamp: "เข็มคือแรงกด จะวิ่งขึ้นลง กดแทมป์ตอนเข็มอยู่ในช่วงสีเขียว",
  lock: "ด้ามชงจะแกว่งไปมา กดตอนมันตรงหัวชง ในช่วงสีเขียว",
  ready: `ขั้นสุดท้าย กดเริ่ม แล้วกดหยุดตอนถึง ${STOP_G} กรัม น้ำจะไหลต่ออีก ${DRIP_G} กรัมเอง`,
  next: "พร้อมแล้ว",
} as const;

export const COFFEE_STEP_NUMBER: Readonly<Record<Step, number>> = {
  grind: 1,
  spread: 2,
  level: 3,
  tamp: 4,
  lock: 5,
  ready: 6,
  shot: 6,
  drip: 6,
  result: 6,
};

export const COFFEE_STEP_COUNT = 6;

export const COFFEE_NOTES: Readonly<Partial<Record<Step, Partial<Record<StepNote, string>>>>> = {
  spread: { good: "ผงเรียบสวย", under: "ผงยังไม่เรียบ" },
  level: { good: "หน้ากาแฟเรียบกริบ", under: "หมุนยังไม่ครบรอบ", over: "หมุนเกินไปหน่อย" },
  tamp: { good: "แรงกดกำลังดี", under: "กดเบาไป", over: "กดแรงไป" },
  lock: { good: "เข้าล็อกพอดี", near: "เกือบตรง มีสะดุดนิดหนึ่ง", bang: "ปัง! ด้ามชงกระแทก" },
};

export const COFFEE_HINTS: Readonly<Record<Exclude<Hint, "perfect">, string>> = {
  yieldLow: `หยุดเร็วไปหน่อย รอให้ถึง ${STOP_G} กรัมก่อนค่อยกด`,
  yieldHigh: `หยุดช้าไปนิด อย่าลืมว่าน้ำยังไหลต่ออีก ${DRIP_G} กรัมนะ`,
  spread: "น้ำไหลลงข้างเดียวเลย ผงยังไม่เรียบ เคาะให้เสมอกันก่อนนะ",
  level: "หน้ากาแฟยังไม่เรียบ ปล่อยที่เกลี่ยตอนหมุนครบรอบพอดีดูสิ",
  tamp: "แรงกดยังไม่พอดี แบบนี้เกิด channeling ง่าย ลองแทมป์ใหม่ให้ตรงจังหวะ",
  lock: "ด้ามชงเข้าไม่ตรงแบบนี้ เกิด channeling แน่ ใส่ให้ตรงจังหวะนะ",
  coarse: "เตรียมผงดีแล้ว แต่น้ำไหลเร็วไป ลองดูเบอร์บดสิ บดละเอียดขึ้นอีกนิด",
  fine: "เตรียมผงดีแล้ว แต่น้ำไหลช้าไป ลองดูเบอร์บดสิ บดหยาบขึ้นอีกนิด",
  coarseFar: "เตรียมผงดีแล้ว แต่น้ำไหลเร็วไปเยอะ บดละเอียดขึ้นอีกหลายเบอร์เลย",
  fineFar: "เตรียมผงดีแล้ว แต่น้ำไหลช้าไปเยอะ บดหยาบขึ้นอีกหลายเบอร์เลย",
};

/** Word joiners keep "3–9" on one line. */
const range = (roast: Roast) => ROAST_GRINDS[roast].join("\u2060–\u2060");

/** What the beans in the hopper ask for. */
export const COFFEE_ROASTS: Readonly<Record<Roast, string>> = {
  light: `เมล็ดคั่วอ่อน เนื้อแน่น ลองบดละเอียดแถวเบอร์ ${range("light")}`,
  medium: `เมล็ดคั่วกลาง ลองบดกลาง ๆ แถวเบอร์ ${range("medium")}`,
  dark: `เมล็ดคั่วเข้ม สกัดง่าย ลองบดหยาบแถวเบอร์ ${range("dark")}`,
};

/** Which part of that range this bag lies in. */
export const COFFEE_LEANS: Readonly<Record<Lean, string>> = {
  fine: "ถุงนี้ค่อนไปทางละเอียด",
  middle: "ถุงนี้อยู่กลางช่วงพอดี",
  coarse: "ถุงนี้ค่อนไปทางหยาบ",
};

/** A word joiner keeps the browser from breaking the line inside the word. */
const TULIP = "ทิวลิป";

/** Said on a perfect shot: the picture it earned, and the one to try for next. */
export const COFFEE_LATTE: Readonly<Record<LatteArt, (shots: number, inARow: number) => string>> = {
  swan: (_, inARow) =>
    inARow > 1 ? `หงส์ตัวที่ ${inARow} ติดกันแล้ว! ช็อตแรกเพอร์เฟ็คทุกแก้ว` : "เพอร์เฟ็คตั้งแต่ช็อตแรก! แก้วนี้ได้ลายหงส์",
  tulip: (shots) => `${shots} ช็อตได้ลาย${TULIP} ถ้าเพอร์เฟ็คตั้งแต่ช็อตแรกจะได้ลายหงส์`,
  heart: (shots) => `${shots} ช็อตได้ลายหัวใจ ถ้าจบใน 2 ช็อตจะได้ลาย${TULIP}`,
};

export const COFFEE_TEXT = {
  goal: `ผงกาแฟ ${DOSE_G} กรัม ให้ได้น้ำกาแฟ ${TARGET_G} กรัม ใน ${TIME_MIN}–${TIME_MAX} วินาที`,
  back: "กลับร้าน",
  again: "เล่นอีกรอบ",
  grind: "เบอร์บด",
  grindShort: "เบอร์",
  grindDown: "ลดเบอร์บด",
  grindUp: "เพิ่มเบอร์บด",
  tapLeft: "เคาะซ้าย",
  tapRight: "เคาะขวา",
  time: "เวลา",
  secondsUnit: "วิ",
  liquid: "น้ำกาแฟ",
  gramsUnit: "กรัม",
  previous: "ช็อตก่อน",
  shotsUnit: "ช็อต",
  /** Beside the record in shots. */
  longestRun: (run: number) => `หงส์ติดกัน ${run} แก้ว`,
  /** On the next cup after first-shot perfect ones. */
  busy: (inARow: number) => `ช็อตแรกเพอร์เฟ็คติดกัน ${inARow} แก้ว ร้านเริ่มยุ่ง จังหวะเร็วขึ้นแล้วนะ`,
  /** A bad puck can hide a grind that is too fine. */
  masked: "เวลาดูพอดีเพราะน้ำเจอทางลัด ถ้าผงแน่นดี เบอร์นี้จะช้าไป ลองบดหยาบขึ้นด้วยนะ",
  puckOk: "ผงกาแฟแน่นเสมอกัน",
  puckBad: "เกิด channeling จากขั้น",
  perfect: "เพอร์เฟ็คช็อต!",
  /** Owner's words (2026-12-24), said before the hint on a shot that passes or is perfect. */
  praise: "กว่าจะสกัดช็อตที่ดีออกมาได้มันเหนื่อยใช่มั้ยล่า",
  pass: "ผ่าน แต่ยังไม่เพอร์เฟ็ค",
  under: "ช็อตอันเดอร์",
  over: "ช็อตโอเวอร์",
  offWeight: "น้ำหนักยังไม่ตรง",
} as const;

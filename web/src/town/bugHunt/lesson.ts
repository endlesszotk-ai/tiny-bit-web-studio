// Jai's short drill before the first Bug Hunt (Owner, 2026-12-25: "อยากให้เพิ่ม tutorial
// ตอนต้น กับทุกเกมเลย แค่ครั้งแรก"): walk, attack, dash, dodge, charge, each done once while no bug is
// in town, with the words for the hand that plays. Rules and numbers of the fight stay as
// they are. Uses the shared guide (games/guide.ts); pure.
import type { GuideStep } from "../games/guide.ts";

/** "1" once the drill was finished or skipped on this device. */
export const DRILL_KEY = "tinybit-town-bughunt-drill";

export interface DrillState {
  /** The on-screen buttons show. */
  touch: boolean;
  /** How long this hero holds for a charge, in seconds. */
  hold: number;
  /** This hero has shields over the hearts. */
  shields: boolean;
  /** Tiles walked. */
  walked: number;
  swings: number;
  dashes: number;
  /** Something solid stands right ahead: a dash would do nothing. */
  walled: boolean;
  dodges: number;
  /** Let go before the charge was full. */
  early: boolean;
  charges: number;
}

export const newDrill = (touch: boolean, hold: number, shields = false): DrillState => ({ touch, hold, shields, walked: 0, swings: 0, dashes: 0, walled: false, dodges: 0, early: false, charges: 0 });

/** What a step points at among the on-screen buttons. */
export type DrillTarget = "stick" | "attack" | "dash" | "dodge";

export const DRILL_TEXT = {
  offer: "รับ แล้วสอนวิธีสู้ด้วย",
  go: "ลุยเลย",
  walk: (touch: boolean) => `ซ้อมก่อนบั๊กมา! ${touch ? "ลากนิ้วฝั่งซ้ายของจอเพื่อเดิน" : "กดลูกศรค้างไว้เพื่อเดิน"}`,
  attack: (touch: boolean) => (touch ? "แตะปุ่มอาวุธหนึ่งที เพื่อโจมตี" : "กด X หนึ่งที เพื่อโจมตี"),
  dash: (touch: boolean) => `${touch ? "แตะปุ่มแดช" : "กด Shift"} เพื่อพุ่งหนีไปไกล ๆ ตอนโดนรุม`,
  walled: (touch: boolean) => `ข้างหน้ามีของขวาง เดินไปที่โล่ง ๆ แล้ว${touch ? "แตะปุ่มแดช" : "กด Shift"}`,
  dodge: (touch: boolean) => `${touch ? "แตะปุ่มหลบ" : "กด C"} เพื่อกลิ้งหลบสั้น ๆ ตอนโดนประชิด`,
  charge: (touch: boolean, hold: number) => `ท่าแรงสุด: ${touch ? "กดปุ่มอาวุธ" : "กด X"} ค้างไว้ ${hold} วิ แล้วปล่อย`,
  early: (hold: number) => `ปล่อยเร็วไปนิด กดค้างให้ครบ ${hold} วิ แล้วค่อยปล่อย`,
  ready: (shields: boolean) => `เก่งมาก! โดนบั๊กแตะจะเสีย${shields ? "โล่สีเขียวก่อน" : ""}หัวใจ ถอยไปตีไปนะ`,
} as const;

export const DRILL: readonly GuideStep<DrillState, DrillTarget>[] = [
  { id: "walk", runs: true, say: (s) => DRILL_TEXT.walk(s.touch), at: () => "stick", done: (s, from) => s.walked - from.walked >= 1.5 },
  { id: "attack", runs: true, say: (s) => DRILL_TEXT.attack(s.touch), at: () => "attack", done: (s, from) => s.swings + s.charges > from.swings + from.charges },
  { id: "dash", runs: true, say: (s) => (s.walled ? DRILL_TEXT.walled : DRILL_TEXT.dash)(s.touch), at: () => "dash", done: (s, from) => s.dashes > from.dashes },
  { id: "dodge", runs: true, say: (s) => DRILL_TEXT.dodge(s.touch), at: () => "dodge", done: (s, from) => s.dodges > from.dodges },
  {
    id: "charge",
    runs: true,
    say: (s) => (s.early ? DRILL_TEXT.early(s.hold) : DRILL_TEXT.charge(s.touch, s.hold)),
    at: () => "attack",
    done: (s, from) => s.charges > from.charges,
  },
  { id: "ready", say: (s) => DRILL_TEXT.ready(s.shields), next: DRILL_TEXT.go, done: () => false },
];

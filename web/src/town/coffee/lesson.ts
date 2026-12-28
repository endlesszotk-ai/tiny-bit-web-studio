/**
 * Jai's guided first cup (docs/MINIGAMES_TEACHING.md; Owner, 2026-12-25: "อยากให้เพิ่ม tutorial
 * ตอนต้น กับทุกเกมเลย แค่ครั้งแรก"). Where a needle swings it stands still until the player is ready.
 */
import { COFFEE_GUIDE as SAY } from "../../data/coffeeGame.ts";
import type { GuideStep } from "../games/guide.ts";
import type { StageRect } from "../games/shell.ts";
import { EVEN, unevenness, type CoffeeState, type Step } from "./espresso.ts";

type Led = Extract<Step, "grind" | "spread" | "level" | "tamp" | "lock" | "ready">;
/** What to look at in each step, in stage pixels of the narrow picture. */
const LOOK_AT: Readonly<Record<Exclude<Led, "ready">, StageRect>> = {
  grind: { x: 64, y: 32, w: 32, h: 32 },
  spread: { x: 34, y: 40, w: 96, h: 40 },
  level: { x: 58, y: 4, w: 56, h: 24 },
  tamp: { x: 126, y: 28, w: 24, h: 22 },
  lock: { x: 60, y: 98, w: 40, h: 20 },
};

/** What the powder needs next: a tap on one side sends it to the other. */
const sayOfBed = ({ bed }: CoffeeState): string => {
  if (unevenness(bed) <= EVEN) return SAY.even;
  return bed.tilt > 0.1 ? SAY.highRight : bed.tilt < -0.1 ? SAY.highLeft : SAY.heap;
};

/** A step of the lesson lasts as long as the step of the game it speaks of. */
const during = (step: Led) =>
  ({ id: step, when: (s: CoffeeState) => s.step === step, done: (s: CoffeeState) => s.step !== step, opening: true }) as const;

export const LESSON: readonly GuideStep<CoffeeState, StageRect>[] = [
  { ...during("grind"), say: SAY.grind, at: () => LOOK_AT.grind, runs: true },
  { ...during("spread"), say: sayOfBed, at: () => LOOK_AT.spread, runs: true },
  { ...during("level"), say: SAY.level, at: () => LOOK_AT.level, runs: true },
  { ...during("tamp"), say: SAY.tamp, at: () => LOOK_AT.tamp, next: SAY.next },
  { ...during("lock"), say: SAY.lock, at: () => LOOK_AT.lock, next: SAY.next },
  { ...during("ready"), say: SAY.ready, at: () => "main", runs: true },
];

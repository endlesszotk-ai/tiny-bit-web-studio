/**
 * Jai's guided first print (docs/MINIGAMES_TEACHING.md): from the film to the
 * picture on the wall with the clock waiting at every step, then one sentence
 * for each new thing, one to a print.
 */
import { DARKROOM_GUIDE as SAY } from "../../../data/games/darkroom.ts";
import type { GuideStep } from "../guide.ts";
import { FIRST, developReady, type DarkroomState } from "./logic.ts";
import type { DarkTarget } from "./renderer.ts";

const right = (s: DarkroomState) => s.pick === s.ideal;
const past = (...steps: DarkroomState["step"][]) => (s: DarkroomState) => !steps.includes(s.step);
const at = (step: DarkroomState["step"]) => (s: DarkroomState) => s.step === step;
/** What is said of a test print that is not the one. */
export const wrongPrint = (s: DarkroomState) => ((s.pick ?? 0) < s.ideal ? SAY.pale : SAY.dark);

export const LESSON: readonly GuideStep<DarkroomState, DarkTarget>[] = [
  { id: "film", can: at("film"), say: SAY.film, at: () => "main", done: past("film") },
  {
    id: "pick",
    can: at("strip"),
    say: (s) => (s.pick === null || right(s) ? SAY.pick : wrongPrint(s)),
    keys: SAY.pickKeys,
    at: () => "tests",
    done: (s) => right(s) || s.step !== "strip",
  },
  { id: "use", can: at("strip"), say: (s) => (right(s) ? SAY.use : wrongPrint(s)), at: (s) => (right(s) ? "main" : "tests"), done: past("strip") },
  {
    id: "light",
    say: (s) => (s.tooSoon && !s.lit ? SAY.more : SAY.light),
    keys: SAY.holdKeys,
    at: (s) => (s.lit ? "bar" : "main"),
    runs: true,
    done: past("expose"),
  },
  { id: "rock", say: SAY.rock, keys: SAY.rockKeys, at: () => "tray", runs: true, done: (s) => s.rocks > 0 || s.step === "result" },
  { id: "again", say: SAY.again, keys: SAY.rockKeys, at: () => "tray", runs: true, done: (s) => developReady(s) || s.step === "result" },
  { id: "lift", say: SAY.lift, at: () => "main", runs: true, done: past("develop") },
  { id: "tray", when: (s) => s.step === "slide" && s.level === FIRST.tray, say: SAY.tray, at: () => "bar", next: SAY.ready, done: (s) => s.rocks > 0 },
  { id: "cat", can: at("develop"), when: (s) => s.leak.phase === "open", say: SAY.cat, at: () => "main", done: (s) => s.leak.phase !== "open" },
  { id: "lamp", when: (s) => s.step === "expose" && s.level === FIRST.lamp, say: SAY.lamp, keys: SAY.holdKeys, at: () => "main", runs: true, done: past("expose") },
  { id: "quick", when: (s) => s.step === "expose" && s.level === FIRST.quick, say: SAY.quick, at: () => "bar", next: SAY.ready, done: (s) => s.lit },
];

const OPENING = LESSON.filter((step) => !step.when).map(({ id }) => id);

/** Where a visitor starts: the guided print until it is done, then after the last new thing they have met. */
export function levelOf(seen: readonly string[]): number {
  if (!OPENING.every((id) => seen.includes(id))) return 0;
  const met = (["tray", "cat", "lamp", "quick"] as const).filter((id) => seen.includes(id)).map((id) => FIRST[id]);
  return Math.max(FIRST.tray, ...met);
}

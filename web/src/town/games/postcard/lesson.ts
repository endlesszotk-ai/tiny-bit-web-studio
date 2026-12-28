/**
 * Jai's guided first card (docs/MINIGAMES_TEACHING.md): one photo, a few words,
 * a stamp and a postmark, each waiting for the player; then one sentence for
 * each new thing, one to a card.
 */
import { POSTCARD_GUIDE as SAY } from "../../../data/games/postcard.ts";
import type { GuideStep } from "../guide.ts";
import { FIRST, catReady, type PostcardState } from "./logic.ts";
import type { CardTarget } from "./renderer.ts";

const past = (step: PostcardState["step"]) => (s: PostcardState) => s.step !== step;
const at = (step: PostcardState["step"]) => (s: PostcardState) => s.step === step;

export const LESSON: readonly GuideStep<PostcardState, CardTarget>[] = [
  { id: "hello", can: at("hello"), say: SAY.hello, at: () => "main", done: past("hello") },
  { id: "frame", say: SAY.frame, at: () => "frame", runs: true, done: (s) => catReady(s) || s.step !== "shoot" },
  { id: "shoot", say: (s) => (s.cue === null && s.shots.length === 0 ? SAY.shoot : SAY.got), keys: SAY.shootKeys, at: (s) => (s.cue === null && s.shots.length === 0 ? "main" : null), runs: true, done: past("shoot") },
  { id: "write", can: at("write"), say: SAY.write, at: () => null, done: past("write") },
  { id: "stamp", can: at("stamp"), say: SAY.stamp, at: () => "stamp", done: past("stamp") },
  { id: "mark", say: SAY.mark, at: () => "main", runs: true, done: (s) => s.mark !== null || s.step !== "mark" },
  { id: "film", when: (s) => s.step === "shoot" && s.level === FIRST.film, say: SAY.film, keys: SAY.walkKeys, next: SAY.ready, done: () => false },
  { id: "choices", when: (s) => s.step === "shoot" && s.level === FIRST.choices, say: SAY.choices, next: SAY.ready, done: () => false },
  { id: "album", when: (s) => s.step === "shoot" && s.level === FIRST.album, say: SAY.album, next: SAY.ready, done: () => false },
  { id: "swing", when: (s) => s.step === "mark" && s.level === FIRST.swing, say: SAY.swing, at: () => "main", next: SAY.ready, done: () => false },
];

const OPENING = LESSON.filter((step) => !step.when).map(({ id }) => id);

/** Where a visitor starts: the guided card until it is done, then after the last new thing they have met. */
export function levelOf(seen: readonly string[]): number {
  if (!OPENING.every((id) => seen.includes(id))) return 0;
  const met = (["film", "choices", "album", "swing"] as const).filter((id) => seen.includes(id)).map((id) => FIRST[id]);
  return Math.max(FIRST.film, ...met);
}

/**
 * Jai's guided play in the guild (docs/MINIGAMES_TEACHING.md): what a block that is too wide
 * is, what a hit does, what the wall means, and later one sentence for each new thing the
 * first time it comes.
 */
import { FIT_GUIDE as SAY } from "../../../data/games/fitscreen.ts";
import type { GuideStep } from "../guide.ts";
import { FIRST, ROWS, catOn, fitOf, hitsLeft, lineOf, popupOn, screenOf, type FitEvent, type FitState } from "./logic.ts";
import type { FitTarget } from "./renderer.ts";

const fits = (s: FitState) => ROWS.map((_, row) => fitOf(row, s.shapes[row], lineOf(s)));
const rowThatIs = (s: FitState, fit: "over" | "small") => {
  const row = fits(s).indexOf(fit);
  return row < 0 ? null : row;
};
const exact = (s: FitState) => fits(s).filter((f) => f === "exact").length;
const rowWithMore = (s: FitState) => {
  const row = ROWS.findIndex((_, i) => hitsLeft(i, s.shapes[i], lineOf(s)) > 1);
  return row < 0 ? null : row;
};
/** The last thing that happened was a hit on a block that did fit. */
const tooMuch = (s: FitState) => s.events.find((e) => e.kind === "hit" && (e.fit === "small" || e.to > e.from)) as Extract<FitEvent, { kind: "hit" }> | undefined;
/** The surprise has landed where it stays: the clock stops there, so no sooner. */
const SETTLED_S = 0.25;
/** A block hears the hammer. */
const canHit = (s: FitState) => s.phase === "ready" || (s.phase === "run" && !s.slam);
const hitAgain = (s: FitState, from: FitState) => s.hits > from.hits || s.phase !== from.phase;

export const LESSON: readonly GuideStep<FitState, FitTarget>[] = [
  { id: "block", can: canHit, say: SAY.block, keys: SAY.blockKeys, at: () => 0, done: hitAgain },
  {
    id: "fit",
    can: canHit,
    say: (s) => (rowThatIs(s, "small") !== null ? SAY.small : fits(s)[0] === "over" ? SAY.again : SAY.fit),
    keys: SAY.blockKeys,
    at: (s) => rowThatIs(s, "small") ?? rowThatIs(s, "over"),
    // The button fits from the start: two more, so the third is the player's own.
    done: (s) => exact(s) >= 3 && rowThatIs(s, "small") === null,
  },
  { id: "wall", say: SAY.wall, at: () => "wall", next: SAY.wallNext, done: (s) => s.phase !== "run" || s.slam },
  { id: "hurt", when: (s) => s.phase === "land" && s.fits!.includes("over"), say: SAY.hurt, at: () => "hearts", next: SAY.goOn, done: () => false },
  {
    id: "count",
    can: canHit,
    when: (s) => s.waits && s.index > 0 && rowWithMore(s) !== null,
    say: (s) => SAY.count(hitsLeft(rowWithMore(s) ?? 0, s.shapes[rowWithMore(s) ?? 0], lineOf(s))),
    at: rowWithMore,
    done: hitAgain,
  },
  { id: "tooMuch", when: (s) => s.phase === "run" && tooMuch(s) !== undefined, say: (s) => (tooMuch(s)?.fit === "small" ? SAY.tooSmall : SAY.sprang), at: (s) => s.row, next: SAY.goOn, done: () => false },
  { id: "turn", can: canHit, when: (s) => s.phase === "run" && s.index > 0 && screenOf(s).fresh, say: SAY.turn, at: () => "line", done: hitAgain },
  { id: "popup", can: canHit, when: (s) => popupOn(s) && s.t >= screenOf(s).popup!.at + SETTLED_S, say: SAY.popup, at: () => "popup", done: (s) => !popupOn(s) },
  { id: "cat", when: (s) => catOn(s) !== null && s.t >= screenOf(s).cat!.from + SETTLED_S, say: SAY.cat, at: catOn, next: SAY.goOn, done: () => false },
  {
    id: "flip",
    when: (s) => s.phase === "run" && s.t >= (screenOf(s).decoy?.until ?? Infinity),
    say: SAY.flip,
    at: () => "line",
    next: SAY.goOn,
    done: () => false,
  },
  { id: "noWait", when: (s) => s.phase === "run" && s.level >= FIRST.noWait, say: SAY.noWait, at: () => "wall", next: SAY.noWaitNext, done: () => false },
];

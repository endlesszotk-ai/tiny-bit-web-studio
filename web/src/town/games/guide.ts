/**
 * Jai's guided first play (docs/MINIGAMES_TEACHING.md, Owner 2026-12-25: "สอนเล่นเนียนๆ
 * ยูสเซอร์ไม่งง"): one step at a time inside the real game. A step ends when the player has
 * done it, never by the clock. Pure: no React, no DOM, no storage.
 */

/** How long a step that comes as a surprise ignores the player, who may still be tapping. */
export const GUIDE_GUARD_MS = 700;

/**
 * What a step does to the game's clock. It may hold it only while the player can really end the
 * step: by its own button, or because what it asks for can be done now (review of PR #87: the
 * shop's front was coming down, so no card could be hung, and Jai held the clock for one).
 */
type Clock<S> =
  /** The game's clock goes on meanwhile. */
  | { runs: true; can?: undefined; next?: string }
  /** For a fact with nothing to do: the main button carries this label and ends the step. */
  | { next: string; runs?: undefined; can?: undefined }
  /** What it asks for can be done now. While it cannot, the step is off the screen, waits its turn, and the clock runs. */
  | { can: (state: S) => boolean; runs?: undefined; next?: undefined };

/** `S` is the game's state, `T` whatever the game can point at. */
export type GuideStep<S, T = never> = Clock<S> & {
  id: string;
  /** Jai's sentence: what to do, in about 12 words. */
  say: string | ((state: S) => string);
  /** Shown under it where there is a mouse or keyboard. */
  keys?: string;
  /** What gets the frame and the arrow; "main" is the main button. */
  at?: (state: S) => T | "main" | null;
  /**
   * Without it the step is part of the opening and comes as soon as the ones above it are done.
   * With it the step waits for its moment, in whatever level that comes.
   */
  when?: (state: S) => boolean;
  /** Its moment lies in the first round: "ข้ามสอน" ends it too. */
  opening?: true;
  /** The player has done it; `from` is the state in which the step began. */
  done: (state: S, from: S) => boolean;
};

export interface Lesson<S> {
  seen: readonly string[];
  now: { id: string; from: S } | null;
}

const canNow = <S, T>(step: GuideStep<S, T>, state: S): boolean => step.can?.(state) ?? true;
const inOpening = <S, T>(s: GuideStep<S, T>): boolean => !s.when || s.opening === true;

type Steps<S, T> = readonly GuideStep<S, T>[];

export const stepNow = <S, T>(steps: Steps<S, T>, lesson: Lesson<S>): GuideStep<S, T> | null =>
  steps.find(({ id }) => id === lesson.now?.id) ?? null;

/** Does the step on screen hold the game's clock? */
export function lessonHolds<S, T>(steps: Steps<S, T>, lesson: Lesson<S>): boolean {
  const step = stepNow(steps, lesson);
  return step !== null && !step.runs;
}

/** Moves on as far as the state allows; the same object when nothing changes. */
export function lessonAfter<S, T>(steps: Steps<S, T>, lesson: Lesson<S>, state: S): Lesson<S> {
  let { seen, now } = lesson;
  const step = stepNow(steps, lesson);
  if (now && step?.done(state, now.from)) {
    seen = [...seen, now.id];
    now = null;
  } else if (step && !canNow(step, state)) now = null;
  if (now) return lesson;
  for (const next of steps) {
    if (seen.includes(next.id) || !(next.when?.(state) ?? true)) continue;
    // A player ahead of Jai has done it already: not a word about it.
    if (next.done(state, state)) seen = [...seen, next.id];
    else if (canNow(next, state)) return { seen, now: { id: next.id, from: state } };
  }
  return seen === lesson.seen && now === lesson.now ? lesson : { seen, now: null };
}

/** The step's own button. */
export const lessonNext = <S, T>(steps: Steps<S, T>, lesson: Lesson<S>, state: S): Lesson<S> =>
  lesson.now ? lessonAfter(steps, { seen: [...lesson.seen, lesson.now.id], now: null }, state) : lesson;

/** "ข้ามสอน": the opening is over; a new thing in a later level still gets its sentence. */
export function lessonSkip<S, T>(steps: Steps<S, T>, lesson: Lesson<S>): Lesson<S> {
  const over = steps.filter((s) => inOpening(s) || s.id === lesson.now?.id).map((s) => s.id);
  return { seen: [...new Set([...lesson.seen, ...over])], now: null };
}

/** What to remember on the device: an opening left halfway starts over next time. */
export function lessonKept<S, T>(steps: Steps<S, T>, seen: readonly string[]): readonly string[] {
  const opening = steps.filter(inOpening);
  if (opening.every((s) => seen.includes(s.id))) return seen;
  return seen.filter((id) => !opening.some((s) => s.id === id));
}

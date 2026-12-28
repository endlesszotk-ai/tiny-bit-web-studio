/**
 * Plays a mini-game at random with Jai's lesson beside it, as the window does (`GameShell`,
 * `useGuide`): while a step holds the clock no time passes for the rules, and "ข้ามสอน" is
 * never pressed. Whenever the clock is held, some allowed press must lead on.
 */
import { lessonAfter, lessonHolds, lessonNext, stepNow, type GuideStep, type Lesson } from "../../town/games/guide.ts";
import { mulberry32 } from "../../town/games/kit.ts";

export type Rand = () => number;
/** One press; what is not allowed now gives back the same state. */
export type Move<S> = (s: S, held: boolean, rand: Rand) => S;

export interface Table<S, T> {
  steps: readonly GuideStep<S, T>[];
  tick: (s: S, dt: number, rand: Rand) => S;
  /** Everything but the main button. */
  moves: readonly Move<S>[];
  main: Move<S>;
  /** What someone who has understood would press now; the same state: only watch. */
  right: Move<S>;
  /** Here the game goes on without the player: seconds of a running clock until it must have. */
  goesOn?: { while: (s: S) => string | null; seconds: number };
}

export interface Played {
  /** Steps that held the clock, by name. */
  held: ReadonlySet<string>;
  /** Presses looked at while the clock was held. */
  looks: number;
  presses: number;
}

const DT = 1 / 20;
/** Before a held clock counts as stuck: right presses in a row, then every row of presses this long. */
const RIGHT = 40;
const FAR = 6;
const MANY = 3000;

/** Is there a row of allowed presses after which the step is done, or no longer holds the clock? */
export function leadsOn<S, T>({ steps, moves, main, right }: Table<S, T>, state: S, lesson: Lesson<S>): boolean {
  if (stepNow(steps, lesson)?.next !== undefined) return true;
  const over = (s: S) => {
    const after = lessonAfter(steps, lesson, s);
    return !lessonHolds(steps, after) || after.seen.length > lesson.seen.length;
  };
  let straight = state;
  for (let i = 0; i < RIGHT; i += 1) {
    const next = right(straight, true, mulberry32(7));
    if (next === straight) break;
    if (over(next)) return true;
    straight = next;
  }
  const met = new Set([JSON.stringify(state)]);
  let edge = [state];
  for (let far = 0; far < FAR && edge.length > 0 && met.size < MANY; far += 1) {
    const beyond: S[] = [];
    for (const s of edge) {
      for (const move of [...moves, main]) {
        const next = move(s, true, mulberry32(7));
        if (next === s) continue;
        if (over(next)) return true;
        const key = JSON.stringify(next);
        if (met.has(key)) continue;
        met.add(key);
        beyond.push(next);
      }
    }
    edge = beyond;
  }
  return false;
}

/** How many presses are the right one: a hand is clever for a while, then careless, so that it gets far and still does odd things there. */
const WITS = [0.3, 0.6, 0.9, 1] as const;
const MOOD_SECONDS = 7;

/** Throws where the player would be stuck. */
export function playAtRandom<S, T>(table: Table<S, T>, start: S, seen: readonly string[], seed: number, seconds: number, look?: (s: S) => void): Played {
  const { steps, moves, main, right, tick, goesOn } = table;
  const rand = mulberry32(seed);
  let wit = 1;
  const rest = 0.3 + 1.4 * rand();
  const heldBy = new Set<string>();
  let state = start;
  let lesson: Lesson<S> = lessonAfter(steps, { seen, now: null }, state);
  let [looks, presses, wait, alone, mood] = [0, 0, rest, 0, 0];
  let checked: S | null = null;
  let place: string | null = null;
  const to = (next: S) => {
    if (next === state) return;
    state = next;
    look?.(state);
    lesson = lessonAfter(steps, lesson, state);
  };
  for (let t = 0; t < seconds; t += DT) {
    const held = lessonHolds(steps, lesson);
    if (held && state !== checked) {
      checked = state;
      looks += 1;
      heldBy.add(lesson.now!.id);
      if (!leadsOn(table, state, lesson)) throw new Error(`seed ${seed}, ${t.toFixed(1)} s: "${lesson.now!.id}" holds the clock and no press leads on`);
    }
    if (goesOn && !held) {
      const now = goesOn.while(state);
      alone = now !== null && now === place ? alone + DT : 0;
      place = now;
      if (alone > goesOn.seconds) throw new Error(`seed ${seed}, ${t.toFixed(1)} s: the clock runs and ${now} never ends`);
    }
    to(tick(state, held ? 0 : DT, rand));
    wait -= DT;
    mood -= DT;
    if (mood <= 0) [wit, mood] = [WITS[Math.floor(rand() * WITS.length)], MOOD_SECONDS * (0.5 + rand())];
    if (wait > 0) continue;
    wait = rest * (0.3 + 1.4 * rand());
    presses += 1;
    const step = stepNow(steps, lesson);
    if (step?.next !== undefined && (step.when !== undefined || rand() < 0.4)) lesson = lessonNext(steps, lesson, state);
    else if (rand() < wit) to(right(state, lessonHolds(steps, lesson), rand));
    else {
      const all = step?.next !== undefined ? moves : [...moves, main];
      to(all[Math.floor(rand() * all.length)](state, lessonHolds(steps, lesson), rand));
    }
  }
  return { held: heldBy, looks, presses };
}

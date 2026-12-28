import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { GameProps } from "./gameProps";
import {
  GUIDE_GUARD_MS,
  lessonAfter,
  lessonHolds,
  lessonKept,
  lessonNext,
  lessonSkip,
  stepNow,
  type GuideStep,
  type Lesson,
} from "@/town/games/guide";
import type { StageRect } from "@/town/games/shell";

/** What GameShell shows of the guided play; null when there is nothing to teach. */
export interface GuideView {
  step: string;
  say: string;
  keys?: string;
  portrait: ReactNode;
  /** `plain`: the frame alone, for a row to choose from, where an arrow would point at one of them. */
  at: (StageRect & { plain?: boolean }) | "main" | null;
  next?: string;
  onNext: () => void;
  onSkip: () => void;
  /** The game's clock stands still. Read live. */
  holds: () => boolean;
  /** A surprise that is only to be read: nothing else is heard until its button is pressed. */
  firm: boolean;
  /** "ข้ามสอน" has something to skip. */
  skips: boolean;
  /** A surprise has only just come up: the player's taps still mean the moment before. Read live. */
  deaf: () => boolean;
}

/**
 * Runs a game's lesson (town/games/guide.ts). `state` is the game's state as
 * rendered; call `check` with every new one. `rectOf` turns what a step points
 * at into a rectangle of the stage.
 */
export function useGuide<S, T>(
  { taught, onTaught, portrait }: Pick<GameProps, "taught" | "onTaught" | "portrait">,
  steps: readonly GuideStep<S, T>[],
  state: S,
  rectOf: (target: T) => StageRect & { plain?: boolean },
) {
  const [lesson, setLesson] = useState<Lesson<S>>(() => lessonAfter(steps, { seen: taught, now: null }, state));
  const live = useRef(lesson);
  const newest = useRef(state);
  /** When a step came up in the middle of play. */
  const surpriseAt = useRef(-Infinity);
  const latest = useRef(onTaught);
  useEffect(() => {
    latest.current = onTaught;
  });

  const put = useCallback(
    (next: Lesson<S>) => {
      const before = live.current;
      if (next === before) return;
      live.current = next;
      setLesson(next);
      const step = stepNow(steps, next);
      if (next.now?.id !== before.now?.id && step && !step.runs && (step.when || step.next)) surpriseAt.current = performance.now();
      if (next.seen !== before.seen) latest.current(lessonKept(steps, next.seen));
    },
    [steps],
  );
  const check = useCallback(
    (now: S) => {
      newest.current = now;
      put(lessonAfter(steps, live.current, now));
    },
    [put, steps],
  );
  /** Teaches everything again, from this state on. */
  const replay = useCallback((from: S) => put(lessonAfter(steps, { seen: [], now: null }, from)), [put, steps]);

  const step = stepNow(steps, lesson);
  const target = step?.at?.(state) ?? null;
  const at = target === null || target === "main" ? target : rectOf(target as T);
  const view: GuideView | null = step && {
    step: step.id,
    say: typeof step.say === "string" ? step.say : step.say(state),
    keys: step.keys,
    portrait,
    at: at as GuideView["at"],
    next: step.next,
    skips: step.next === undefined || step.when === undefined || step.opening === true,
    firm: step.next !== undefined && step.when !== undefined,
    onNext: () => put(lessonNext(steps, live.current, newest.current)),
    onSkip: () => put(lessonSkip(steps, live.current)),
    holds: () => lessonHolds(steps, live.current),
    deaf: () => performance.now() - surpriseAt.current < GUIDE_GUARD_MS,
  };
  return { view, target, seen: lesson.seen, check, replay };
}

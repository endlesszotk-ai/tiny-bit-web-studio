"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SHELL_TEXT } from "@/data/games/shell";
import { DRILL, type DrillState, type DrillTarget } from "@/town/bugHunt/lesson";
import { useGuide } from "./games/useGuide";
import styles from "./QuestBar.module.css";

export interface QuestDrillProps {
  portrait: ReactNode;
  /** What the hero has done so far; a new object with every change. Read live. */
  getState: () => DrillState;
  /** The on-screen button to point at. */
  onPoint: (target: DrillTarget | null) => void;
  /** Done or skipped: the bugs may come. */
  onDone: () => void;
  /** Behind the pause card: out of sight, the step is kept. */
  paused: boolean;
}

const NOTHING: readonly string[] = [];
const nowhere = () => ({ x: 0, y: 0, w: 0, h: 0 });

/** Jai's drill before the first fight (town/bugHunt/lesson.ts), under the quest bar. */
export default function QuestDrill({ portrait, getState, onPoint, onDone, paused }: QuestDrillProps) {
  const [state, setState] = useState(getState);
  const { view, check } = useGuide({ taught: NOTHING, onTaught: () => undefined, portrait }, DRILL, state, nowhere);
  const latest = useRef({ getState, onPoint, onDone });
  useEffect(() => {
    latest.current = { getState, onPoint, onDone };
  });

  useEffect(() => {
    let frame = 0;
    const look = () => {
      const now = latest.current.getState();
      setState(now);
      check(now);
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [check]);

  const step = view?.step ?? null;
  useEffect(() => {
    if (step === null) latest.current.onDone();
    else latest.current.onPoint((DRILL.find(({ id }) => id === step)?.at?.(latest.current.getState()) as DrillTarget | undefined) ?? null);
  }, [step]);
  useEffect(() => () => latest.current.onPoint(null), []);

  if (!view || paused) return null;
  return (
    <div className={styles.drill} data-drill={view.step}>
      <span className={styles.drillFace} aria-hidden="true">
        {portrait}
      </span>
      <p role="status" aria-live="polite">
        {view.say}
      </p>
      <span className={styles.drillButtons}>
        {view.next && (
          <button type="button" className={styles.primary} onClick={view.onNext} autoFocus>
            {view.next}
          </button>
        )}
        {!view.next && (
          <button type="button" className={styles.exit} style={{ whiteSpace: "nowrap" }} onClick={view.onSkip}>
            {SHELL_TEXT.skipGuide}
          </button>
        )}
      </span>
    </div>
  );
}

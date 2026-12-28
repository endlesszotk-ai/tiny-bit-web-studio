"use client";

/** Full-screen frame for the fountain night scenes (festival and lantern lighting). Leave it any time. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isTopModal, trapTabKey } from "@/lib/focusTrap";
import styles from "./Festival.module.css";

export interface FestivalProps {
  label: string;
  leave: string;
  lines: readonly (readonly [number, string])[];
  opening?: readonly (readonly [number, string])[];
  openingSeconds?: number;
  scene: (on: { onLine(i: number): void; onDone(): void }) => ReactNode;
  /** It ran to its end, or the player left before. */
  onEnd: (done: boolean) => void;
}

export default function Festival({ label, leave, lines, opening, openingSeconds, scene, onEnd }: FestivalProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const leaveRef = useRef<HTMLButtonElement | null>(null);
  const onEndRef = useRef(onEnd);
  const endedRef = useRef(false);
  const hasOpening = Boolean(opening && opening.length > 0 && (openingSeconds ?? 0) > 0);
  const [line, setLine] = useState(0);
  const [openingDone, setOpeningDone] = useState(!hasOpening);
  const [openingLine, setOpeningLine] = useState(0);

  useEffect(() => {
    onEndRef.current = onEnd;
  });

  useEffect(() => {
    if (!hasOpening || !opening || !openingSeconds) return;
    const timers: number[] = [];
    for (let i = 1; i < opening.length; i += 1) {
      const delayMs = Math.max(0, opening[i][0] * 1000);
      timers.push(window.setTimeout(() => setOpeningLine(i), delayMs));
    }
    timers.push(window.setTimeout(() => setOpeningDone(true), openingSeconds * 1000));
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [hasOpening, opening, openingSeconds]);

  useEffect(() => {
    const endOnce = (done: boolean) => {
      if (endedRef.current) return;
      endedRef.current = true;
      onEndRef.current(done);
    };
    leaveRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || !isTopModal(root)) return;
      if (e.key === "Escape") endOnce(false);
      // Key repeat from the Enter that opened the scene must not press the leave button.
      if (e.key === "Enter" && e.repeat) e.preventDefault();
      // The way out is the only button here; Tab must not reach the town's buttons underneath.
      if (e.key === "Tab") {
        trapTabKey(e, root);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const leaveOnce = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEnd(false);
  };

  const doneOnce = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEndRef.current(true);
  };

  const statusText = openingDone
    ? lines[Math.max(0, line)][1]
    : (opening?.[Math.max(0, openingLine)]?.[1] ?? "");

  return (
    <div ref={rootRef} tabIndex={-1} className={styles.root} role="dialog" aria-modal="true" aria-label={label}>
      {openingDone && scene({ onLine: setLine, onDone: doneOnce })}
      <button ref={leaveRef} type="button" className={styles.leave} onClick={leaveOnce}>
        {leave}
      </button>
      <p className={styles.line} role="status">
        {statusText}
      </p>
    </div>
  );
}

"use client";

/**
 * Game-style loading screen for the lab town (Owner, 2026-12-17): about three
 * seconds with a progress bar and playful lines, naming the site so a
 * visitor knows they are in the right place. It waits longer only while
 * the town's art is really still loading; any key, tap or the skip button
 * ends it at once. With reduced motion the bar jumps instead of easing.
 * It also asks whether to play sound, on by default (Owner, 2026-12-17:
 * "มีให้เลือกที่หน้า loading ว่าจะเปิดเสียงหรือปิดเสียง ค่าเริ่มต้นเป็นเปิดเสียง");
 * picking does not skip the screen, and the tap lets the browser start audio.
 */
import { useEffect, useRef, useState } from "react";
import { isTopModal, trapTabKey } from "@/lib/focusTrap";
import styles from "./TownLoading.module.css";
import { LOADING_LINES, loadingLineIndex, loadingProgress } from "@/town/townLoading";

interface Props {
  artReady: boolean;
  reducedMotion: boolean;
  soundOn: boolean;
  onSound: (on: boolean) => void;
  onDone: () => void;
}

export default function TownLoading({ artReady, reducedMotion, soundOn, onSound, onDone }: Props) {
  const [elapsed, setElapsed] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const skipRef = useRef<HTMLButtonElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => setElapsed(performance.now() - start), 50);
    return () => window.clearInterval(id);
  }, []);

  const progress = loadingProgress(elapsed, artReady);
  useEffect(() => {
    if (progress >= 1) doneRef.current();
  }, [progress]);

  useEffect(() => {
    skipRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || !isTopModal(root)) return;
      if (e.key === "Tab") {
        trapTabKey(e, root);
        return;
      }
      if (e.key === "Shift") return;
      // Enter or Space on a sound choice picks it; Enter on the list link follows it.
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest("[data-sound-choice]") || e.target.closest("[data-list-link]"))
      ) {
        return;
      }
      e.preventDefault();
      doneRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pct = Math.round(progress * 100);
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={styles.root}
      data-town-first-visit=""
      role="dialog"
      aria-modal="true"
      aria-labelledby="town-loading-title"
      onPointerDown={(e) => {
        e.preventDefault();
        doneRef.current();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={styles.box}>
        <p className={styles.kicker}>กำลังเตรียมการเข้า</p>
        {/* Owner 2026-12-17 18:39: "หน้าโหลด ใส่ชื่อผม กับระบุว่าเป็น พอร์ตเหมือนเดิมดีกว่า" */}
        <h2 id="town-loading-title" className={styles.title}>
          Sirichok Ponsuwan
          <span className={styles.studio}>Portfolio</span>
        </h2>
        <p className={styles.tagline}>AI-First Full-Stack Builder &amp; Product Engineer</p>
        <div
          className={styles.bar}
          role="progressbar"
          aria-label="กำลังโหลด"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className={`${styles.fill} ${reducedMotion ? styles.noEase : ""}`} style={{ width: `${pct}%` }} />
        </div>
        <p className={styles.line} aria-live="polite">
          {LOADING_LINES[loadingLineIndex(elapsed)]}…
        </p>
        <div
          className={styles.sound}
          role="group"
          aria-label="เสียง"
          data-sound-choice=""
          onPointerDown={(e) => e.stopPropagation()}
        >
          {[true, false].map((on) => (
            <button
              key={String(on)}
              type="button"
              className={`${styles.soundBtn} ${soundOn === on ? styles.soundActive : ""}`}
              aria-pressed={soundOn === on}
              onClick={() => onSound(on)}
            >
              {soundOn === on ? "● " : "○ "}
              {on ? "เปิดเสียง" : "ปิดเสียง"}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          <button ref={skipRef} type="button" className={styles.skip} onClick={() => doneRef.current()}>
            ข้าม ›
          </button>
          {/* Plain <a>: PortfolioHome reads ?view=list only on mount, so a full page load is required. */}
          <a
            className={styles.listLink}
            data-list-link=""
            href="?view=list#work"
            onPointerDown={(e) => e.stopPropagation()}
          >
            ดูพอร์ตแบบอ่านไว (HR)
          </a>
        </div>
      </div>
    </div>
  );
}

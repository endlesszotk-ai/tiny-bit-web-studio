"use client";

import type { ReactNode } from "react";
import { SHELL_TEXT } from "@/data/games/shell";
import { PixelIcon } from "@/components/PixelIcon";
import { FIGHT_TEXT, WIN_BANNER, soundButtonLabel } from "@/town/bugHunt/questCopy";
import styles from "./QuestBar.module.css";

export interface QuestBarProps {
  hearts: number;
  heartsMax: number;
  heartsLabel: string;
  /** The warrior's shields left (Owner, 2026-12-18); null for the other heroes. */
  shields: number | null;
  shieldsMax: number;
  shieldsLabel: string;
  /** The card over a stopped fight. */
  card: "defeat" | "pause" | null;
  /** Jai's tip for the hit that ended the fight, and what was left of the boss (null: it never came). */
  tip: string;
  bossLeft: number | null;
  /** The boss is down: the big words, until the badge window opens. */
  won: boolean;
  slow: boolean;
  onToggleSlow: () => void;
  /** One status line (Jai's beats, the boss warning); read out politely, takes no keys. */
  notice: string;
  /** Jai's drill before the first fight. */
  drill?: ReactNode;
  soundOn: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onRetry: () => void;
  onResume: () => void;
}

/** The Bug Hunt quest bar (BUG_HUNT_QUEST.md section 5): hearts, quest name, the way out, and the cards over the fight. */
export default function QuestBar(props: QuestBarProps) {
  const { hearts, heartsMax, heartsLabel, shields, shieldsMax, shieldsLabel, card, tip, bossLeft, won } = props;
  const { slow, onToggleSlow, notice, drill, soundOn, onToggleSound, onExit, onRetry, onResume } = props;
  return (
    <>
      {/* One column, so the notice sits under the bar however many rows the bar needs. */}
      <div className={styles.top}>
        <div className={styles.bar} role="group" aria-label="เควสกำจัดบั๊ก">
          <span className={styles.name}>BUG HUNT</span>
          <span className={styles.meters}>
            {shields !== null && (
              <span role="img" aria-label={shieldsLabel} className={styles.shields}>
                {Array.from({ length: shieldsMax }, (_, i) => (i < shields ? "◆" : "◇")).join(" ")}
              </span>
            )}
            <span role="img" aria-label={heartsLabel} className={styles.hearts}>
              {Array.from({ length: heartsMax }, (_, i) => (i < hearts ? "♥" : "♡")).join(" ")}
            </span>
          </span>
          <button type="button" className={styles.exit} onClick={onToggleSound} aria-pressed={soundOn} aria-label={soundButtonLabel(soundOn)}>
            เสียง <PixelIcon name={soundOn ? "check" : "close"} />
          </button>
          <button type="button" className={styles.exit} onClick={onExit}>
            {FIGHT_TEXT.exit}
          </button>
        </div>
        <p className={styles.notice} role="status" aria-live="polite">
          {notice}
        </p>
        {drill}
      </div>
      {won && (
        <p className={styles.win} role="status">
          {WIN_BANNER}
        </p>
      )}
      {card && (
        <div className={styles.defeat} role="alertdialog" aria-labelledby="bh-card-title" key={card}>
          <p id="bh-card-title" className={card === "defeat" ? styles.defeatTitle : styles.pauseTitle}>
            {card === "defeat" ? FIGHT_TEXT.defeat : SHELL_TEXT.paused}
          </p>
          {card === "defeat" && (
            <>
              {bossLeft !== null && (
                <div className={styles.bossLeft}>
                  <span className={styles.bossLeftBar} aria-hidden="true">
                    <span style={{ width: `${bossLeft}%` }} />
                  </span>
                  <strong>{FIGHT_TEXT.bossLeft(bossLeft)}</strong>
                </div>
              )}
              <p className={styles.tip}>
                <strong>{FIGHT_TEXT.jai}:</strong> {tip}
              </p>
            </>
          )}
          <button type="button" className={styles.primary} onClick={card === "defeat" ? onRetry : onResume} autoFocus>
            {card === "defeat" ? FIGHT_TEXT.retry : FIGHT_TEXT.resume}
          </button>
          <div className={styles.defeatActions}>
            <button type="button" className={styles.exit} onClick={onToggleSlow} aria-pressed={slow}>
              {slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff}
            </button>
            <button type="button" className={styles.exit} onClick={onExit}>
              {FIGHT_TEXT.exit}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

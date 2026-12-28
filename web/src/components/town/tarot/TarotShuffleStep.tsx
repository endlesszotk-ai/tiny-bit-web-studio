"use client";

import { useEffect, useRef } from "react";
import styles from "./TarotTentScene.module.css";
import { BELT_SHUFFLE_MS, BELT_SHUFFLE_REDUCED_MS } from "@/lib/tarot/tarotBelt";

export interface TarotShuffleStepProps {
  reducedMotion: boolean;
  onDone: () => void;
}

export function TarotShuffleStep({ reducedMotion, onDone }: TarotShuffleStepProps) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const ms = reducedMotion ? BELT_SHUFFLE_REDUCED_MS : BELT_SHUFFLE_MS;
    const timer = window.setTimeout(() => {
      onDoneRef.current();
    }, ms);
    return () => {
      window.clearTimeout(timer);
    };
  }, [reducedMotion]);

  return (
    <div className={styles.shuffleView}>
      <div
        className={`${styles.shuffleStage} ${reducedMotion ? "" : styles.shuffleRunning}`}
        aria-hidden="true"
      >
        <div className={`${styles.atlasCard} ${styles.shuffleCard}`} />
        <div className={`${styles.atlasCard} ${styles.shuffleCard}`} />
        <div className={`${styles.atlasCard} ${styles.shuffleCard}`} />
        <div className={`${styles.atlasCard} ${styles.shuffleCard}`} />
      </div>
      <p className={styles.shuffleText}>ตั้งใจถึงเรื่องที่อยากถามนะครับ</p>
      <button type="button" className={styles.secondaryButton} onClick={onDone}>
        ข้าม
      </button>
    </div>
  );
}

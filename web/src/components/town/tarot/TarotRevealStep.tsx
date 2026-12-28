"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import styles from "./TarotTentScene.module.css";
import type { DrawnCard, SpreadPositionDef } from "@/data/tarotDeck";
import { BELT_REVEAL_TEXT_DELAY_MS } from "@/lib/tarot/tarotBelt";
import {
  TAROT_CARD_BACK_INDEX,
  TAROT_ORIENTATION_LABELS,
  getAtlasCell,
} from "@/lib/tarot/tarotUi";
import type { TarotCardMeta } from "./TarotSpreadBoard";

export interface TarotRevealStepProps {
  cards: readonly DrawnCard[];
  positions: readonly SpreadPositionDef[];
  cardsMeta: ReadonlyMap<number, TarotCardMeta>;
  reducedMotion: boolean;
  onFlipCard: () => void;
  onRevealAll: () => void;
  onFinish: () => void;
}

function atlasBgStyle(index: number, scale: 1 | 3): CSSProperties {
  const cell = getAtlasCell(index);
  return {
    backgroundPosition: `-${cell.x * scale}px -${cell.y * scale}px`,
  };
}

export function TarotRevealStep({
  cards,
  positions,
  cardsMeta,
  reducedMotion,
  onFlipCard,
  onRevealAll,
  onFinish,
}: TarotRevealStepProps) {
  const total = cards.length;
  const [revealIdx, setRevealIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [openedUpTo, setOpenedUpTo] = useState(-1);
  const [noAnim, setNoAnim] = useState(false);

  const infoTimerRef = useRef<number | null>(null);
  const nextCardRafRef = useRef<number | null>(null);
  const flipBtnRef = useRef<HTMLButtonElement | null>(null);

  const clearInfoTimer = () => {
    if (infoTimerRef.current !== null) {
      window.clearTimeout(infoTimerRef.current);
      infoTimerRef.current = null;
    }
  };

  const clearNextCardRaf = () => {
    if (nextCardRafRef.current !== null) {
      window.cancelAnimationFrame(nextCardRafRef.current);
      nextCardRafRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearInfoTimer();
      clearNextCardRaf();
    };
  }, []);

  const currentCard = cards[revealIdx] ?? cards[0];
  const currentPos = positions.find((p) => p.position === currentCard?.position);
  const currentMeta =
    currentCard !== undefined
      ? (cardsMeta.get(currentCard.cardId) ?? { nameTh: `ไพ่หมายเลข ${currentCard.cardId}`, suitLabel: "" })
      : { nameTh: "", suitLabel: "" };
  const orientLabel = currentCard?.reversed
    ? TAROT_ORIENTATION_LABELS.reversed
    : TAROT_ORIENTATION_LABELS.upright;

  const handleAction = () => {
    if (nextCardRafRef.current !== null) return;

    if (!flipped) {
      setFlipped(true);
      onFlipCard();
      clearInfoTimer();
      const idx = revealIdx;
      const delay = reducedMotion ? 0 : BELT_REVEAL_TEXT_DELAY_MS;
      if (delay === 0) {
        setShowInfo(true);
        setOpenedUpTo((prev) => Math.max(prev, idx));
      } else {
        infoTimerRef.current = window.setTimeout(() => {
          infoTimerRef.current = null;
          setShowInfo(true);
          setOpenedUpTo((prev) => Math.max(prev, idx));
        }, delay);
      }
      return;
    }

    if (!showInfo) return;

    if (revealIdx < total - 1) {
      clearInfoTimer();
      clearNextCardRaf();
      setNoAnim(true);
      setFlipped(false);
      setShowInfo(false);
      setRevealIdx((prev) => prev + 1);
      nextCardRafRef.current = window.requestAnimationFrame(() => {
        nextCardRafRef.current = null;
        if (flipBtnRef.current) {
          void flipBtnRef.current.offsetWidth;
        }
        setNoAnim(false);
      });
      return;
    }

    onFinish();
  };

  const mainButtonLabel = !flipped
    ? "เปิดไพ่"
    : revealIdx < total - 1
      ? "ใบต่อไป"
      : "อ่านคำทำนาย";

  const cardButtonAria =
    showInfo && flipped
      ? `${currentMeta.nameTh} ${orientLabel}`
      : "เปิดไพ่ใบนี้";

  return (
    <div className={styles.revealView}>
      <p className={styles.revealPos}>
        {`${currentPos?.labelTh ?? `ใบที่ ${revealIdx + 1}`} (${revealIdx + 1}/${total})`}
      </p>

      <div className={styles.flipScene}>
        <button
          ref={flipBtnRef}
          type="button"
          className={`${styles.flipBtn} ${noAnim ? styles.flipBtnNoAnim : ""} ${flipped ? styles.flipBtnFlipped : ""}`}
          aria-label={cardButtonAria}
          onClick={handleAction}
        >
          <span className={`${styles.flipFace} ${styles.flipBack} ${styles.atlasCard}`} aria-hidden="true" />
          <span className={`${styles.flipFace} ${styles.flipFront}`} aria-hidden="true">
            {flipped && currentCard !== undefined && (
              <span
                className={`${styles.flipFrontArt} ${styles.atlasCard} ${currentCard.reversed ? styles.flipFrontArtReversed : ""}`}
                style={atlasBgStyle(currentCard.cardId, 3)}
              />
            )}
          </span>
        </button>
      </div>

      <div className={styles.revealInfo} role="status" aria-live="polite">
        {showInfo && flipped && (
          <>
            <p className={styles.revealName}>{currentMeta.nameTh}</p>
            <p className={styles.revealOrient}>{orientLabel}</p>
          </>
        )}
      </div>

      <div className={styles.revealActions}>
        <button type="button" className={styles.primaryButton} onClick={handleAction}>
          {mainButtonLabel}
        </button>
        <button type="button" className={styles.secondaryButton} onClick={onRevealAll}>
          เปิดทั้งหมด
        </button>
      </div>

      <div className={styles.thumbRow} aria-label="สถานะไพ่ที่เปิดแล้ว">
        {cards.map((card, idx) => {
          const isOpened = idx <= openedUpTo;
          const isCurrent = idx === revealIdx;
          return (
            <div
              key={card.position}
              className={`${styles.miniThumbWrap} ${isCurrent ? styles.miniThumbCurrent : ""} ${isOpened ? styles.miniThumbOpened : ""}`}
            >
              <div
                className={`${styles.atlasCard} ${styles.miniThumbArt} ${isOpened && card.reversed ? styles.miniThumbArtReversed : ""}`}
                style={atlasBgStyle(isOpened ? card.cardId : TAROT_CARD_BACK_INDEX, 1)}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

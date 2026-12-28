"use client";

import styles from "./TarotCardSprite.module.css";
import {
  TAROT_ATLAS_HEIGHT,
  TAROT_ATLAS_URL,
  TAROT_ATLAS_WIDTH,
  TAROT_CARD_BACK_INDEX,
  TAROT_CARD_H,
  TAROT_CARD_W,
  TAROT_ORIENTATION_LABELS,
  getAtlasCell,
  getCardAriaLabel,
} from "@/lib/tarot/tarotUi";

export interface TarotCardSpriteProps {
  cardId: number;
  nameTh: string;
  suitLabel: string;
  reversed: boolean;
  faceUp?: boolean;
  scale?: 1 | 2 | 3;
  rotatedCross?: boolean;
  showLabels?: boolean;
  className?: string;
}

function atlasStyle(cellIndex: number, scale: 1 | 2 | 3) {
  const cell = getAtlasCell(cellIndex);
  return {
    width: `${TAROT_CARD_W * scale}px`,
    height: `${TAROT_CARD_H * scale}px`,
    backgroundImage: `url("${TAROT_ATLAS_URL}")`,
    backgroundSize: `${TAROT_ATLAS_WIDTH * scale}px ${TAROT_ATLAS_HEIGHT * scale}px`,
    backgroundPosition: `-${cell.x * scale}px -${cell.y * scale}px`,
  };
}

export function TarotCardSprite({
  cardId,
  nameTh,
  suitLabel,
  reversed,
  faceUp = true,
  scale = 2,
  rotatedCross = false,
  showLabels = true,
  className,
}: TarotCardSpriteProps) {
  const orientationLabel = reversed
    ? TAROT_ORIENTATION_LABELS.reversed
    : TAROT_ORIENTATION_LABELS.upright;
  const ariaLabel = getCardAriaLabel(nameTh, suitLabel, reversed, faceUp);
  const w = TAROT_CARD_W * scale;
  const h = TAROT_CARD_H * scale;

  return (
    <div className={className ? `${styles.root} ${className}` : styles.root}>
      <div
        className={`${styles.stage} ${rotatedCross ? styles.cross : ""}`}
        style={{ width: `${w}px`, height: `${h}px` }}
        role="img"
        aria-label={ariaLabel}
      >
        <div className={`${styles.flipper} ${faceUp ? styles.faceUp : styles.faceDown}`}>
          <div className={`${styles.face} ${styles.back}`}>
            <div className={styles.sprite} style={atlasStyle(TAROT_CARD_BACK_INDEX, scale)} />
          </div>
          <div className={`${styles.face} ${styles.front}`}>
            <div
              className={`${styles.sprite} ${reversed ? styles.artReversed : ""}`}
              style={atlasStyle(cardId, scale)}
            />
          </div>
        </div>
      </div>

      {showLabels && faceUp && (
        <div className={styles.labels}>
          <p className={styles.name}>{nameTh}</p>
          <div className={styles.meta}>
            <span className={styles.suit}>{suitLabel}</span>
            <span
              className={`${styles.badge} ${reversed ? styles.badgeReversed : styles.badgeUpright}`}
            >
              {orientationLabel}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

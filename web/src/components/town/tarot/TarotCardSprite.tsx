"use client";

import styles from "./TarotCardSprite.module.css";
import {
  TAROT_ATLAS_COLS,
  TAROT_ATLAS_HEIGHT,
  TAROT_ATLAS_ROWS,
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
  large?: boolean;
  rotatedCross?: boolean;
  showLabels?: boolean;
  className?: string;
}

function atlasStyle(cellIndex: number, scale: 1 | 2 | 3, large: boolean) {
  const cell = getAtlasCell(cellIndex);
  if (large) {
    return {
      width: "100%",
      height: "100%",
      backgroundImage: `url("${TAROT_ATLAS_URL}")`,
      backgroundSize: `${TAROT_ATLAS_COLS * 100}% ${TAROT_ATLAS_ROWS * 100}%`,
      backgroundPosition: `${(cell.col / (TAROT_ATLAS_COLS - 1)) * 100}% ${(cell.row / (TAROT_ATLAS_ROWS - 1)) * 100}%`,
    };
  }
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
  large = false,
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
        className={`${styles.stage} ${large ? styles.stageLarge : ""} ${rotatedCross ? styles.cross : ""}`}
        style={large ? undefined : { width: `${w}px`, height: `${h}px` }}
        role="img"
        aria-label={ariaLabel}
      >
        <div className={`${styles.flipper} ${faceUp ? styles.faceUp : styles.faceDown}`}>
          <div className={`${styles.face} ${styles.back}`}>
            <div className={styles.sprite} style={atlasStyle(TAROT_CARD_BACK_INDEX, scale, large)} />
          </div>
          <div className={`${styles.face} ${styles.front}`}>
            <div
              className={`${styles.sprite} ${reversed ? styles.artReversed : ""}`}
              style={atlasStyle(cardId, scale, large)}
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

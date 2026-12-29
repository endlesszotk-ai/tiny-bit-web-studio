"use client";

import { useEffect, useRef } from "react";
import styles from "./TarotSheet.module.css";
import { TarotCardSprite } from "./TarotCardSprite";
import { TarotSheet } from "./TarotSheet";
import type { TarotCardMeta } from "./TarotSpreadBoard";
import type { DrawnCard, SpreadPositionDef, TarotSpread } from "@/data/tarotDeck";
import { isTopModal } from "@/lib/focusTrap";
import type { TarotApiResponse } from "@/lib/tarot/tarotEngine";
import {
  TAROT_ADVICE_HEADING,
  TAROT_ORIENTATION_LABELS,
  getAiSkippedNotice,
  type TarotReaderPage,
} from "@/lib/tarot/tarotUi";

export interface TarotCardStageProps {
  cardId: number;
  nameTh: string;
  suitLabel: string;
  reversed: boolean;
  showOrientation?: boolean;
  large?: boolean;
}

export function TarotCardStage({
  cardId,
  nameTh,
  suitLabel,
  reversed,
  showOrientation = true,
  large = false,
}: TarotCardStageProps) {
  const orientationLabel = reversed
    ? TAROT_ORIENTATION_LABELS.reversed
    : TAROT_ORIENTATION_LABELS.upright;

  return (
    <div className={`${styles.readerStage} ${large ? styles.readerStageLarge : ""}`}>
      <div className={styles.readerStageCard}>
        <TarotCardSprite
          cardId={cardId}
          nameTh={nameTh}
          suitLabel={suitLabel}
          reversed={reversed}
          scale={2}
          large={large}
          showLabels={false}
        />
      </div>
      <div className={`${styles.readerStageMeta} ${large ? styles.readerStageMetaLarge : ""}`}>
        <p className={styles.readerStageName}>{nameTh}</p>
        {suitLabel.length > 0 && <p className={styles.readerStageSuit}>{suitLabel}</p>}
        {showOrientation && (
          <span
            className={`${styles.readerStageBadge} ${
              reversed ? styles.readerStageBadgeReversed : styles.readerStageBadgeUpright
            }`}
          >
            {orientationLabel}
          </span>
        )}
      </div>
    </div>
  );
}

export interface TarotReaderSheetProps {
  pages: readonly TarotReaderPage[];
  pageIndex: number | null;
  onPageChange: (index: number) => void;
  onClose: () => void;
  spread: TarotSpread;
  cards: readonly DrawnCard[];
  reading: TarotApiResponse;
  cardsMeta: ReadonlyMap<number, TarotCardMeta>;
  positions: readonly SpreadPositionDef[];
  essenceCard: { cardId: number; nameTh: string; suitLabel: string };
}

function metaFor(cardsMeta: ReadonlyMap<number, TarotCardMeta>, cardId: number): TarotCardMeta {
  return cardsMeta.get(cardId) ?? { nameTh: `ไพ่หมายเลข ${cardId}`, suitLabel: "" };
}

function readingFor(reading: TarotApiResponse, position: number): string {
  const entry = reading.cardReadings.find((item) => item.position === position);
  return entry !== undefined ? entry.insight : "";
}

function summaryTitleFor(spread: TarotSpread): string {
  if (spread === "yes_no") return "เหตุผลประกอบคำตอบ";
  if (spread === "month_ahead") return "ภาพรวมทั้งเดือน";
  return "ภาพรวม";
}

export function TarotReaderSheet({
  pages,
  pageIndex,
  onPageChange,
  onClose,
  spread,
  cards,
  reading,
  cardsMeta,
  positions,
  essenceCard,
}: TarotReaderSheetProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const isOpen = pageIndex !== null && pages.length > 0;
  const safeIndex =
    isOpen && pageIndex !== null
      ? Math.max(0, Math.min(pages.length - 1, pageIndex))
      : 0;
  const currentPage = isOpen ? pages[safeIndex] : undefined;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= pages.length - 1;

  useEffect(() => {
    if (!isOpen) return;
    if (contentRef.current !== null) {
      contentRef.current.scrollTop = 0;
    }
  }, [isOpen, safeIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const dialog = contentRef.current?.closest('[role="dialog"]');
      if (!(dialog instanceof HTMLElement) || !isTopModal(dialog)) return;
      event.preventDefault();
      if (event.key === "ArrowLeft" && safeIndex > 0) {
        onPageChange(safeIndex - 1);
      } else if (event.key === "ArrowRight" && safeIndex < pages.length - 1) {
        onPageChange(safeIndex + 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onPageChange, pages.length, safeIndex]);

  if (!isOpen || currentPage === undefined) {
    return null;
  }

  let title = "";
  if (currentPage.kind === "card") {
    const posDef = positions.find((item) => item.position === currentPage.position);
    title = posDef !== undefined ? posDef.labelTh : `ตำแหน่งที่ ${currentPage.position}`;
  } else if (currentPage.kind === "summary") {
    title = summaryTitleFor(spread);
  } else if (currentPage.kind === "essence") {
    title = "ไพ่แก่นแท้";
  } else {
    title = TAROT_ADVICE_HEADING;
  }

  const handlePrev = () => {
    if (isFirst) return;
    onPageChange(safeIndex - 1);
  };

  const handleNext = () => {
    if (isLast) {
      onClose();
      return;
    }
    onPageChange(safeIndex + 1);
  };

  const footer = (
    <>
      <button
        type="button"
        className={`${styles.footerSecondary} ${isFirst ? styles.footerDisabled : ""}`}
        aria-disabled={isFirst}
        onClick={handlePrev}
      >
        ก่อนหน้า
      </button>
      <button
        type="button"
        className={styles.footerPrimary}
        onClick={handleNext}
      >
        {isLast ? "อ่านจบแล้ว" : "ถัดไป"}
      </button>
    </>
  );

  const aiSkippedNotice = getAiSkippedNotice(reading);

  return (
    <TarotSheet
      isOpen={isOpen}
      titleId="tarot-reader-sheet-title"
      kicker={`${safeIndex + 1} / ${pages.length}`}
      title={title}
      onClose={onClose}
      footer={footer}
      contentRef={contentRef}
    >
      <div aria-live="polite">
        <div key={safeIndex} className={styles.readerPage}>
          {isFirst && aiSkippedNotice !== null && (
            <p className={styles.aiNotice} role="status">
              {aiSkippedNotice}
            </p>
          )}

          {currentPage.kind === "card" && (() => {
            const drawn = cards.find((item) => item.position === currentPage.position);
            if (drawn === undefined) return null;
            const meta = metaFor(cardsMeta, drawn.cardId);
            return (
              <>
                <TarotCardStage
                  cardId={drawn.cardId}
                  nameTh={meta.nameTh}
                  suitLabel={meta.suitLabel}
                  reversed={drawn.reversed}
                  large
                />
                <p className={styles.readerText}>{readingFor(reading, drawn.position)}</p>
              </>
            );
          })()}

          {currentPage.kind === "summary" && (
            <p className={styles.readerText}>{reading.synthesis}</p>
          )}

          {currentPage.kind === "essence" && (
            <>
              <TarotCardStage
                cardId={essenceCard.cardId}
                nameTh={essenceCard.nameTh}
                suitLabel={essenceCard.suitLabel}
                reversed={false}
                showOrientation={false}
                large
              />
              <p className={styles.readerText}>{reading.essenceNote}</p>
            </>
          )}

          {currentPage.kind === "advice" && (
            <p className={styles.readerText}>{reading.closingAdvice}</p>
          )}
        </div>
      </div>
    </TarotSheet>
  );
}

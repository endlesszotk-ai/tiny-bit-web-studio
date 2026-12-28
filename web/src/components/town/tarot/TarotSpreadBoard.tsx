"use client";

import { useMemo, useState } from "react";
import { TarotCardSprite } from "./TarotCardSprite";
import { TarotCardStage, TarotReaderSheet } from "./TarotReaderSheet";
import styles from "./TarotSpreadBoard.module.css";
import type { DrawnCard, SpreadPositionDef, TarotSpread } from "@/data/tarotDeck";
import { TEN_OF_WANDS_MESSAGE } from "@/lib/tarot/tarotEngine";
import type { TarotApiResponse } from "@/lib/tarot/tarotEngine";
import {
  TAROT_CREDIT_TEXT,
  TAROT_ORIENTATION_LABELS,
  TAROT_REJECTED_QUESTION_NOTE,
  getReaderPages,
  getYesNoBadgeText,
} from "@/lib/tarot/tarotUi";

export interface TarotCardMeta {
  nameTh: string;
  suitLabel: string;
}

export interface TarotSpreadBoardProps {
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

function posDefFor(
  positions: readonly SpreadPositionDef[],
  position: number
): SpreadPositionDef | undefined {
  return positions.find((item) => item.position === position);
}

function cardForPos(cards: readonly DrawnCard[], position: number): DrawnCard | undefined {
  return cards.find((item) => item.position === position);
}

export function TarotSpreadBoard({
  spread,
  cards,
  reading,
  cardsMeta,
  positions,
  essenceCard,
}: TarotSpreadBoardProps) {
  const [pageIndex, setPageIndex] = useState<number | null>(null);

  const sortedCards = useMemo(
    () => [...cards].sort((a, b) => a.position - b.position),
    [cards]
  );

  const readerPages = useMemo(
    () =>
      getReaderPages(
        spread,
        sortedCards.map((card) => card.position)
      ),
    [spread, sortedCards]
  );

  const openCardPage = (position: number) => {
    const idx = readerPages.findIndex(
      (page) => page.kind === "card" && page.position === position
    );
    if (idx >= 0) {
      setPageIndex(idx);
    }
  };

  const openSectionPage = (kind: "summary" | "essence" | "advice") => {
    const idx = readerPages.findIndex((page) => page.kind === kind);
    if (idx >= 0) {
      setPageIndex(idx);
    }
  };

  const cardAria = (drawn: DrawnCard): string => {
    const pos = posDefFor(positions, drawn.position);
    const meta = metaFor(cardsMeta, drawn.cardId);
    const posLabel = pos !== undefined ? pos.labelTh : `ตำแหน่งที่ ${drawn.position}`;
    return `อ่านไพ่ ${posLabel}: ${meta.nameTh}`;
  };

  const renderOne = () => {
    const single = sortedCards[0];
    if (single === undefined) return null;
    const meta = metaFor(cardsMeta, single.cardId);
    return (
      <div className={styles.oneLayout}>
        <button
          type="button"
          className={styles.oneCardButton}
          aria-haspopup="dialog"
          aria-label={cardAria(single)}
          onClick={() => openCardPage(single.position)}
        >
          <TarotCardStage
            cardId={single.cardId}
            nameTh={meta.nameTh}
            suitLabel={meta.suitLabel}
            reversed={single.reversed}
          />
        </button>
        <p className={styles.insight}>{readingFor(reading, single.position)}</p>
      </div>
    );
  };

  const renderThreeOrYesNo = () => (
    <div className={styles.tableSurface}>
      <div className={styles.threeRow} role="group" aria-label="เลือกไพ่เพื่ออ่านรายละเอียด">
        {sortedCards.map((drawn) => {
          const meta = metaFor(cardsMeta, drawn.cardId);
          const pos = posDefFor(positions, drawn.position);
          return (
            <button
              key={drawn.position}
              type="button"
              className={styles.cardPick}
              aria-haspopup="dialog"
              aria-label={cardAria(drawn)}
              onClick={() => openCardPage(drawn.position)}
            >
              <span className={styles.posChip}>
                {pos !== undefined ? pos.shortLabelTh : drawn.position}
              </span>
              <TarotCardSprite
                cardId={drawn.cardId}
                nameTh={meta.nameTh}
                suitLabel={meta.suitLabel}
                reversed={drawn.reversed}
                scale={1}
                showLabels={false}
              />
              <span className={styles.cardPickName}>{meta.nameTh}</span>
              <span className={styles.cardPickOrient}>
                {drawn.reversed
                  ? TAROT_ORIENTATION_LABELS.reversed
                  : TAROT_ORIENTATION_LABELS.upright}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderMonthAhead = () => {
    const weeks = [1, 2, 3, 4] as const;
    return (
      <div className={styles.tableSurface}>
        <div className={styles.monthGrid} role="group" aria-label="ผังไพ่ 4 สัปดาห์">
          {weeks.map((week) => (
            <span key={`head-${week}`} className={styles.monthColHead}>
              {`สัปดาห์ ${week}`}
            </span>
          ))}

          <span className={styles.monthCaption}>แกนหลัก</span>
          {weeks.map((week) => {
            const drawn = cardForPos(sortedCards, week);
            if (drawn === undefined) return <span key={`empty-main-${week}`} />;
            const meta = metaFor(cardsMeta, drawn.cardId);
            return (
              <button
                key={drawn.position}
                type="button"
                className={styles.monthCardBtn}
                aria-haspopup="dialog"
                aria-label={cardAria(drawn)}
                onClick={() => openCardPage(drawn.position)}
              >
                <TarotCardSprite
                  cardId={drawn.cardId}
                  nameTh={meta.nameTh}
                  suitLabel={meta.suitLabel}
                  reversed={drawn.reversed}
                  scale={1}
                  showLabels={false}
                />
              </button>
            );
          })}

          <span className={styles.monthCaption}>ปัจจัยเสริม</span>
          {weeks.map((week) => {
            const drawn = cardForPos(sortedCards, week + 4);
            if (drawn === undefined) return <span key={`empty-sup-${week}`} />;
            const meta = metaFor(cardsMeta, drawn.cardId);
            return (
              <button
                key={drawn.position}
                type="button"
                className={styles.monthCardBtn}
                aria-haspopup="dialog"
                aria-label={cardAria(drawn)}
                onClick={() => openCardPage(drawn.position)}
              >
                <TarotCardSprite
                  cardId={drawn.cardId}
                  nameTh={meta.nameTh}
                  suitLabel={meta.suitLabel}
                  reversed={drawn.reversed}
                  scale={1}
                  showLabels={false}
                />
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderCeltic = () => {
    const crossPositions: Array<{ pos: number; className: string; rotated?: boolean }> = [
      { pos: 3, className: styles.cPos3 },
      { pos: 5, className: styles.cPos5 },
      { pos: 1, className: styles.cPos1 },
      { pos: 2, className: styles.cPos2, rotated: true },
      { pos: 6, className: styles.cPos6 },
      { pos: 4, className: styles.cPos4 },
    ];
    const staffPositions = [10, 9, 8, 7];

    return (
      <div className={styles.tableSurface}>
        <div className={styles.celticBoard} role="group" aria-label="ผังไพ่ 10 ตำแหน่ง">
          <div className={styles.celticCross}>
            {crossPositions.map(({ pos, className, rotated }) => {
              const drawn = cardForPos(sortedCards, pos);
              if (drawn === undefined) return null;
              const meta = metaFor(cardsMeta, drawn.cardId);
              return (
                <button
                  key={pos}
                  type="button"
                  className={`${styles.celticSlotBtn} ${className}`}
                  aria-haspopup="dialog"
                  aria-label={cardAria(drawn)}
                  onClick={() => openCardPage(drawn.position)}
                >
                  <TarotCardSprite
                    cardId={drawn.cardId}
                    nameTh={meta.nameTh}
                    suitLabel={meta.suitLabel}
                    reversed={drawn.reversed}
                    scale={1}
                    rotatedCross={rotated}
                    showLabels={false}
                  />
                  <span className={styles.slotBadge} aria-hidden="true">
                    {pos}
                  </span>
                </button>
              );
            })}
          </div>
          <div className={styles.celticStaff}>
            {staffPositions.map((pos) => {
              const drawn = cardForPos(sortedCards, pos);
              if (drawn === undefined) return null;
              const meta = metaFor(cardsMeta, drawn.cardId);
              return (
                <button
                  key={pos}
                  type="button"
                  className={styles.celticSlotBtn}
                  aria-haspopup="dialog"
                  aria-label={cardAria(drawn)}
                  onClick={() => openCardPage(drawn.position)}
                >
                  <TarotCardSprite
                    cardId={drawn.cardId}
                    nameTh={meta.nameTh}
                    suitLabel={meta.suitLabel}
                    reversed={drawn.reversed}
                    scale={1}
                    showLabels={false}
                  />
                  <span className={styles.slotBadge} aria-hidden="true">
                    {pos}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const badgeText = getYesNoBadgeText(reading.yesNoVerdict);
  const verdictText = reading.yesNoVerdict ?? badgeText;
  const showHeadline =
    spread !== "yes_no" || reading.headline.trim() !== verdictText.trim();

  return (
    <div className={styles.board}>
      {showHeadline && <h4 className={styles.headline}>{reading.headline}</h4>}

      {reading.rejectedQuestion === true && (
        <p className={styles.notice} role="status">
          {TAROT_REJECTED_QUESTION_NOTE}
        </p>
      )}

      {reading.tenOfWandsWarning === true && (
        <p className={styles.notice} role="status">
          {TEN_OF_WANDS_MESSAGE}
        </p>
      )}

      {spread === "yes_no" && (
        <div className={styles.verdictBox}>
          <span className={styles.verdictBadge}>{badgeText}</span>
          <p className={styles.verdictText}>{verdictText}</p>
        </div>
      )}

      {spread === "one" && renderOne()}
      {(spread === "three" || spread === "yes_no") && renderThreeOrYesNo()}
      {spread === "month_ahead" && renderMonthAhead()}
      {spread === "celtic" && renderCeltic()}

      {spread !== "one" && (
        <>
          <p className={styles.hint}>แตะไพ่เพื่ออ่านทีละใบ</p>
          <button
            type="button"
            className={styles.startReadBtn}
            aria-haspopup="dialog"
            onClick={() => setPageIndex(0)}
          >
            เริ่มอ่านคำทำนาย
          </button>
        </>
      )}

      <div className={styles.sectionLinks} role="group" aria-label="อ่านส่วนอื่น">
        <button
          type="button"
          className={styles.sectionLinkBtn}
          aria-haspopup="dialog"
          onClick={() => openSectionPage("summary")}
        >
          ภาพรวม
        </button>
        <button
          type="button"
          className={styles.sectionLinkBtn}
          aria-haspopup="dialog"
          onClick={() => openSectionPage("essence")}
        >
          ไพ่แก่นแท้
        </button>
        <button
          type="button"
          className={styles.sectionLinkBtn}
          aria-haspopup="dialog"
          onClick={() => openSectionPage("advice")}
        >
          คำแนะนำ
        </button>
      </div>

      <p className={styles.credit}>{TAROT_CREDIT_TEXT}</p>

      <TarotReaderSheet
        pages={readerPages}
        pageIndex={pageIndex}
        onPageChange={setPageIndex}
        onClose={() => setPageIndex(null)}
        spread={spread}
        cards={sortedCards}
        reading={reading}
        cardsMeta={cardsMeta}
        positions={positions}
        essenceCard={essenceCard}
      />
    </div>
  );
}

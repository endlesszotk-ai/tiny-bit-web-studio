"use client";

import { useState, type KeyboardEvent } from "react";
import sheetStyles from "./TarotSheet.module.css";
import { TarotSheet } from "./TarotSheet";
import styles from "./TarotTentScene.module.css";
import { TAROT_SPREADS, TAROT_TOPICS } from "@/data/tarotDeck";
import type { TarotSpread, TarotTopic } from "@/data/tarotDeck";
import type { SavedTarotReading } from "@/lib/tarot/tarotStorage";
import {
  TAROT_CARD_BACK_INDEX,
  TAROT_CREDIT_TEXT,
  TAROT_PRIVACY_NOTE,
  TAROT_QUESTION_MAX_LENGTH,
  getAllowedSpreads,
  getAtlasCell,
} from "@/lib/tarot/tarotUi";

export interface TarotDeskStepProps {
  topic: TarotTopic;
  spread: TarotSpread;
  question: string;
  allowReversed: boolean;
  savedMonth: SavedTarotReading | null;
  onSelectTopic: (topic: TarotTopic) => void;
  onSelectSpread: (spread: TarotSpread) => void;
  onQuestionChange: (value: string) => void;
  onToggleReversed: () => void;
  onOpenSavedMonth: () => void;
  onStartShuffle: () => void;
}

const BACK_CELL = getAtlasCell(TAROT_CARD_BACK_INDEX);

export function TarotDeskStep({
  topic,
  spread,
  question,
  allowReversed,
  savedMonth,
  onSelectTopic,
  onSelectSpread,
  onQuestionChange,
  onToggleReversed,
  onOpenSavedMonth,
  onStartShuffle,
}: TarotDeskStepProps) {
  const [questionOpen, setQuestionOpen] = useState(false);
  const [spreadOpen, setSpreadOpen] = useState(false);

  const activeTopicDef = TAROT_TOPICS.find((item) => item.id === topic) ?? TAROT_TOPICS[0];
  const activeSpreadDef = TAROT_SPREADS[spread];
  const allowedSpreads = getAllowedSpreads(topic);
  const hasQuestion = question.trim().length > 0;
  const fanCount = activeSpreadDef.cardCount;
  const fanStep = fanCount > 1 ? Math.min(26, 170 / (fanCount - 1)) : 0;
  const fanMaxAngle = fanCount > 1 ? Math.min(10, (fanCount - 1) * 3) : 0;

  const handleQuestionKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      setQuestionOpen(false);
    }
  };

  return (
    <div className={styles.section}>
      <div className={styles.deskFan} aria-hidden="true">
        {Array.from({ length: fanCount }, (_, idx) => {
          const t = fanCount > 1 ? idx / (fanCount - 1) - 0.5 : 0;
          const dx = t * fanStep * (fanCount - 1);
          const rot = t * fanMaxAngle * 2;
          const arcY = Math.abs(t) * Math.abs(t) * 16;
          return (
            <div
              key={idx}
              className={`${styles.atlasCard} ${styles.deskFanCard}`}
              style={{
                backgroundPosition: `-${BACK_CELL.x}px -${BACK_CELL.y}px`,
                transform: `translateX(calc(-50% + ${dx.toFixed(1)}px)) translateY(${arcY.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`,
                zIndex: idx + 1,
              }}
            />
          );
        })}
      </div>

      <div className={styles.deskGroup}>
        <span className={styles.label}>หัวข้อ</span>
        <div className={styles.toggleRow} role="group" aria-label="หัวข้อ">
          {TAROT_TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.toggleButton}
              aria-pressed={topic === item.id}
              onClick={() => onSelectTopic(item.id)}
            >
              {item.labelTh}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.settingList}>
        <button
          type="button"
          className={styles.settingRow}
          aria-haspopup="dialog"
          onClick={() => setQuestionOpen(true)}
        >
          <span className={styles.settingMain}>
            <span className={styles.settingLabel}>คำถาม</span>
            <span className={styles.settingValue}>{hasQuestion ? question : "ไม่ใส่ก็ได้"}</span>
          </span>
          <span className={styles.settingAction}>แก้ไข</span>
        </button>

        <button
          type="button"
          className={styles.settingRow}
          aria-haspopup="dialog"
          onClick={() => setSpreadOpen(true)}
        >
          <span className={styles.settingMain}>
            <span className={styles.settingLabel}>จำนวนไพ่</span>
            <span className={styles.settingValue}>{activeSpreadDef.nameTh}</span>
          </span>
          <span className={styles.settingAction}>แก้ไข</span>
        </button>
      </div>

      {savedMonth !== null && (
        <div className={styles.historyBox}>
          <p className={styles.historyText}>มีบันทึกคำทำนายชีวิตเดือนนี้เก็บไว้อยู่</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onOpenSavedMonth}
          >
            เปิดดูผลชีวิตเดือนนี้เดิม
          </button>
        </div>
      )}

      <p className={styles.credit}>{TAROT_CREDIT_TEXT}</p>

      <div className={styles.stickyActions}>
        <button type="button" className={styles.primaryButton} onClick={onStartShuffle}>
          สับไพ่
        </button>
      </div>

      <TarotSheet
        isOpen={questionOpen}
        titleId="tarot-question-sheet-title"
        title={`คำถามเรื่อง${activeTopicDef.labelTh}`}
        onClose={() => setQuestionOpen(false)}
        footer={
          <>
            {question.length > 0 && (
              <button
                type="button"
                className={sheetStyles.footerSecondary}
                onClick={() => onQuestionChange("")}
              >
                ล้างคำถาม
              </button>
            )}
            <button
              type="button"
              className={sheetStyles.footerPrimary}
              onClick={() => setQuestionOpen(false)}
            >
              {hasQuestion ? "ใช้คำถามนี้" : "ไม่ใส่คำถาม"}
            </button>
          </>
        }
      >
        <div className={styles.sheetStack}>
          <div className={styles.deskGroup}>
            <label htmlFor="tarot-question-input" className={styles.label}>
              คำถาม (ไม่ใส่ก็ได้)
            </label>
            <input
              id="tarot-question-input"
              type="text"
              className={styles.input}
              maxLength={TAROT_QUESTION_MAX_LENGTH}
              value={question}
              onChange={(event) => onQuestionChange(event.target.value)}
              onKeyDown={handleQuestionKeyDown}
              placeholder="เช่น งานช่วงนี้ควรโฟกัสอะไร"
            />
            <p className={styles.privacyNote}>{TAROT_PRIVACY_NOTE}</p>
          </div>

          <div className={styles.chipList} role="group" aria-label="คำถามแนะนำ">
            {activeTopicDef.quickQuestions.map((chip) => (
              <button
                key={chip}
                type="button"
                className={styles.chip}
                onClick={() => onQuestionChange(chip.slice(0, TAROT_QUESTION_MAX_LENGTH))}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </TarotSheet>

      <TarotSheet
        isOpen={spreadOpen}
        titleId="tarot-spread-sheet-title"
        title="จำนวนไพ่"
        onClose={() => setSpreadOpen(false)}
        footer={
          <button
            type="button"
            className={sheetStyles.footerPrimary}
            onClick={() => setSpreadOpen(false)}
          >
            ตกลง
          </button>
        }
      >
        <div className={styles.sheetStack}>
          <div className={styles.spreadList} role="group" aria-label="จำนวนไพ่">
            {allowedSpreads.map((id, index) => {
              const def = TAROT_SPREADS[id];
              const isSelected = spread === id;
              const posText = def.positions.map((pos) => pos.shortLabelTh).join(" · ");
              return (
                <button
                  key={id}
                  type="button"
                  className={`${styles.choiceButton} ${isSelected ? styles.choiceButtonActive : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectSpread(id)}
                >
                  <span className={styles.spreadTitleRow}>
                    <span className={styles.choiceLabel}>{def.nameTh}</span>
                    {index === 0 && <span className={styles.recTag}>แนะนำ</span>}
                  </span>
                  <span className={styles.choiceHint}>{`${def.cardCount} ใบ — ${posText}`}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.switchRow}>
            <span id="tarot-reversed-label" className={styles.switchLabel}>
              อนุญาตไพ่กลับหัว
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={allowReversed}
              aria-labelledby="tarot-reversed-label"
              className={`${styles.switchButton} ${allowReversed ? styles.switchOn : styles.switchOff}`}
              onClick={onToggleReversed}
            >
              {allowReversed ? "เปิด" : "ปิด"}
            </button>
          </div>
        </div>
      </TarotSheet>
    </div>
  );
}

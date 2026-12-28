"use client";

/**
 * Lantern festival quest book window (step 3B, docs/FESTIVAL_QUEST_BUILD.md section 3).
 * Uses ModalShell; accepted quests appear first, remaining ones stay "???".
 */
import { useCallback, useRef } from "react";
import styles from "./QuestBook.module.css";
import { ModalShell } from "@/components/ModalShell";
import { lanternCopy, posterCopy, questCopy } from "@/data/lanternQuest";
import { FISH_BOOK_TEXT } from "@/town/games/fishing/text";
import type { QuestSave } from "@/town/lanternQuest";
import { questBookReadyBanner, questBookRows } from "@/town/questBook";
import type { QuestGoal } from "@/town/questTalk";

export interface QuestBookProps {
  quest: QuestSave;
  onGo: (goal: QuestGoal) => void;
  onFishBook?: () => void;
  onLantern?: () => void;
  onPoster?: () => void;
  onClose: () => void;
}

export default function QuestBook({ quest, onGo, onFishBook, onLantern, onPoster, onClose: closeNow }: QuestBookProps) {
  // ModalShell takes the focus back to its close button whenever onClose changes.
  const onCloseRef = useRef(closeNow);
  onCloseRef.current = closeNow;
  const onClose = useCallback(() => onCloseRef.current(), []);
  const rows = questBookRows(quest);
  const doneCount = quest.done.length;
  const banner = questBookReadyBanner(quest);

  return (
    <ModalShell
      isOpen
      titleId="quest-book-title"
      kicker={`${doneCount}/${rows.length}`}
      title={questCopy.ui.x5}
      closeLabel="ปิด"
      onClose={onClose}
    >
      {banner && (
        <div className={styles.banner}>
          <p>{banner.text}</p>
          <button type="button" className={styles.go} onClick={() => onGo(banner.goal)}>
            พาไป
          </button>
        </div>
      )}

      <ul className={styles.list}>
        {rows.map((row) => {
          if (!row.known) {
            return (
              <li key={row.id} className={styles.unknown}>
                <strong>{row.title}</strong>
              </li>
            );
          }
          return (
            <li key={row.id} className={styles.row} data-status={row.status}>
              <div className={styles.info}>
                <div className={styles.titleLine}>
                  <strong>{row.title}</strong>
                  <span className={styles.count}>{`${row.done}/${row.total}`}</span>
                </div>
                <p className={styles.step}>{row.step}</p>
              </div>
              {row.goal && (
                <button
                  type="button"
                  className={styles.go}
                  onClick={() => onGo(row.goal!)}
                  aria-label={`พาไป ${row.title}`}
                >
                  พาไป
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {(onFishBook || onLantern || onPoster) && (
        <div className={styles.footer}>
          {onLantern && (
            <button type="button" className={styles.go} onClick={onLantern}>
              {lanternCopy.again}
            </button>
          )}
          {onPoster && (
            <button type="button" className={styles.go} onClick={onPoster}>
              {posterCopy.open}
            </button>
          )}
          {onFishBook && (
            <button type="button" className={styles.go} onClick={onFishBook}>
              {FISH_BOOK_TEXT.button}
            </button>
          )}
        </div>
      )}
    </ModalShell>
  );
}

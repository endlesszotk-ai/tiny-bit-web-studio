"use client";

/**
 * Holds the lantern festival quest save (town/lanternQuest.ts): reads QUEST_KEY
 * once on mount, writes only when the serialized value changes, wraps every
 * storage call in try/catch, and never writes when `?quest=` review mode is on.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  NEW_QUEST,
  QUEST_KEY,
  parseQuest,
  questForReview,
  questValue,
  type QuestSave,
} from "@/town/lanternQuest";

export function useLanternQuest() {
  const [quest, setQuest] = useState<QuestSave>(NEW_QUEST);
  const questRef = useRef<QuestSave>(NEW_QUEST);
  const reviewRef = useRef(false);
  const lastWrittenRef = useRef("");

  useEffect(() => {
    const review = questForReview(window.location.search);
    if (review) {
      reviewRef.current = true;
      questRef.current = review;
      setQuest(review);
      return;
    }
    try {
      const raw = window.localStorage.getItem(QUEST_KEY);
      const parsed = parseQuest(raw);
      questRef.current = parsed;
      lastWrittenRef.current = questValue(parsed);
      setQuest(parsed);
    } catch {
      questRef.current = NEW_QUEST;
      setQuest(NEW_QUEST);
    }
  }, []);

  const change = useCallback((next: QuestSave) => {
    const serialized = questValue(next);
    questRef.current = next;
    setQuest(next);
    if (reviewRef.current || serialized === lastWrittenRef.current) return;
    try {
      window.localStorage.setItem(QUEST_KEY, serialized);
      lastWrittenRef.current = serialized;
    } catch {
      // Storage is off: this visit only.
    }
  }, []);

  const reset = useCallback(() => {
    if (!reviewRef.current) {
      try {
        window.localStorage.removeItem(QUEST_KEY);
      } catch {
        // Nothing stored.
      }
      lastWrittenRef.current = "";
    }
    questRef.current = NEW_QUEST;
    setQuest(NEW_QUEST);
  }, []);

  return { quest, questRef, change, reset };
}

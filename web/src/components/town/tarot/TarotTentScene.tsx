"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import sheetStyles from "./TarotSheet.module.css";
import styles from "./TarotTentScene.module.css";
import { TarotBeltPicker } from "./TarotBeltPicker";
import { TarotDeskStep } from "./TarotDeskStep";
import { TarotRevealStep } from "./TarotRevealStep";
import { TarotShareCard } from "./TarotShareCard";
import { TarotShuffleStep } from "./TarotShuffleStep";
import { TarotSpreadBoard, type TarotCardMeta } from "./TarotSpreadBoard";
import { ModalShell } from "@/components/ModalShell";
import { TAROT_DECK, TAROT_SPREADS } from "@/data/tarotDeck";
import type { DrawnCard, TarotSpread, TarotTopic } from "@/data/tarotDeck";
import { computeEssenceCard, drawSpread, shuffleDeck } from "@/lib/tarot/tarotEngine";
import type { TarotApiResponse } from "@/lib/tarot/tarotEngine";
import {
  getBrowserTarotStorage,
  loadMonthlyReading,
  saveDailyReading,
  saveMonthlyReading,
} from "@/lib/tarot/tarotStorage";
import type { SavedTarotReading } from "@/lib/tarot/tarotStorage";
import {
  TAROT_PORTFOLIO_HREF,
  TAROT_PORTFOLIO_LABEL,
  TAROT_QA_HREF,
  TAROT_QA_LABEL,
} from "@/lib/tarot/tarotLinks";
import {
  TAROT_CLOSE_LABEL,
  TAROT_LOADING_TEXT,
  TAROT_LOADING_TEXT_ONE,
  TAROT_SUIT_LABELS,
  TAROT_TODAY_LOCKED_NOTE,
  TAROT_UI_TITLE,
  buildProvisionalDailyReading,
  getAiSkippedNotice,
  getPreviousStep,
  requestTarotReading,
  resolveTopicSelection,
  sanitizeQuestionInput,
  type TarotStep,
} from "@/lib/tarot/tarotUi";
import { townAudio } from "@/town/townSound";

function playTarotSfx(name: "cardShuffle" | "cardFlip"): void {
  if (typeof document !== "undefined" && document.hidden) return;
  townAudio.play(name);
}

export interface TarotTentSceneProps {
  isOpen: boolean;
  onClose: () => void;
  showPortfolioLink?: boolean;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const handler = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };
    query.addEventListener("change", handler);
    return () => {
      query.removeEventListener("change", handler);
    };
  }, []);

  return reduced;
}

function buildCardsMetaMap(): Map<number, TarotCardMeta> {
  const map = new Map<number, TarotCardMeta>();
  for (const card of TAROT_DECK) {
    map.set(card.id, {
      nameTh: card.nameTh,
      suitLabel: TAROT_SUIT_LABELS[card.suit],
    });
  }
  return map;
}

export default function TarotTentScene({
  isOpen,
  onClose: closeNow,
  showPortfolioLink = false,
}: TarotTentSceneProps) {
  // ModalShell takes focus back to its close button whenever onClose identity changes.
  const onCloseRef = useRef(closeNow);
  onCloseRef.current = closeNow;
  const onClose = useCallback(() => onCloseRef.current(), []);

  const reducedMotion = usePrefersReducedMotion();
  const cardsMeta = useMemo(() => buildCardsMetaMap(), []);

  const [step, setStep] = useState<TarotStep>("desk");
  const [topic, setTopic] = useState<TarotTopic>("work");
  const [question, setQuestion] = useState("");
  const [spread, setSpread] = useState<TarotSpread>("three");
  const [allowReversed, setAllowReversed] = useState(true);
  const [shuffledDeck, setShuffledDeck] = useState<number[]>([]);
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [reading, setReading] = useState<TarotApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pickComplete, setPickComplete] = useState(false);
  const [todayLockedNote, setTodayLockedNote] = useState(false);
  const [savedMonth, setSavedMonth] = useState<SavedTarotReading | null>(null);

  const sceneRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const loadingRef = useRef<HTMLParagraphElement | null>(null);
  const readingRef = useRef<TarotApiResponse | null>(reading);
  readingRef.current = reading;
  const wasLoadingResultRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const prevStepRef = useRef<TarotStep>(step);
  const submittingRef = useRef(false);

  const scrollToTop = useCallback(() => {
    const scroller = sceneRef.current?.closest(".modal-body");
    if (scroller instanceof HTMLElement) {
      scroller.scrollTop = 0;
    }
  }, []);

  const cancelPendingRequest = useCallback(() => {
    requestIdRef.current += 1;
    submittingRef.current = false;
    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelPendingRequest();
    };
  }, [cancelPendingRequest]);

  const handleReset = useCallback(() => {
    cancelPendingRequest();
    setIsLoading(false);
    setTodayLockedNote(false);
    setPickComplete(false);
    setTopic("work");
    setSpread("three");
    setQuestion("");
    setReading(null);
    setDrawnCards([]);
    setStep("desk");
  }, [cancelPendingRequest]);

  useEffect(() => {
    if (!isOpen) {
      if (readingRef.current === null) {
        handleReset();
      } else {
        cancelPendingRequest();
        setIsLoading(false);
      }
      return;
    }
    const storage = getBrowserTarotStorage();
    setSavedMonth(loadMonthlyReading(storage, new Date()));
  }, [isOpen, cancelPendingRequest, handleReset]);

  useEffect(() => {
    if (!isOpen) {
      prevStepRef.current = step;
      return;
    }
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      scrollToTop();
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [step, isOpen, scrollToTop]);

  useEffect(() => {
    if (!isOpen || step !== "result") {
      wasLoadingResultRef.current = false;
      return;
    }
    if (isLoading) {
      wasLoadingResultRef.current = true;
      loadingRef.current?.focus({ preventScroll: true });
      return;
    }
    if (wasLoadingResultRef.current && reading !== null) {
      wasLoadingResultRef.current = false;
      scrollToTop();
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, step, isLoading, reading, scrollToTop]);

  const showSavedReading = useCallback(
    (saved: SavedTarotReading, lockedToday: boolean) => {
      cancelPendingRequest();
      setTopic(saved.topic);
      setSpread(saved.spread);
      setAllowReversed(saved.allowReversed);
      setQuestion(saved.question);
      setDrawnCards(saved.cards);
      setReading(saved.response);
      setTodayLockedNote(lockedToday);
      setIsLoading(false);
      setPickComplete(false);
      setStep("result");
    },
    [cancelPendingRequest]
  );

  const handleSelectTopic = (selectedTopic: TarotTopic) => {
    const storage = getBrowserTarotStorage();
    const now = new Date();
    const outcome = resolveTopicSelection(selectedTopic, storage, now);
    if (outcome.locked) {
      showSavedReading(outcome.saved, true);
      return;
    }
    setTopic(selectedTopic);
    setSpread(outcome.defaultSpread);
    setQuestion("");
    setTodayLockedNote(false);
    setReading(null);
    setDrawnCards([]);
    setPickComplete(false);
    setSavedMonth(outcome.savedMonth ?? loadMonthlyReading(storage, now));
  };

  const handleStartShuffle = () => {
    cancelPendingRequest();
    setShuffledDeck(shuffleDeck());
    setDrawnCards([]);
    setReading(null);
    setIsLoading(false);
    setTodayLockedNote(false);
    setPickComplete(false);
    playTarotSfx("cardShuffle");
    setStep("shuffle");
  };

  const runReading = useCallback(
    async (cardsToRead: DrawnCard[], activeTopic: TarotTopic, activeSpread: TarotSpread) => {
      cancelPendingRequest();
      submittingRef.current = true;
      const myRequestId = requestIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setDrawnCards(cardsToRead);
      setIsLoading(true);

      const cleanedQuestion = sanitizeQuestionInput(question);
      const storage = getBrowserTarotStorage();
      const now = new Date();

      let provisionalSaved = false;
      if (activeTopic === "today") {
        const provisional = buildProvisionalDailyReading({
          spread: activeSpread,
          allowReversed,
          question: cleanedQuestion,
          cards: cardsToRead,
        });
        provisionalSaved = saveDailyReading(storage, now, provisional);
      }

      const response = await requestTarotReading({
        topic: activeTopic,
        spread: activeSpread,
        allowReversed,
        cards: cardsToRead,
        question: cleanedQuestion.length > 0 ? cleanedQuestion : undefined,
        storage,
        now,
        signal: controller.signal,
      });

      if (!mountedRef.current || requestIdRef.current !== myRequestId || controller.signal.aborted) {
        return;
      }

      abortRef.current = null;
      submittingRef.current = false;
      setReading(response);
      setIsLoading(false);
      setTodayLockedNote(false);

      const record: SavedTarotReading = {
        topic: activeTopic,
        spread: activeSpread,
        allowReversed,
        question: cleanedQuestion,
        cards: cardsToRead,
        response,
      };
      if (activeTopic === "today") {
        if (provisionalSaved) {
          saveDailyReading(storage, now, record, { replace: true });
        }
      } else if (activeTopic === "month") {
        saveMonthlyReading(storage, now, record);
        setSavedMonth(record);
      }
    },
    [allowReversed, cancelPendingRequest, question]
  );

  const handleLastCardPicked = useCallback(
    (finalIndexes: number[]) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      let cards: DrawnCard[];
      try {
        cards = drawSpread({
          spread,
          deck: shuffledDeck,
          allowReversed,
          pickedIndexes: finalIndexes,
        });
      } catch (err) {
        submittingRef.current = false;
        throw err;
      }
      setPickComplete(true);
      void runReading(cards, topic, spread);
    },
    [allowReversed, runReading, shuffledDeck, spread, topic]
  );

  const handleTakeCard = useCallback(() => {
    playTarotSfx("cardFlip");
  }, []);

  const handleFlipCard = useCallback(() => {
    playTarotSfx("cardFlip");
  }, []);

  const handleShuffleDone = useCallback(() => {
    setStep("pick");
  }, []);

  const handlePickDone = useCallback(() => {
    setStep("reveal");
  }, []);

  const handleBack = useCallback(() => {
    const prev = getPreviousStep(step, pickComplete);
    if (prev !== null) {
      cancelPendingRequest();
      setIsLoading(false);
      setPickComplete(false);
      setStep(prev);
    }
  }, [cancelPendingRequest, pickComplete, step]);

  const activeSpreadDef = TAROT_SPREADS[spread];

  const essenceCardData = useMemo(() => {
    if (drawnCards.length === 0) return null;
    const essence = computeEssenceCard(drawnCards);
    const meta = cardsMeta.get(essence.cardId) ?? { nameTh: `ไพ่หมายเลข ${essence.cardId}`, suitLabel: "" };
    return {
      cardId: essence.cardId,
      nameTh: meta.nameTh,
      suitLabel: meta.suitLabel,
    };
  }, [drawnCards, cardsMeta]);

  const stepHeading = (() => {
    switch (step) {
      case "desk":
        return "อยากให้ไพ่ช่วยส่องเรื่องไหนครับ";
      case "shuffle":
        return "สับไพ่";
      case "pick":
        return "เลือกไพ่";
      case "reveal":
        return "เปิดไพ่";
      case "result":
        return "ผลคำทำนายจากพ่อหมอจ๋าย";
    }
  })();

  return (
    <ModalShell
      isOpen={isOpen}
      titleId="tarot-tent-title"
      titleRef={headingRef}
      kicker={TAROT_UI_TITLE}
      title={stepHeading}
      closeLabel={TAROT_CLOSE_LABEL}
      onClose={onClose}
      // Owner 2026-12-28: a tap beside the panel must not lose a draw in progress.
      closeOnBackdrop={step === "desk" || step === "result"}
      backdropClassName={styles.tentBackdrop}
      panelClassName={`${sheetStyles.tokens} ${styles.tentPanel}`}
    >
      <div ref={sceneRef} className={styles.scene}>
        {step === "desk" && (
          <TarotDeskStep
            topic={topic}
            spread={spread}
            question={question}
            allowReversed={allowReversed}
            savedMonth={savedMonth}
            onSelectTopic={handleSelectTopic}
            onSelectSpread={setSpread}
            onQuestionChange={setQuestion}
            onToggleReversed={() => setAllowReversed((prev) => !prev)}
            onOpenSavedMonth={() => {
              if (savedMonth !== null) {
                showSavedReading(savedMonth, false);
              }
            }}
            onStartShuffle={handleStartShuffle}
          />
        )}

        {step === "shuffle" && (
          <TarotShuffleStep reducedMotion={reducedMotion} onDone={handleShuffleDone} />
        )}

        {step === "pick" && (
          <TarotBeltPicker
            positions={activeSpreadDef.positions}
            reducedMotion={reducedMotion}
            onTakeCard={handleTakeCard}
            onLastCardPicked={handleLastCardPicked}
            onDone={handlePickDone}
            onBack={handleBack}
          />
        )}

        {step === "reveal" && (
          <TarotRevealStep
            cards={drawnCards}
            positions={activeSpreadDef.positions}
            cardsMeta={cardsMeta}
            reducedMotion={reducedMotion}
            onFlipCard={handleFlipCard}
            onRevealAll={() => setStep("result")}
            onFinish={() => setStep("result")}
          />
        )}

        {step === "result" && (
          <div className={styles.section}>
            {reading === null || essenceCardData === null ? (
              <p ref={loadingRef} tabIndex={-1} className={styles.loadingLine} role="status" aria-live="polite">
                {spread === "one" ? TAROT_LOADING_TEXT_ONE : TAROT_LOADING_TEXT}
              </p>
            ) : (
              <>
                {todayLockedNote && (
                  <p className={styles.lockedNote} role="status">
                    {TAROT_TODAY_LOCKED_NOTE}
                  </p>
                )}

                {(() => {
                  const aiSkippedNotice = getAiSkippedNotice(reading);
                  if (aiSkippedNotice === null) return null;
                  return (
                    <p className={sheetStyles.aiNotice} role="status">
                      {aiSkippedNotice}
                    </p>
                  );
                })()}

                <TarotSpreadBoard
                  spread={spread}
                  cards={drawnCards}
                  reading={reading}
                  cardsMeta={cardsMeta}
                  positions={activeSpreadDef.positions}
                  essenceCard={essenceCardData}
                />

                <TarotShareCard
                  cards={drawnCards}
                  cardsMeta={cardsMeta}
                  essenceCard={essenceCardData}
                  headline={reading.headline}
                  closingAdvice={reading.closingAdvice}
                  onReset={handleReset}
                  onClose={onClose}
                />

                {showPortfolioLink && (
                  <div className={styles.portfolioLinks}>
                    <Link href={TAROT_PORTFOLIO_HREF} prefetch={false} className={styles.portfolioLink}>
                      <>{TAROT_PORTFOLIO_LABEL}</>
                    </Link>
                    <Link href={TAROT_QA_HREF} prefetch={false} className={styles.qaLink}>
                      <>{TAROT_QA_LABEL}</>
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

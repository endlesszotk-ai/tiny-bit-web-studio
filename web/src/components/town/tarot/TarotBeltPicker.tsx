"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import styles from "./TarotTentScene.module.css";
import type { SpreadPositionDef } from "@/data/tarotDeck";
import {
  BELT_CARD_COUNT,
  BELT_CARD_H,
  BELT_CARD_W,
  BELT_FINISH_DELAY_MS,
  BELT_FLY_MS,
  BELT_SPEED_PX_PER_SEC,
  fillRemainingIndexes,
  getBeltCardLayout,
  getBeltMetrics,
  getCenteredBeltOffset,
  getInitialCursorIndex,
  getNextUntakenIndex,
  isBeltTap,
  normalizeBeltOffset,
} from "@/lib/tarot/tarotBelt";

export interface TarotBeltPickerProps {
  positions: readonly SpreadPositionDef[];
  reducedMotion: boolean;
  onTakeCard: (index: number) => void;
  onLastCardPicked: (finalIndexes: number[]) => void;
  onDone: () => void;
  onBack: () => void;
}

const CARD_INDEXES = Array.from({ length: BELT_CARD_COUNT }, (_, i) => i);

export function TarotBeltPicker({
  positions,
  reducedMotion,
  onTakeCard,
  onLastCardPicked,
  onDone,
  onBack,
}: TarotBeltPickerProps) {
  const total = positions.length;

  const [pickedIndexes, setPickedIndexes] = useState<number[]>([]);
  const [manualPause, setManualPause] = useState(reducedMotion);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardElsRef = useRef<Array<HTMLDivElement | null>>([]);

  const pickedRef = useRef<number[]>([]);
  const takenRef = useRef<Set<number>>(new Set());
  const takenVersionRef = useRef(0);
  const cardStateRef = useRef<WeakMap<HTMLDivElement, { taken: boolean; cursor: boolean; visible: boolean; transform: string }>>(new WeakMap());
  const lastLayoutRef = useRef<{
    vw: number;
    cardW: number;
    pitch: number;
    loopW: number;
    offset: number;
    taken: Set<number>;
    takenVersion: number;
    cursor: number;
    cardEls: Array<HTMLDivElement | null>;
  } | null>(null);
  const offsetRef = useRef(0);
  const lastTsRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const manualPauseRef = useRef(manualPause);
  const pointerHoldRef = useRef(false);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lastXRef = useRef(0);
  const movedRef = useRef(0);
  const targetCardRef = useRef<number | null>(null);
  const cursorIdxRef = useRef(-1);
  const isFlyingRef = useRef(false);
  const flyTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const activeFlyElRef = useRef<HTMLDivElement | null>(null);
  const completeFiredRef = useRef(false);
  const mountedRef = useRef(true);

  const onTakeCardRef = useRef(onTakeCard);
  onTakeCardRef.current = onTakeCard;
  const onLastCardPickedRef = useRef(onLastCardPicked);
  onLastCardPickedRef.current = onLastCardPicked;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  manualPauseRef.current = manualPause;

  useEffect(() => {
    setManualPause(reducedMotion);
    manualPauseRef.current = reducedMotion;
  }, [reducedMotion]);

  const getMetrics = useCallback(
    () => getBeltMetrics(cardElsRef.current[0]?.offsetWidth ?? BELT_CARD_W),
    []
  );

  const layoutBelt = useCallback(() => {
    const viewport = viewportRef.current;
    const vw = viewport?.clientWidth || 390;
    const { cardW, pitch, loopW } = getMetrics();
    const offset = offsetRef.current;
    const taken = takenRef.current;
    const takenVersion = takenVersionRef.current;
    const cursor = cursorIdxRef.current;
    const cardEls = cardElsRef.current;

    const prev = lastLayoutRef.current;
    if (
      prev &&
      prev.vw === vw &&
      prev.cardW === cardW &&
      prev.pitch === pitch &&
      prev.loopW === loopW &&
      prev.offset === offset &&
      prev.taken === taken &&
      prev.takenVersion === takenVersion &&
      prev.cursor === cursor &&
      prev.cardEls.length === BELT_CARD_COUNT
    ) {
      let sameEls = true;
      for (let i = 0; i < BELT_CARD_COUNT; i += 1) {
        if (prev.cardEls[i] !== cardEls[i]) {
          sameEls = false;
          break;
        }
      }
      if (sameEls) return;
    }

    lastLayoutRef.current = {
      vw,
      cardW,
      pitch,
      loopW,
      offset,
      taken,
      takenVersion,
      cursor,
      cardEls: Array.from({ length: BELT_CARD_COUNT }, (_, i) => cardEls[i] ?? null),
    };

    const cardStates = cardStateRef.current;
    for (let i = 0; i < BELT_CARD_COUNT; i += 1) {
      const el = cardEls[i];
      if (!el) continue;

      const isTaken = taken.has(i);
      const isCursor = !isTaken && i === cursor;
      const layout = getBeltCardLayout(i, offset, vw, loopW, pitch, cardW);
      const isVisible = layout.visible && !isTaken;
      const transform = isVisible
        ? `translate3d(${layout.x.toFixed(2)}px, ${layout.y.toFixed(2)}px, 0) rotate(${layout.rotDeg.toFixed(2)}deg)`
        : "";

      const state = cardStates.get(el);
      if (!state) {
        el.classList.toggle(styles.beltCardTaken, isTaken);
        el.classList.toggle(styles.beltCardCursor, isCursor);
        el.classList.toggle(styles.beltCardVisible, isVisible);
        if (isVisible) el.style.transform = transform;
        cardStates.set(el, { taken: isTaken, cursor: isCursor, visible: isVisible, transform });
        continue;
      }

      if (state.taken !== isTaken) {
        el.classList.toggle(styles.beltCardTaken, isTaken);
        state.taken = isTaken;
      }
      if (state.cursor !== isCursor) {
        el.classList.toggle(styles.beltCardCursor, isCursor);
        state.cursor = isCursor;
      }
      if (state.visible !== isVisible) {
        el.classList.toggle(styles.beltCardVisible, isVisible);
        state.visible = isVisible;
      }
      if (isVisible && state.transform !== transform) {
        el.style.transform = transform;
        state.transform = transform;
      }
    }
  }, [getMetrics]);

  const scheduleFinish = useCallback((finalIndexes: number[]) => {
    if (!completeFiredRef.current) {
      completeFiredRef.current = true;
      onLastCardPickedRef.current(finalIndexes);
    }
    if (finishTimerRef.current !== null) return;
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      if (mountedRef.current) {
        onDoneRef.current();
      }
    }, BELT_FINISH_DELAY_MS);
  }, []);

  const takeBeltCard = useCallback(
    (cardIdx: number, animate: boolean) => {
      if (isFlyingRef.current) return;
      if (pickedRef.current.length >= total) return;
      if (takenRef.current.has(cardIdx)) return;

      const slotIdx = pickedRef.current.length;
      const sourceEl = cardElsRef.current[cardIdx];
      const targetSlot = slotRefs.current[slotIdx];
      const srcRect = sourceEl ? sourceEl.getBoundingClientRect() : null;
      const dstRect = targetSlot ? targetSlot.getBoundingClientRect() : null;

      takenRef.current.add(cardIdx);
      takenVersionRef.current += 1;
      const nextPicked = [...pickedRef.current, cardIdx];
      pickedRef.current = nextPicked;
      if (cursorIdxRef.current === cardIdx) {
        cursorIdxRef.current = -1;
      }

      onTakeCardRef.current(cardIdx);

      const isLast = nextPicked.length >= total;
      if (isLast && !completeFiredRef.current) {
        completeFiredRef.current = true;
        onLastCardPickedRef.current(nextPicked);
      }

      if (animate && !reducedMotion && srcRect && dstRect && srcRect.width > 0) {
        isFlyingRef.current = true;
        layoutBelt();

        const fly = document.createElement("div");
        fly.className = styles.flyCard;
        fly.style.left = `${srcRect.left}px`;
        fly.style.top = `${srcRect.top}px`;
        fly.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
        document.body.appendChild(fly);
        activeFlyElRef.current = fly;

        const dx = dstRect.left - srcRect.left;
        const dy = dstRect.top - srcRect.top;
        const srcW = sourceEl && sourceEl.offsetWidth > 0 ? sourceEl.offsetWidth : BELT_CARD_W;
        const srcH = sourceEl && sourceEl.offsetHeight > 0 ? sourceEl.offsetHeight : BELT_CARD_H;
        const sx = dstRect.width / srcW;
        const sy = dstRect.height / srcH;

        void fly.offsetWidth;
        fly.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        fly.style.opacity = "0.95";

        flyTimerRef.current = window.setTimeout(() => {
          flyTimerRef.current = null;
          fly.remove();
          if (activeFlyElRef.current === fly) {
            activeFlyElRef.current = null;
          }
          isFlyingRef.current = false;
          if (!mountedRef.current) return;
          setPickedIndexes([...pickedRef.current]);
          layoutBelt();
          if (pickedRef.current.length >= total) {
            scheduleFinish(pickedRef.current);
          }
        }, BELT_FLY_MS);
      } else {
        setPickedIndexes([...nextPicked]);
        layoutBelt();
        if (isLast) {
          scheduleFinish(nextPicked);
        }
      }
    },
    [layoutBelt, reducedMotion, scheduleFinish, total]
  );

  useEffect(() => {
    mountedRef.current = true;
    lastTsRef.current = 0;
    layoutBelt();

    const tick = (ts: number) => {
      if (!mountedRef.current) return;
      if (lastTsRef.current === 0) {
        lastTsRef.current = ts;
      }
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      if (
        !manualPauseRef.current &&
        !pointerHoldRef.current &&
        !draggingRef.current &&
        !isFlyingRef.current &&
        pickedRef.current.length < total
      ) {
        const { loopW } = getMetrics();
        offsetRef.current = normalizeBeltOffset(offsetRef.current + BELT_SPEED_PX_PER_SEC * dt, loopW);
      }

      layoutBelt();
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
        flyTimerRef.current = null;
      }
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (activeFlyElRef.current !== null) {
        activeFlyElRef.current.remove();
        activeFlyElRef.current = null;
      }
      isFlyingRef.current = false;
    };
  }, [getMetrics, layoutBelt, total]);

  const findCardAtPoint = (clientX: number, clientY: number): number | null => {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return null;
    const card = el.closest("[data-belt-idx]") as HTMLElement | null;
    if (!card) return null;
    const raw = card.dataset.beltIdx;
    if (raw === undefined) return null;
    const idx = Number.parseInt(raw, 10);
    if (!Number.isInteger(idx) || takenRef.current.has(idx)) return null;
    return idx;
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (pointerIdRef.current !== null) return;
    pointerHoldRef.current = true;
    draggingRef.current = false;
    pointerIdRef.current = event.pointerId;
    startXRef.current = event.clientX;
    startYRef.current = event.clientY;
    lastXRef.current = event.clientX;
    movedRef.current = 0;
    targetCardRef.current = findCardAtPoint(event.clientX, event.clientY);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture errors on synthetic events.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerHoldRef.current || event.pointerId !== pointerIdRef.current) return;
    const dx = event.clientX - lastXRef.current;
    const totalMove = Math.hypot(event.clientX - startXRef.current, event.clientY - startYRef.current);
    movedRef.current = Math.max(movedRef.current, totalMove);
    lastXRef.current = event.clientX;
    if (!isBeltTap(movedRef.current)) {
      draggingRef.current = true;
      const { loopW } = getMetrics();
      offsetRef.current = normalizeBeltOffset(offsetRef.current + dx, loopW);
      layoutBelt();
    }
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, canceled: boolean) => {
    if (!pointerHoldRef.current || event.pointerId !== pointerIdRef.current) return;
    const wasDrag = draggingRef.current;
    const moved = movedRef.current;
    const target = targetCardRef.current;
    pointerHoldRef.current = false;
    draggingRef.current = false;
    pointerIdRef.current = null;
    targetCardRef.current = null;
    if (!canceled && !wasDrag && isBeltTap(moved) && target !== null) {
      takeBeltCard(target, true);
    }
  };

  const moveCursor = (dir: 1 | -1) => {
    setManualPause(true);
    manualPauseRef.current = true;
    const vw = viewportRef.current?.clientWidth || 390;
    const { cardW, pitch, loopW } = getMetrics();

    let nextIdx: number | null;
    if (cursorIdxRef.current < 0) {
      nextIdx = getInitialCursorIndex(offsetRef.current, vw, takenRef.current, BELT_CARD_COUNT, pitch, cardW);
    } else {
      nextIdx = getNextUntakenIndex(cursorIdxRef.current, dir, takenRef.current);
    }
    if (nextIdx === null) return;

    cursorIdxRef.current = nextIdx;
    offsetRef.current = getCenteredBeltOffset(nextIdx, vw, loopW, pitch, cardW);
    layoutBelt();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveCursor(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveCursor(-1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const idx = cursorIdxRef.current;
      if (idx >= 0 && !takenRef.current.has(idx)) {
        takeBeltCard(idx, true);
      }
    }
  };

  const handleAutoFill = () => {
    if (isFlyingRef.current || pickedRef.current.length >= total) return;
    const nextPicked = fillRemainingIndexes(pickedRef.current, total);
    pickedRef.current = nextPicked;
    takenRef.current = new Set(nextPicked);
    takenVersionRef.current += 1;
    cursorIdxRef.current = -1;
    setPickedIndexes(nextPicked);
    onTakeCardRef.current(nextPicked[nextPicked.length - 1]);
    layoutBelt();
    scheduleFinish(nextPicked);
  };

  const isComplete = pickedIndexes.length >= total;
  const nextPosition = !isComplete ? positions[pickedIndexes.length] : undefined;
  const statusText = isComplete
    ? `ครบทั้ง ${total} ใบแล้ว`
    : `ใบที่ ${pickedIndexes.length + 1} จาก ${total}: ${nextPosition?.labelTh ?? ""}`;

  const compactClass =
    total === 8
      ? `${styles.slotsCompact} ${styles.slotsCols4}`
      : total === 10
        ? `${styles.slotsCompact} ${styles.slotsCols5}`
        : "";

  return (
    <div className={styles.pickView}>
      <div className={styles.pickHead}>
        <p className={styles.pickStatus} role="status" aria-live="polite">
          {statusText}
        </p>
        <p className={styles.pickHint}>ใบไหนสะดุดใจ จิ้มใบนั้น</p>
      </div>

      <div className={`${styles.slotsWrap} ${compactClass}`}>
        {positions.map((pos, idx) => {
          const filled = idx < pickedIndexes.length;
          const isNext = idx === pickedIndexes.length;
          return (
            <div
              key={pos.position}
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              className={`${styles.slot} ${filled ? styles.slotFilled : isNext ? styles.slotNext : ""}`}
            >
              {filled && <div className={`${styles.atlasCard} ${styles.slotArt}`} aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      <div
        ref={viewportRef}
        className={styles.beltViewport}
        tabIndex={0}
        role="region"
        aria-label="แถวไพ่ 78 ใบ ใช้ลูกศรซ้ายขวาเลือกและกด Enter เพื่อหยิบ"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishPointer(event, false)}
        onPointerCancel={(event) => finishPointer(event, true)}
        onKeyDown={handleKeyDown}
      >
        {CARD_INDEXES.map((idx) => (
          <div
            key={idx}
            ref={(el) => {
              cardElsRef.current[idx] = el;
            }}
            data-belt-idx={idx}
            className={`${styles.atlasCard} ${styles.beltCard}`}
          />
        ))}
      </div>

      <div className={styles.pickActions}>
        {!isComplete && (
          <button type="button" className={styles.secondaryButton} onClick={onBack}>
            กลับ
          </button>
        )}
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => setManualPause((prev) => !prev)}
          disabled={isComplete}
        >
          {manualPause ? "เลื่อนต่อ" : "หยุดแถวไพ่"}
        </button>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={handleAutoFill}
          disabled={isComplete}
        >
          ให้พ่อหมอจ๋ายหยิบที่เหลือ
        </button>
      </div>
    </div>
  );
}

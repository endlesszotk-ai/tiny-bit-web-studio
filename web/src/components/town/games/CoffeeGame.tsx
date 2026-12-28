"use client";

/**
 * The coffee shop's espresso mini-game. The rules live in
 * town/coffee/espresso.ts and the picture in espressoRenderer.ts; the window
 * around it is GameShell.
 */
import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult } from "./GameShell";
import { useGuide } from "./useGuide";
import { useGameState } from "./useGameState";
import {
  COFFEE_HINTS,
  COFFEE_LATTE,
  COFFEE_LEANS,
  COFFEE_NOTES,
  COFFEE_ROASTS,
  COFFEE_STEPS,
  COFFEE_STEP_COUNT,
  COFFEE_STEP_NUMBER,
  COFFEE_TEXT as TEXT,
} from "@/data/coffeeGame";
import { SHELL_TEXT } from "@/data/games/shell";
import {
  GRIND_MAX,
  GRIND_MIN,
  RUN_KEY,
  TIME_MAX,
  TIME_MIN,
  cancelHold,
  cleanSeconds,
  grindLean,
  latteFor,
  newGame,
  newPuck,
  nextCup,
  parseRun,
  press,
  release,
  tap,
  tick,
  turnGrind,
  type CoffeeState,
  type Shot,
  type Step,
} from "@/town/coffee/espresso";
import { LESSON } from "@/town/coffee/lesson";
import { STAGE_H, STAGE_W, STAGE_WIDE, drawStage } from "@/town/coffee/espressoRenderer";
import { pourTick } from "@/town/coffee/sfx";
import { townAudio } from "@/town/townSound";
import styles from "./GameShell.module.css";
import own from "./CoffeeGame.module.css";

const STAGE = { w: STAGE_W, h: STAGE_H };
const WIDE_STAGE = { w: STAGE_WIDE, h: STAGE_H };
const WIDE_SCREEN = "(min-width: 1000px) and (min-height: 600px)";
/** Seconds between the drip sounds of a running shot. */
const DRIP_SOUND_GAP = 0.33;
/** Grams between the rising ticks of a running shot. */
const TICK_G = 5;
/** Steps with a running clock: leaving the page pauses them. */
const TIMED_STEPS: ReadonlySet<Step> = new Set(["level", "tamp", "lock", "shot", "drip"]);

/** Everything of the state that shows in the DOM; a change re-renders. */
const domKey = (s: CoffeeState) =>
  [s.step, s.holding, s.settle > 0, s.note, s.grind, s.slow, Math.round(s.shotTime), s.bed.taps, s.grams.toFixed(1)].join();

function playSounds(before: CoffeeState, after: CoffeeState) {
  if (before.step === "grind" && after.step === "spread") townAudio.play("grind");
  if (after.bed.taps > before.bed.taps) townAudio.play("knock");
  if (before.settle === 0 && after.settle > 0) {
    if (after.step === "tamp") townAudio.play("tampDown");
    if (after.step === "lock") townAudio.play(after.note === "good" ? "lockIn" : "clang");
  }
  if (after.step === "shot" && Math.floor(after.grams / TICK_G) > Math.floor(before.grams / TICK_G)) {
    townAudio.playNotes(pourTick(after.grams));
  }
  if (before.step !== "result" && after.step === "result" && after.result) {
    const { verdict } = after.result;
    townAudio.play(verdict === "perfect" ? "fanfare" : verdict === "pass" ? "chargeDing" : "ouch");
  }
}

function readRun(): number {
  try {
    return parseRun(localStorage.getItem(RUN_KEY));
  } catch {
    return 0;
  }
}

function keepRun(run: number) {
  try {
    localStorage.setItem(RUN_KEY, String(run));
  } catch {
    // Storage blocked: the run lasts until the window closes.
  }
}

function verdictTitle(result: Shot): string {
  if (result.verdict === "perfect") return TEXT.perfect;
  if (result.verdict === "pass") return TEXT.pass;
  return result.time === "fast" ? TEXT.under : result.time === "slow" ? TEXT.over : TEXT.offWeight;
}

export default function CoffeeGame(props: GameProps) {
  const { meta, stamped, best, rand, slow, onSlow, onStamp, onBest, onClose, portrait } = props;
  /** Moments on the game's clock that the drawing reacts to. */
  const momentsRef = useRef({ now: 0, tapAt: -Infinity, bangAt: -Infinity, dripAt: -Infinity });
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_SCREEN).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE_SCREEN);
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const stage = wide ? WIDE_STAGE : STAGE;
  const [longestRun, setLongestRun] = useState(readRun);
  /** The stamp was won with the shot on the card, not with an earlier one. */
  const [stampIsNew, setStampIsNew] = useState(false);
  const tapSideRef = useRef<"left" | "right">("left");
  const { view, stateRef, commit } = useGameState<CoffeeState>(() => newGame(rand, slow), domKey, (before, after) => {
    playSounds(before, after);
    if (after.note === "bang" && before.note !== "bang") momentsRef.current.bangAt = momentsRef.current.now;
    if (before.step !== "result" && after.result?.verdict === "perfect") {
      setStampIsNew(!stamped);
      onStamp();
      onBest(after.shots);
      if (after.shots === 1 && after.streak + 1 > longestRun) {
        setLongestRun(after.streak + 1);
        keepRun(after.streak + 1);
      }
    }
    guide.check(after);
  });
  const guide = useGuide(props, LESSON, view, (rect) => ({ ...rect, x: rect.x + (stage.w - STAGE_W) / 2 }));

  const draw = (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) => {
    const { tapAt, bangAt } = momentsRef.current;
    const fx = { tapSide: tapSideRef.current, sinceTap: clock - tapAt, sinceBang: clock - bangAt };
    drawStage(ctx, stateRef.current, clock, reduced, fx, stage.w);
  };

  const onTick = (dt: number, clock: number) => {
    const moments = momentsRef.current;
    moments.now = clock;
    commit(tick(stateRef.current, dt));
    const { step, grams } = stateRef.current;
    if (step === "shot" && grams > 0 && clock - moments.dripAt >= DRIP_SOUND_GAP) {
      moments.dripAt = clock;
      townAudio.play("drip");
    }
  };

  const onPress = () => {
    const state = stateRef.current;
    if (state.step !== "result") commit(press(state));
    else commit(state.result?.verdict === "perfect" ? nextCup(state, rand) : newPuck(state, rand));
  };

  const tapSide = (side: "left" | "right") => {
    const next = tap(stateRef.current, side);
    if (next === stateRef.current) return;
    tapSideRef.current = side;
    momentsRef.current.tapAt = momentsRef.current.now;
    commit(next);
  };

  const turn = (delta: -1 | 1) => commit(turnGrind(stateRef.current, delta));

  const toggleSlow = () => {
    const next = !stateRef.current.slow;
    commit({ ...stateRef.current, slow: next });
    onSlow(next);
  };

  const { step, result, previous, shots } = view;
  const info = COFFEE_STEPS[step];
  const note = view.note ? COFFEE_NOTES[step]?.[view.note] : undefined;
  const pouring = step === "shot" || step === "drip";
  const perfect = result?.verdict === "perfect";
  const action = step === "result" && perfect ? TEXT.again : info.action;
  // Would this grind have been on time with a clean puck?
  const clean = result ? cleanSeconds(result, view.sweet) : 0;
  const goodGrind = clean >= TIME_MIN && clean <= TIME_MAX;
  const lastShot =
    previous &&
    `${TEXT.previous}: ${TEXT.grindShort} ${previous.grind} · ${previous.seconds} ${TEXT.secondsUnit} · ${previous.grams} ${TEXT.gramsUnit}`;

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={`${TEXT.shotsUnit} ${shots} · ${COFFEE_STEP_NUMBER[step]}/${COFFEE_STEP_COUNT}`}
      step={step}
      stage={stage}
      stageLabel={info.name}
      timed={TIMED_STEPS.has(step)}
      isResult={() => stateRef.current.step === "result"}
      draw={draw}
      tick={onTick}
      main={{
        label: action,
        disabled: step === "drip",
        holding: view.holding,
        onPress,
        onRelease: () => commit(release(stateRef.current)),
        onCancel: () => commit(cancelHold(stateRef.current)),
      }}
      aux={
        step === "grind"
          ? [{ id: "slow", label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff, pressed: view.slow, onPress: toggleSlow }, ...(shots === 1 ? [{ id: "teach", label: SHELL_TEXT.replayGuide, onPress: () => guide.replay(stateRef.current) }] : [])]
          : step === "result"
            ? [{ id: "back", label: TEXT.back, onPress: onClose }]
            : []
      }
      onDir={(dir) => {
        if (dir === "up" || dir === "down") return false;
        if (stateRef.current.step === "grind") turn(dir === "left" ? -1 : 1);
        else tapSide(dir);
      }}
      onClose={onClose}
      guide={guide.view}
    >
      {step !== "result" && (
        <>
          <div className={styles.slot}>
            {step === "grind" && (
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => turn(-1)}
                  aria-label={TEXT.grindDown}
                  aria-disabled={view.grind <= GRIND_MIN}
                >
                  −
                </button>
                <p className={styles.number} aria-live="polite">
                  {TEXT.grind} {view.grind}
                </p>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => turn(1)}
                  aria-label={TEXT.grindUp}
                  aria-disabled={view.grind >= GRIND_MAX}
                >
                  +
                </button>
              </div>
            )}
            {step === "spread" && (
              <div className={styles.row}>
                <button type="button" className={`${styles.button} ${styles.wide}`} onClick={() => tapSide("left")}>
                  {TEXT.tapLeft}
                </button>
                <button type="button" className={`${styles.button} ${styles.wide}`} onClick={() => tapSide("right")}>
                  {TEXT.tapRight}
                </button>
              </div>
            )}
            {pouring && (
              <div className={styles.row}>
                <p className={styles.readout}>
                  <span>{TEXT.time}</span>
                  <strong>
                    {Math.round(view.shotTime)} {TEXT.secondsUnit}
                  </strong>
                </p>
                <p className={styles.readout}>
                  <span>{TEXT.liquid}</span>
                  <strong>
                    {view.grams.toFixed(1)} {TEXT.gramsUnit}
                  </strong>
                </p>
              </div>
            )}
          </div>
          {(step === "grind" || step === "ready") && <p className={styles.goal}>{TEXT.goal}</p>}
          {step === "grind" && (
            <p className={styles.how}>
              <strong>
                {COFFEE_ROASTS[view.roast]} <span className={own.phrase}>{COFFEE_LEANS[grindLean(view.roast, view.sweet)]}</span>
              </strong>
            </p>
          )}
          {step === "grind" && previous ? (
            <>
              <p className={styles.previous}>{lastShot}</p>
              {previous.hint !== "perfect" && <p className={styles.how}>{COFFEE_HINTS[previous.hint]}</p>}
            </>
          ) : step === "grind" && view.streak > 0 ? (
            <p className={styles.how}>{TEXT.busy(view.streak)}</p>
          ) : guide.view && step !== "grind" ? null : (
            <p className={styles.how}>
              <strong>{info.name}</strong> {info.how}
            </p>
          )}
        </>
      )}

      <p className={view.note === "good" ? styles.noteGood : styles.note} aria-live="polite">
        {note}
      </p>

      <div aria-live="polite">
        {step === "result" && result && (
          <GameResult
            title={verdictTitle(result)}
            lines={[
              {
                id: "grind",
                ok: goodGrind,
                text: `${TEXT.grind} ${result.grind}`,
              },
              { id: "time", ok: result.time === "ok", text: `${TEXT.time} ${result.seconds} ${TEXT.secondsUnit}` },
              { id: "yield", ok: result.yield === "ok", text: `${TEXT.liquid} ${result.grams} ${TEXT.gramsUnit}` },
              {
                id: "puck",
                ok: result.worst === null,
                text: result.worst ? `${TEXT.puckBad} ${COFFEE_STEPS[result.worst].name}` : TEXT.puckOk,
              },
            ]}
            // The first stamp is the news; from then on the records are.
            note={
              !perfect || best === null ? (
                lastShot
              ) : stampIsNew ? (
                <strong className={styles.earned}>{meta.stampEarned}</strong>
              ) : (
                `${SHELL_TEXT.best}: ${best} ${TEXT.shotsUnit}${longestRun > 0 ? ` · ${TEXT.longestRun(longestRun)}` : ""}`
              )
            }
            portrait={portrait}
          >
            {result.verdict !== "fail" && <p>{TEXT.praise}</p>}
            {result.hint !== "perfect" && <p>{COFFEE_HINTS[result.hint]}</p>}
            {perfect && <p>{COFFEE_LATTE[latteFor(shots)](shots, view.streak + 1)}</p>}
            {result.verdict === "pass" && !goodGrind && <p>{TEXT.masked}</p>}
          </GameResult>
        )}
      </div>
    </GameShell>
  );
}

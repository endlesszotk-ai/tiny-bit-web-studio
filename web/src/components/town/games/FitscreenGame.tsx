"use client";

/**
 * The guild's mini-game: hammer a web page until it fits the screen that is
 * closing in. Rules in town/games/fitscreen/logic.ts, picture in renderer.ts;
 * the window around it is GameShell.
 */
import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult, type Hotspot } from "./GameShell";
import { useGuide } from "./useGuide";
import { useGameState } from "./useGameState";
import { useLayout } from "./useLayout";
import {
  FIT_HINTS,
  FIT_JAI,
  FIT_NOTES as NOTES,
  FIT_RESULT as RESULT,
  FIT_ROWS,
  FIT_SCREENS,
  FIT_STATE as STATE,
  FIT_TEXT as TEXT,
  FIT_QUICK,
  bringsNew,
  nextLine,
} from "@/data/games/fitscreen";
import { SHELL_TEXT } from "@/data/games/shell";
import {
  HEARTS,
  ROWS,
  ROW_COUNT,
  catOn,
  fitOf,
  hit,
  lineOf,
  moveRow,
  newRound,
  nextLevel,
  nextTempo,
  popupCovers,
  popupOn,
  screenOf,
  start,
  tick,
  widthOf,
  wonWithEase,
  type FitEvent,
  type FitState,
  type ScreenKind,
} from "@/town/games/fitscreen/logic";
import { LESSON } from "@/town/games/fitscreen/lesson";
import { COL, drawFit, layoutFor, newFx, resultLayoutFor, targetRect } from "@/town/games/fitscreen/renderer";
import { SFX, soundOf } from "@/town/games/fitscreen/sfx";
import { HERO_CHOICES } from "@/town/townCast";
import { townAudio } from "@/town/townSound";
import shell from "./GameShell.module.css";
import styles from "./FitscreenGame.module.css";

/** How long the words of a surprise stand. */
const SURPRISE_NOTE_S = 2.5;
/** How long a new screen ignores the hammer. */
const NEW_SCREEN_GUARD_S = 0.6;

const domKey = (s: FitState) => [s.phase, s.index, s.hearts, s.score, s.level, s.slow, s.row, s.chain, s.waits, s.shapes.join(""), lineOf(s), popupOn(s), catOn(s)].join();

const names = (rows: readonly number[]) => rows.map((i) => FIT_ROWS[ROWS[i].id]).join(" ");

/** How a row stands, for whoever cannot see the picture. */
function stateOf(s: FitState, row: number): string {
  if (popupCovers(s, row)) return STATE.popup;
  if (catOn(s) === row) return STATE.cat;
  return STATE[fitOf(row, s.shapes[row], lineOf(s))];
}

/** What an event says under the picture; null leaves the last words standing. */
function noteOf(event: FitEvent, kind: ScreenKind): string | null {
  switch (event.kind) {
    case "hit":
      if (event.to > event.from) return NOTES.sprang;
      if (event.fit === "small") return NOTES.small;
      return event.close ? NOTES.close : event.fit === "exact" ? NOTES.exact : "";
    case "screen":
      return event.turn ? (kind === "side" ? NOTES.turn : NOTES.change) : "";
    case "land": {
      const over = event.fits.flatMap((f, i) => (f === "over" ? [i] : []));
      return over.length > 0 ? NOTES.over(names(over)) : event.bonus > 0 ? NOTES.early(event.bonus) : event.clean ? NOTES.clean : NOTES.landSmall;
    }
    case "flip":
    case "popIn":
    case "popOff":
    case "cat":
    case "catIn":
    case "slam":
      return NOTES[event.kind];
    default:
      return null;
  }
}

export default function FitscreenGame(props: GameProps) {
  const { meta, stamped, best, rand, slow, onSlow, onStamp, onBest, onClose, portrait, art, heroIndex } = props;
  const playLayout = useLayout(layoutFor);
  const resultLayout = useLayout(resultLayoutFor);
  const fxRef = useRef(newFx());
  const clockRef = useRef(0);
  const stepRef = useRef(0);
  const noteUntilRef = useRef(0);
  const [note, setNote] = useState("");
  /** The best score before this round, to tell a new one. */
  const [oldBest, setOldBest] = useState(best);

  const onEvent = (event: FitEvent, before: FitState, after: FitState) => {
    const fx = fxRef.current;
    const now = clockRef.current;
    const words = noteOf(event, screenOf(after).kind);
    // What a surprise asks for stays readable under the next hits.
    const surprise = event.kind === "flip" || event.kind === "popIn" || event.kind === "catIn";
    if (surprise) noteUntilRef.current = now + SURPRISE_NOTE_S;
    if (words !== null && (surprise || event.kind === "screen" || event.kind === "land" || event.kind === "popOff" || now >= noteUntilRef.current)) setNote(words);
    townAudio.playNotes(soundOf(event));
    if (event.kind === "hit") {
      fx.rows[event.row] = { at: now, from: event.from, hit: true };
      Object.assign(fx, { hitAt: now, hitRow: event.row, hitX: playLayout.x + event.to * COL });
    } else if (event.kind === "popHit" || event.kind === "popOff") {
      Object.assign(fx, { hitAt: now, hitRow: after.row, hitX: playLayout.x + 98, popHitAt: now });
      if (event.kind === "popOff") Object.assign(fx, { popOffAt: now, popOffRow: event.row });
    } else if (event.kind === "cat") {
      fx.catAt = now;
    } else if (event.kind === "flip") {
      fx.flipAt = now;
    } else if (event.kind === "screen") {
      Object.assign(fx, { screenAt: now, turned: event.turn, popOffAt: -9 });
      after.shapes.forEach((shape, row) => {
        if (shape !== before.shapes[row]) fx.rows[row] = { at: now, from: widthOf(row, before.shapes[row]), hit: false };
      });
    } else if (event.kind === "land") {
      fx.landAt = now;
    }
  };

  const { view, stateRef, commit } = useGameState<FitState>(() => newRound(1, rand, slow), domKey, (before, after) => {
    if (after.row !== before.row) Object.assign(fxRef.current, { moveAt: clockRef.current, moveFrom: before.row });
    if (after.events !== before.events) for (const event of after.events) onEvent(event, before, after);
    if (before.phase !== "result" && after.result) {
      onBest(after.score);
      if (after.result.won) onStamp();
    }
    guide.check(after);
  });
  const guide = useGuide(props, LESSON, view, (target) => targetRect(playLayout, view, target));

  // What Jai says now is the news; the words before it are old.
  const taughtNow = guide.view?.step;
  useEffect(() => {
    if (taughtNow) setNote("");
  }, [taughtNow]);

  const onTick = (dt: number, clock: number) => {
    clockRef.current = clock;
    commit(tick(stateRef.current, dt));
    // The wall's steps, quicker as it gets close.
    const { phase, t, slam } = stateRef.current;
    if (phase !== "run" || t <= 0 || slam) return;
    const gap = 0.52 - 0.3 * (t / screenOf(stateRef.current).time);
    if (clock - stepRef.current < gap) return;
    stepRef.current = clock;
    townAudio.playNotes(SFX.step);
  };

  const { phase, result, level } = view;
  const next = nextLevel(view);
  const layout = result ? resultLayout : playLayout;
  const deal = (at: number, tempo: number) => {
    setOldBest(best);
    setNote("");
    fxRef.current = newFx();
    commit(newRound(at, rand, stateRef.current.slow, tempo));
  };
  const again = () => {
    deal(next, nextTempo(stateRef.current));
    // Straight back into the action.
    commit(start(stateRef.current));
  };
  const teach = () => {
    deal(1, 0);
    guide.replay(stateRef.current);
  };
  const strike = (row: number) => {
    const state = stateRef.current;
    // A tap still meant for the last screen does not start this one.
    if (state.waits && clockRef.current - fxRef.current.screenAt < NEW_SCREEN_GUARD_S) return;
    commit(hit(state, row));
  };
  const onPress = () => {
    const state = stateRef.current;
    if (state.phase === "ready" && !guide.view) commit(start(state));
    else if (state.phase === "result") again();
    // While Jai points at a row, the button hits that one.
    else strike(typeof guide.target === "number" ? guide.target : guide.target === "popup" ? screenOf(state).popup!.row : state.row);
  };
  const toggleSlow = () => {
    const slower = !stateRef.current.slow;
    commit({ ...stateRef.current, slow: slower });
    onSlow(slower);
  };

  const spots: Hotspot[] =
    phase === "result"
      ? []
      : ROWS.map(({ id }, row) => ({
          id,
          label: `${TEXT.row(row + 1, FIT_ROWS[id])} ${stateOf(view, row)}`,
          tab: false,
          x: 0,
          y: layout.y + row * layout.rowH,
          w: layout.w,
          h: layout.rowH,
          onPress: () => strike(row),
        }));

  const slowButton = {
    id: "slow",
    label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff,
    pressed: view.slow,
    onPress: toggleSlow,
  };
  const struck = typeof guide.target === "number" ? guide.target : guide.target === "popup" ? screenOf(view).popup!.row : view.row;
  const onlyPopup = popupOn(view) && view.shapes.every((shape, row) => fitOf(row, shape, lineOf(view)) === "exact");
  const teachButton = { id: "teach", label: SHELL_TEXT.replayGuide, onPress: teach };
  const screen = screenOf(view);
  const exact = RESULT.exact(view.exact, ROW_COUNT * (view.index + 1));
  const newBest = result !== null && (result.won || oldBest !== null) && view.score > (oldBest ?? 0);

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={TEXT.chip(level, view.index + 1, view.screens.length)}
      step={phase}
      stage={layout}
      stageLabel={TEXT.stage}
      timed={(phase === "run" && !view.waits) || phase === "land"}
      isResult={() => stateRef.current.phase === "result"}
      draw={(ctx, clock, reduced) =>
        drawFit(ctx, layout, stateRef.current, fxRef.current, { art, hero: HERO_CHOICES[heroIndex].sprite }, clock, reduced)
      }
      tick={onTick}
      main={{
        label: phase === "ready" && !guide.view ? TEXT.start : phase === "result" ? (result?.won ? TEXT.next(next) : TEXT.again) : TEXT.hit(popupCovers(view, struck) ? TEXT.popup : FIT_ROWS[ROWS[struck].id]),
        onPress,
      }}
      aux={
        phase === "ready"
          ? [slowButton, teachButton]
          : phase === "result"
            ? [{ id: "back", label: TEXT.back, onPress: onClose }, slowButton, ...(result?.won ? [] : [teachButton])]
            : []
      }
      guide={guide.view}
      onDir={(dir) => {
        if (dir === "left" || dir === "right") return false;
        commit(moveRow(stateRef.current, dir === "up" ? -1 : 1));
      }}
      onKey={(key, repeat) => {
        const row = Number(key) - 1;
        if (!(row >= 0 && row < ROW_COUNT)) return false;
        if (!repeat && stateRef.current.phase !== "result") strike(row);
        return true;
      }}
      hotspots={spots}
      onClose={onClose}
    >
      {guide.view ? (
        <div className={guide.view.next ? styles.taught : `${styles.taught} ${styles.onPicture}`} />
      ) : result === null ? (
        <div className={phase === "ready" ? styles.play : `${styles.play} ${styles.onPicture}`}>
          {phase === "ready" ? (
            <>
              <p className={shell.goal}>{TEXT.goal}</p>
              <p className={shell.how}>{TEXT.how}</p>
              <p className={styles.keys}>{TEXT.keys}</p>
            </>
          ) : (
            <>
              <p className={styles.screen}>
                {/* Until the customer changes their mind the line is that of another screen. */}
                <strong>{FIT_SCREENS[lineOf(view) === screen.wall ? screen.kind : "side"]}</strong>
                <span>
                  {TEXT.score} <b>{view.score}</b>
                </span>
                <span className={styles.hidden}>{TEXT.hearts(view.hearts, HEARTS)}</span>
              </p>
              <p className={styles.note} data-line={lineOf(view)} aria-live="polite">
                {onlyPopup ? TEXT.popupLeft : note || (view.waits ? TEXT.waits : TEXT.goal)}
              </p>
              <p className={styles.keys}>{TEXT.keys}</p>
            </>
          )}
        </div>
      ) : (
        <div className={styles.result} aria-live="polite">
          <GameResult
            title={result.perfect ? RESULT.perfect : result.won ? RESULT.won : RESULT.lost}
            lines={[
              result.won
                ? { id: "hearts", ok: true, text: RESULT.heartsLeft(view.hearts) }
                : {
                    id: "crushed",
                    ok: false,
                    text: RESULT.crushed(FIT_SCREENS[screen.kind], result.crushed.map((id) => FIT_ROWS[id]).join(" ")),
                  },
              // No cross on a win: a round that got through did not fail.
              ...(result.won && !result.perfect ? [] : [{ id: "exact", ok: result.perfect, text: exact }]),
            ]}
            note={
              <>
                {result.won && !result.perfect && `${exact} · `}
                {TEXT.score} <strong>{view.score}</strong> · {newBest ? RESULT.newBest : `${SHELL_TEXT.best} ${best ?? view.score}`}
              </>
            }
            portrait={portrait}
            earned={result.won && level === 1 ? meta.stampEarned : undefined}
          >
            {result.won && <p>{FIT_JAI}</p>}
            {wonWithEase(view) && <p>{FIT_QUICK}</p>}
            <p>{result.hint === "perfect" || (result.won && bringsNew(level)) ? nextLine(level) : FIT_HINTS[result.hint]}</p>
          </GameResult>
        </div>
      )}
    </GameShell>
  );
}

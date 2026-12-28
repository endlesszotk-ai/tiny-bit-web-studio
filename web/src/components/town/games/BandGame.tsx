"use client";

/**
 * The inn's mini-game: put notes on eight steps until all five guests dance.
 * Rules in town/games/band/logic.ts, sounds in sfx.ts, picture in renderer.ts;
 * the window around it is GameShell.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { type Hotspot } from "./GameShell";
import { useGameState } from "./useGameState";
import { useGuide } from "./useGuide";
import { useLayout } from "./useLayout";
import { useTownTheme } from "../useTownTheme";
import { BAND_GUESTS, BAND_GUIDE, BAND_JOINS, BAND_TEXT as TEXT, BAND_WISHES, rowName } from "@/data/games/band";
import { SHELL_TEXT } from "@/data/games/shell";
import {
  EMPTY,
  FIRST_SONG,
  GRID_ROWS,
  GUESTS,
  STEPS,
  TEMPOS,
  askGuest,
  dancers,
  encore,
  isOn,
  moveCell,
  newBand,
  progressOf,
  putCell,
  randomSong,
  setSong,
  stepSeconds,
  tick,
  wishOf,
  type BandState,
} from "@/town/games/band/logic";
import { CELL, LOW_CELL, cellAt, drawBand, guestSpot, layoutFor, listLayoutFor, newBandFx, rowHeight, rowsOf, type Tab } from "@/town/games/band/renderer";
import { LESSON, targetRect } from "@/town/games/band/lesson";
import { leastEdits } from "@/town/games/band/least";
import { SFX, beatNotes, cellNotes } from "@/town/games/band/sfx";
import { hasSound, sameSong } from "@/town/townTheme";
import { townAudio } from "@/town/townSound";
import styles from "./BandGame.module.css";

const domKey = (s: BandState) =>
  [
    ...Object.values(s.song).map((row) => row.map(Number).join("")),
    s.song.tune.map((n) => n ?? "-").join(""),
    s.wishes.join(""),
    s.tempo,
    s.playing,
    s.row,
    s.step,
    s.asked,
    s.full,
    s.houses,
  ].join();

/** Seconds without a tap before a tab turns by itself. */
const TURN_S = 0.6;

/** Notes of the step after this one, set on the clock now so frames cannot make them wobble. */
function playAhead(state: BandState, late: number) {
  const wait = Math.max(0, stepSeconds(state.tempo) - late);
  townAudio.playNotes(beatNotes(state, state.beat + 1).map((n) => ({ ...n, at: (n.at ?? 0) + wait })));
}

export default function BandGame(props: GameProps) {
  const { meta, stamped, best, rand, onStamp, onBest, onClose, art, night, season } = props;
  const one = useLayout(layoutFor);
  const all = useLayout(listLayoutFor);
  const [tab, setTab] = useState<Tab>("beat");
  const [note, setNote] = useState("");
  /** The stamp was earned in this visit, so the party tells about it once. */
  const [earned, setEarned] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const fxRef = useRef(newBandFx());
  const clockRef = useRef(0);
  /** What the finger paints as it slides: notes on, or off. */
  const paintRef = useRef(true);
  /** On two tabs: when to turn to the asked guest's rows, and whether a finger is still on the grid. */
  const turnRef = useRef<number | null>(null);
  const fingerRef = useRef(false);

  // The game makes its own music.
  useEffect(() => {
    townAudio.holdMusic(true);
    return () => townAudio.holdMusic(false);
  }, []);

  const { view, stateRef, commit } = useGameState<BandState>(newBand, domKey, (before, after) => {
    guide.check(after);
    if (after.houses > before.houses) {
      fxRef.current.houseAt = clockRef.current;
      townAudio.playNotes(SFX.house);
      setEarned(!stamped);
      setNote("");
      onStamp();
      // The first song only shows how it goes; from the second on every change counts.
      const over = after.edits - leastEdits(after.from, after.wishes);
      if (after.houses > 1) onBest(over);
      setNewBest(after.houses > 1 && over < (best ?? Infinity));
    }
    if (after.asked !== before.asked && !after.full) turnRef.current = clockRef.current + TURN_S;
    if (after.song === before.song && after.wishes === before.wishes) return;
    const was = dancers(before.song, before.wishes);
    const now = dancers(after.song, after.wishes);
    const up = now.findIndex((d, i) => d && !was[i]);
    const down = now.findIndex((d, i) => !d && was[i]);
    now.forEach((d, i) => {
      if (d && !was[i]) fxRef.current.upAt[i] = clockRef.current;
    });
    if (after.full) return;
    // New wishes: everyone sits down at once, which needs no word for each.
    if (after.wishes !== before.wishes) setNote("");
    else if (up >= 0) {
      const left = now.flatMap((d, i) => (d ? [] : [i]));
      setNote(left.length === 1 ? TEXT.last(BAND_GUESTS[GUESTS[left[0]]]) : BAND_JOINS[GUESTS[up]]);
      townAudio.playNotes(SFX.up);
    } else if (down >= 0) {
      setNote(TEXT.sat(BAND_GUESTS[GUESTS[down]]));
    }
  });

  // The first song, its party included, goes one wish at a time.
  const layout = view.houses > (view.full ? 1 : 0) ? all : one;
  const rows = rowsOf(layout, tab);
  const guide = useGuide(props, LESSON, view, (target) => targetRect(layout, tab, target));

  /** On two tabs, show the one this guest's wish is about. */
  const turnTo = (state: BandState) => {
    const about = wishOf(state.wishes, state.asked).rows;
    if (about.length < GRID_ROWS.length) setTab(typeof about[0] === "number" ? "tune" : "beat");
  };

  const put = (row: number, step: number, on: boolean) => {
    const state = stateRef.current;
    if (isOn(state.song, GRID_ROWS[row], step) === on) return;
    // Still busy here: do not turn the tab under the next tap.
    if (turnRef.current !== null) turnRef.current = clockRef.current + TURN_S;
    Object.assign(fxRef.current, { cell: row * STEPS + step, cellAt: clockRef.current });
    townAudio.playNotes(on ? cellNotes(GRID_ROWS[row], state.beat) : SFX.off);
    commit(putCell(state, row, step, on));
  };

  const start = (row: number, step: number) => {
    fxRef.current.keys = false;
    fingerRef.current = true;
    paintRef.current = !isOn(stateRef.current.song, GRID_ROWS[row], step);
    put(row, step, paintRef.current);
  };

  const { asked } = view;
  const least = useMemo(() => leastEdits(view.from, view.wishes), [view.from, view.wishes]);
  const guest = GUESTS[asked];
  const up = dancers(view.song, view.wishes);
  const wish = wishOf(view.wishes, asked);
  const { have, need } = progressOf(view.song, view.wishes, asked);
  const cellOn = isOn(view.song, GRID_ROWS[view.row], view.step);
  const height = rowHeight(layout, tab);
  const words = note || (!townAudio.isEnabled() ? TEXT.silent : view.houses > 0 ? TEXT.again : TEXT.goal);

  const spots: Hotspot[] = [
    ...GUESTS.map((id, i) => ({
      id,
      label: up[i] ? TEXT.guestUp(BAND_GUESTS[id]) : TEXT.guest(BAND_GUESTS[id], BAND_WISHES[wishOf(view.wishes, i).id]),
      pressed: asked === i,
      ...guestSpot(layout, i),
      onPress: () => {
        commit(askGuest(stateRef.current, i));
        turnRef.current = clockRef.current;
        if (up[i]) setNote("");
      },
    })),
    ...rows.flatMap((row, i) =>
      Array.from({ length: STEPS }, (_, step) => ({
        id: `${GRID_ROWS[row]}-${step + 1}`,
        label: TEXT.cell(rowName(GRID_ROWS[row]), step + 1),
        pressed: isOn(view.song, GRID_ROWS[row], step),
        tab: false,
        x: layout.grid.x + step * layout.cellW,
        y: layout.grid.y + i * height,
        w: layout.cellW,
        h: height,
        min: LOW_CELL,
        onPress: () => start(row, step),
        onDrag: (at: { x: number; y: number }) => {
          const cell = cellAt(layout, tab, at);
          // A slide stays in the instrument it began in; the melody may climb.
          if (cell && (typeof GRID_ROWS[row] === "number" ? typeof GRID_ROWS[cell.row] === "number" : cell.row === row)) {
            put(cell.row, cell.step, paintRef.current);
          }
        },
        onDrop: () => {
          fingerRef.current = false;
        },
      })),
    ),
  ];

  // Space puts the note Jai points at; the arrows are for the player's own turn.
  const taught = guide.view && !guide.view.next && guide.target !== "main" && guide.target && "row" in guide.target ? guide.target : null;
  const taughtRow = taught ? GRID_ROWS.indexOf(taught.row) : -1;
  // In a whole row, its first empty cell.
  const taughtAt = taught ? (taught.step ?? Array.from({ length: STEPS }, (_, i) => i).findIndex((i) => !isOn(view.song, taught.row, i))) : -1;
  const taughtRowOnly = taught !== null && taught.step === undefined;
  useEffect(() => {
    if (taughtRow < 0 || taughtAt < 0) return;
    // With a whole row to choose from, show which cell the button would fill.
    if (taughtRowOnly) fxRef.current.keys = true;
    commit({ ...stateRef.current, row: taughtRow, step: taughtAt });
  }, [taughtRow, taughtAt, taughtRowOnly, commit, stateRef]);

  const [theme, saveTheme] = useTownTheme();
  /** The town plays this very song now. */
  const inTown = theme?.on === true && sameSong(theme, view.song, view.tempo);
  const backToOld = () => {
    if (theme) saveTheme({ ...theme, on: false });
    setNote(TEXT.oldThemeDone);
  };
  const themeButton = {
    id: "theme",
    label: inTown ? TEXT.oldTheme : layout.cellW < CELL ? TEXT.toTownShort : TEXT.toTown,
    disabled: !hasSound(view.song),
    onPress: () => {
      if (inTown) return backToOld();
      saveTheme({ song: stateRef.current.song, tempo: stateRef.current.tempo, on: true });
      setNote(TEXT.toTownDone);
    },
  };
  /** Jai's guided first song from the start, for whoever asks. */
  const teach = () => {
    fxRef.current = newBandFx();
    setNote("");
    setEarned(false);
    setTab("beat");
    commit(newBand());
    guide.replay(stateRef.current);
  };
  const teachButton = { id: "teach", label: SHELL_TEXT.replayGuide, onPress: teach };
  const togglePlay = () => commit({ ...stateRef.current, playing: !stateRef.current.playing });

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={TEXT.dancing(up.filter(Boolean).length, GUESTS.length)}
      step={view.full ? "full" : "play"}
      stage={layout}
      stageLabel={TEXT.stage}
      timed={view.playing}
      isResult={() => stateRef.current.full}
      draw={(ctx, clock, reduced) =>
        drawBand(ctx, layout, stateRef.current, tab, fxRef.current, { art, night, winter: season === "winter" }, clock, reduced)
      }
      tick={(dt, clock) => {
        clockRef.current = clock;
        commit(tick(stateRef.current, dt, playAhead));
        if (turnRef.current !== null && !fingerRef.current && clock >= turnRef.current) {
          turnRef.current = null;
          turnTo(stateRef.current);
        }
      }}
      main={{
        label: view.full ? TEXT.encore : cellOn ? TEXT.take : TEXT.put,
        onPress: () => {
          const state = stateRef.current;
          if (state.full) {
            setNote("");
            setEarned(false);
            commit(encore(state, rand));
            turnRef.current = clockRef.current;
          } else {
            put(state.row, state.step, !isOn(state.song, GRID_ROWS[state.row], state.step));
          }
        },
      }}
      aux={[
        { id: "play", label: view.playing ? TEXT.stop : TEXT.play, onPress: togglePlay },
        { id: "tempo", label: TEXT.tempo[view.tempo], onPress: () => commit({ ...stateRef.current, tempo: (stateRef.current.tempo + 1) % TEMPOS.length }) },
        ...(view.full
          ? // The song is done: what to do with it, in place of throwing it away.
            [themeButton]
          : [
              { id: "dice", label: TEXT.dice, onPress: () => commit(setSong(stateRef.current, randomSong(rand, stateRef.current.wishes))) },
              // Nothing to clear yet: the place is Jai's.
              view.song === FIRST_SONG ? teachButton : { id: "clear", label: TEXT.clear, onPress: () => commit(setSong(stateRef.current, EMPTY)) },
            ]),
      ]}
      onDir={(dir) => {
        const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
        fxRef.current.keys = true;
        const state = stateRef.current;
        // On two tabs the arrows walk from one into the other.
        const next = moveCell(state, dx, dy, GRID_ROWS.map((_, i) => i));
        if (layout.tabs) setTab(typeof GRID_ROWS[next.row] === "number" ? "tune" : "beat");
        commit(next);
      }}
      hotspots={spots}
      guide={guide.view?.step === "loop" && !townAudio.isEnabled() ? { ...guide.view, say: BAND_GUIDE.loopSilent } : guide.view}
      onClose={onClose}
    >
      <div className={guide.view ? `${styles.band} ${styles.guided}` : layout.list ? `${styles.band} ${styles.tall}` : styles.band}>
        {layout.tabs && (
          <div className={styles.tabs}>
            {(["tune", "beat"] as const).map((id) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {id === "tune" ? TEXT.tabTune : TEXT.tabBeat}
              </button>
            ))}
          </div>
        )}
        <div aria-live="polite">
          {guide.view ? null : view.full ? (
            <>
              <p className={styles.full}>{TEXT.full(view.houses)}</p>
              {(layout.list || !note) && <p className={styles.line}>{TEXT.edits(view.edits, least)}</p>}
              {view.houses > 1 && (
                <p className={styles.line}>
                  {newBest && <strong className={styles.stamp}>{TEXT.newBest} </strong>}
                  {SHELL_TEXT.best} {TEXT.best(best ?? view.edits - least)}
                </p>
              )}
              {(layout.list || view.houses === 1 || note) && (
                <p className={styles.line}>
                  {note ? <strong className={styles.stamp}>{note}</strong> : earned ? <strong className={styles.stamp}>{meta.stampEarned}</strong> : TEXT.guests[(view.houses - 1) % TEXT.guests.length]}
                </p>
              )}
            </>
          ) : layout.list ? (
            <>
              <ul className={styles.list}>
                {GUESTS.map((id, i) => (
                  <li key={id} className={asked === i && !up[i] ? styles.asked : undefined}>
                    <span aria-hidden="true">{up[i] ? "✓" : "○"}</span> <strong>{BAND_GUESTS[id]}</strong>{" "}
                    {BAND_WISHES[wishOf(view.wishes, i).id]}
                  </li>
                ))}
              </ul>
              <p className={styles.line}>{words}</p>
            </>
          ) : (
            <>
              <p className={styles.wish}>
                <strong>{up[asked] ? TEXT.guestUp(BAND_GUESTS[guest]) : TEXT.wants(BAND_GUESTS[guest])}</strong>{" "}
                {!up[asked] && `${BAND_WISHES[wish.id]} (${have}/${need})`}
              </p>
              {theme?.on && view.song === FIRST_SONG ? (
                <button type="button" className={styles.theme} onClick={backToOld}>
                  {TEXT.themeOn}
                </button>
              ) : (
                <p className={styles.line}>{words}</p>
              )}
            </>
          )}
        </div>
      </div>
    </GameShell>
  );
}

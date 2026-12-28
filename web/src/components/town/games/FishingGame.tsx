"use client";

/**
 * The lantern festival fishing mini-game window
 * (docs/FESTIVAL_FISHING_DESIGN.md section 6).
 * Rules: town/games/fishing/logic.ts; picture: renderer.ts.
 */
import { useRef, useState, type ReactNode } from "react";
import { KeepWords } from "@/components/KeepWords";
import { FISHING_BUTTONS, FISHING_LOST, FISHING_TENSION, FISHING_TEXT } from "@/data/games/fishing";
import { SHELL_TEXT } from "@/data/games/shell";
import type { Catch, FishBook, FishTrip } from "@/town/games/fishing/fish";
import { isNewKind } from "@/town/games/fishing/fish";
import { BUCKET_MAX, type FishKeep, type KeptFish } from "@/town/games/fishing/keep";
import { LESSON } from "@/town/games/fishing/lesson";
import {
  CAST_SECONDS,
  REVEAL_SECONDS,
  cancel,
  isNibbling,
  isRedTension,
  isRevealed,
  newFishing,
  press,
  release,
  step,
  tensionBand,
  type FishingState,
} from "@/town/games/fishing/logic";
import { RANGES, drawFishing, pickRect, type FishingPick } from "@/town/games/fishing/renderer";
import { SFX } from "@/town/games/fishing/sfx";
import { FISH_BOOK_TEXT, FISH_MOVES, FISH_NAMES, FISHING_UI, TIER_NAMES, starsText } from "@/town/games/fishing/text";
import { createLayer } from "@/town/games/layer";
import type { GameAux } from "@/town/games/shell";
import { FISH_NEEDED } from "@/town/lanternQuest";
import type { TownArt } from "@/town/townArt";
import type { Dir } from "@/town/townLogic";
import { townAudio } from "@/town/townSound";
import GameShell, { type Hotspot } from "./GameShell";
import { onceFor } from "./onceFor";
import { useGameState } from "./useGameState";
import { useGuide } from "./useGuide";
import { useRoomyStage } from "./useRoomyStage";
import styles from "./FishingGame.module.css";

const META = { id: "fishing", title: FISHING_UI.title } as const;

const OPENING_IDS = LESSON.map((s) => s.id);

const hasFinishedGuide = (taught: readonly string[]) => OPENING_IDS.every((id) => taught.includes(id));

const nextShadow = (rand: () => number) => 0.2 + 0.6 * rand();

const domKey = (s: FishingState) =>
  [
    s.phase,
    s.loss ?? "",
    s.fish ? `${s.fish.id}:${s.fish.cm}` : "",
    tensionBand(s.tension),
    s.move,
    isRevealed(s) ? 1 : 0,
    s.holding ? 1 : 0,
    s.mustRelease ? 1 : 0,
    s.slow ? 1 : 0,
    s.guided ? 1 : 0,
  ].join("|");

function playSounds(before: FishingState, after: FishingState) {
  if (after.phase !== before.phase) {
    if (after.phase === "float") townAudio.playNotes(SFX.cast);
    else if (after.phase === "bite") townAudio.playNotes(SFX.bite);
    else if (after.phase === "reel") townAudio.playNotes(SFX.splash);
    else if (after.phase === "caught") {
      townAudio.playNotes(after.fish && after.fish.tier >= 3 ? SFX.rise : SFX.caught);
    } else if (after.phase === "lost") townAudio.playNotes(SFX.lost);
    return;
  }
  if (after.phase === "float") {
    if (before.t < CAST_SECONDS && after.t >= CAST_SECONDS) townAudio.playNotes(SFX.plop);
    if (!isNibbling(before) && isNibbling(after)) townAudio.playNotes(SFX.nibble);
  }
  if (after.phase === "reel") {
    if (!isRedTension(before.tension) && isRedTension(after.tension)) {
      townAudio.playNotes(SFX.red);
    }
    if (after.move !== before.move) {
      if (after.move === "dive") townAudio.playNotes(SFX.dive);
      else if (after.move === "leap") townAudio.playNotes(SFX.leap);
    }
  }
  if (after.phase === "caught" && !isRevealed(before) && isRevealed(after) && after.fish && after.fish.tier >= 3) {
    townAudio.playNotes(SFX.rare);
  }
}

function movePickCursor(cursor: number, dir: Dir): number {
  if (cursor < 0) return 0;
  const col = cursor % 2;
  if (dir === "left") return col === 0 ? cursor + 1 : cursor - 1;
  if (dir === "right") return col === 1 ? cursor - 1 : cursor + 1;
  if (dir === "up") return cursor >= 2 ? cursor - 2 : cursor + 4;
  return cursor <= 3 ? cursor + 2 : cursor - 4;
}

export interface FishingGameProps {
  art: TownArt;
  heroIndex: number;
  portrait: ReactNode;
  trip: FishTrip;
  /** Active quest progress `{ n }`, or null outside Uncle Bueng's quest. */
  quest: { n: number } | null;
  book: FishBook;
  keep: FishKeep;
  rand: () => number;
  slow: boolean;
  onSlow: (slow: boolean) => void;
  taught: readonly string[];
  onTaught: (steps: readonly string[]) => void;
  /** Saves the caught fish to the book and increments the quest counter once. Returns the new book. */
  onLand: (caught: Catch) => FishBook;
  /** Keeps the caught fish in the bucket, optionally replacing `releaseIndex`. */
  onKeep: (fish: KeptFish, releaseIndex?: number) => void;
  onBook?: () => void;
  onClose: () => void;
}

export default function FishingGame(props: FishingGameProps) {
  const { art, heroIndex, portrait, trip, quest, book, keep, rand, slow, onSlow, taught, onTaught, onLand, onBook, onClose } = props;
  const [layer] = useState(createLayer);
  const [catchNote, setCatchNote] = useState<{ isNew: boolean; isBig: boolean }>({ isNew: false, isBig: false });
  const [pickCursor, setPickCursor] = useState<number | null>(null);
  const fxRef = useRef({ now: 0, phaseAt: 0 });
  const reducedRef = useRef(false);
  const bookRef = useRef(book);
  bookRef.current = book;
  const latestKeepRef = useRef(keep);
  latestKeepRef.current = keep;

  const { view, stateRef, commit } = useGameState<FishingState>(
    () =>
      onceFor(rand, () =>
        newFishing(book, trip, {
          slow,
          guided: !hasFinishedGuide(taught),
          shadow: nextShadow(rand),
        }),
      ),
    domKey,
    (before, after) => {
      playSounds(before, after);
      if (after.phase !== before.phase) {
        fxRef.current.phaseAt = fxRef.current.now;
      }
      if (after.phase === "caught" && before.phase !== "caught" && after.fish) {
        const beforeBook = before.book;
        const isNew = isNewKind(beforeBook, after.fish.id);
        const prevBest = beforeBook.best[after.fish.id];
        const isBig = !isNew && prevBest !== undefined && after.fish.cm > prevBest;
        setCatchNote({ isNew, isBig });
        const nextBook = onLand(after.fish);
        bookRef.current = nextBook;
        stateRef.current = { ...after, book: nextBook };
        guide.check(stateRef.current);
        return;
      }
      guide.check(after);
    },
  );

  const { stage, anchor } = useRoomyStage(RANGES);
  const guide = useGuide(
    { taught, onTaught, portrait },
    LESSON,
    view,
    () => ({ x: 0, y: 0, w: stage.w, h: stage.h, plain: true }),
  );

  const picking: FishingPick | null =
    pickCursor !== null && view.phase === "caught" && view.fish
      ? {
          bucket: keep.bucket,
          fresh: { id: view.fish.id, cm: view.fish.cm },
          cursor: pickCursor,
        }
      : null;

  const draw = (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) => {
    reducedRef.current = reduced;
    const night = trip.time === "night" || trip.time === "evening";
    drawFishing(
      ctx,
      {
        state: stateRef.current,
        stage,
        art,
        heroIndex,
        season: trip.season,
        night,
        fx: fxRef.current,
        layer,
        picking,
      },
      clock,
      reduced,
    );
  };

  // Guided only while the lesson is unfinished: once learned or skipped, later casts are real ones.
  const startFreshCast = (guidedNow = !hasFinishedGuide(guide.seen)) => {
    setPickCursor(null);
    const next = newFishing(bookRef.current, trip, {
      slow: stateRef.current.slow,
      guided: guidedNow,
      shadow: nextShadow(rand),
    });
    commit(next);
    if (guidedNow) guide.replay(next);
  };

  const handleRelease = () => {
    townAudio.playNotes(SFX.release);
    startFreshCast();
  };

  const handleKeep = () => {
    const fish = stateRef.current.fish;
    if (!fish) return;
    const kept: KeptFish = { id: fish.id, cm: fish.cm };
    if (latestKeepRef.current.bucket.length >= BUCKET_MAX) {
      setPickCursor(-1);
      return;
    }
    townAudio.playNotes(SFX.keep);
    props.onKeep(kept);
    startFreshCast();
  };

  const handleConfirmPick = () => {
    const fish = stateRef.current.fish;
    if (!fish || pickCursor === null || pickCursor < 0) return;
    const kept: KeptFish = { id: fish.id, cm: fish.cm };
    if (pickCursor === BUCKET_MAX) {
      townAudio.playNotes(SFX.release);
    } else {
      townAudio.playNotes(SFX.keep);
      props.onKeep(kept, pickCursor);
    }
    startFreshCast();
  };

  const slowButton: GameAux = {
    id: "slow",
    label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff,
    pressed: view.slow,
    onPress: () => {
      const next = !stateRef.current.slow;
      commit({ ...stateRef.current, slow: next });
      onSlow(next);
    },
  };

  const teachButton: GameAux = {
    id: "teach",
    label: SHELL_TEXT.replayGuide,
    onPress: () => startFreshCast(true),
  };

  const { phase } = view;
  const mainNow = () => {
    if (picking !== null) {
      return {
        label: FISHING_UI.releaseThis,
        disabled: picking.cursor < 0,
        onPress: handleConfirmPick,
      };
    }
    if (phase === "aim") {
      return {
        label: FISHING_BUTTONS.cast,
        onPress: () => commit(press(stateRef.current, rand)),
      };
    }
    if (phase === "float" || phase === "bite") {
      return {
        label: FISHING_BUTTONS.hook,
        onPress: () => commit(press(stateRef.current, rand)),
      };
    }
    if (phase === "reel") {
      return {
        label: FISHING_BUTTONS.reel,
        holding: view.holding,
        onPress: () => commit(press(stateRef.current, rand)),
        onRelease: () => commit(release(stateRef.current)),
        onCancel: () => commit(cancel(stateRef.current)),
      };
    }
    if (phase === "caught") {
      return {
        label: FISHING_BUTTONS.keep,
        disabled: !isRevealed(view),
        onPress: handleKeep,
      };
    }
    return {
      label: FISHING_UI.retry,
      onPress: () => startFreshCast(),
    };
  };

  const auxNow = (): readonly GameAux[] => {
    if (picking !== null) return [];
    if (phase === "aim") {
      return onBook ? [slowButton, teachButton, { id: "book", label: FISH_BOOK_TEXT.button, onPress: onBook }] : [slowButton, teachButton];
    }
    if (phase === "caught") {
      return isRevealed(view) ? [{ id: "release", label: FISHING_BUTTONS.release, onPress: handleRelease }] : [];
    }
    if (phase === "lost") return [teachButton];
    return [];
  };

  const hotspots: Hotspot[] = [];
  if (picking !== null) {
    for (let i = 0; i < 6; i += 1) {
      const fish = i === 5 ? picking.fresh : picking.bucket[i];
      if (!fish) continue;
      const name = FISH_NAMES[fish.id];
      hotspots.push({
        id: `pick-${i}`,
        ...pickRect(stage, i),
        label: `${name} ${FISHING_UI.length(fish.cm)}`,
        caption: name,
        pressed: picking.cursor === i,
        tab: true,
        onPress: () => setPickCursor(i),
      });
    }
  }

  const band = tensionBand(view.tension);
  const chip = quest !== null ? FISHING_UI.questChip(quest.n) : FISHING_UI.bookChip(Object.keys(book.best).length);
  const questDone = quest !== null && quest.n >= FISH_NEEDED;
  const pickedFish =
    picking !== null && picking.cursor >= 0
      ? picking.cursor === 5
        ? picking.fresh
        : picking.bucket[picking.cursor] ?? null
      : null;

  return (
    <GameShell
      meta={META}
      stamped={false}
      chip={chip}
      step={picking !== null ? "pick" : phase === "lost" ? `lost-${view.loss ?? "unknown"}` : phase}
      stage={stage}
      stageLabel={FISHING_UI.stageLabel}
      timed={phase === "float" || phase === "bite" || phase === "reel"}
      isResult={() => stateRef.current.phase === "lost" || isRevealed(stateRef.current)}
      draw={draw}
      tick={(dt, clock) => {
        fxRef.current.now = clock;
        if (picking !== null) return;
        const cur = stateRef.current;
        if (cur.phase === "caught" && cur.fish && reducedRef.current) {
          commit(step(cur, REVEAL_SECONDS[cur.fish.tier]));
          return;
        }
        commit(step(cur, dt));
      }}
      hotspots={hotspots}
      main={mainNow()}
      aux={auxNow()}
      guide={
        guide.view && {
          ...guide.view,
          onSkip: () => {
            guide.view?.onSkip();
            if (stateRef.current.phase === "aim") {
              commit({ ...stateRef.current, guided: false });
            }
          },
        }
      }
      onDir={
        picking !== null
          ? (dir) => {
              setPickCursor((cur) => movePickCursor(cur ?? -1, dir));
            }
          : undefined
      }
      onClose={onClose}
    >
      <span ref={anchor} className={styles.steady} hidden />
      {phase === "aim" && !guide.view && (
        <>
          <p className={styles.prompt}>
            <KeepWords text={FISHING_TEXT.aim} />
          </p>
          {questDone && <p className={styles.questNote}>{FISHING_UI.questReady}</p>}
        </>
      )}
      {(phase === "float" || phase === "bite") && !guide.view && (
        <p className={styles.prompt}>
          <KeepWords text={FISHING_TEXT.float} />
        </p>
      )}
      {phase === "reel" && (
        <>
          {!guide.view && (
            <p className={styles.prompt}>
              <KeepWords text={FISHING_TEXT.reel} />
            </p>
          )}
          <div className={styles.reelRow}>
            <div className={`${styles.tensionWord} ${styles[band]}`} aria-live="polite">
              {FISHING_TENSION[band]}
            </div>
            <span className={styles.moveWord} aria-hidden="true">
              {FISH_MOVES[view.move]}
            </span>
          </div>
        </>
      )}
      {phase === "caught" && view.fish && picking === null && !isRevealed(view) && (
        <div className={styles.revealWait} aria-hidden="true" />
      )}
      {phase === "caught" && view.fish && picking === null && isRevealed(view) && (
        <div aria-live="polite">
          <p className={styles.catchHead}>{FISH_NAMES[view.fish.id]}</p>
          <div className={styles.catchMeta}>
            <span className={styles.stars} aria-hidden="true">
              {starsText(view.fish.tier)}
            </span>
            <span>{TIER_NAMES[view.fish.tier]}</span>
            <span>{FISHING_UI.length(view.fish.cm)}</span>
          </div>
          {(catchNote.isNew || catchNote.isBig) && (
            <div className={styles.badges}>
              {catchNote.isNew && <span className={styles.badge}>{FISHING_UI.newKind}</span>}
              {catchNote.isBig && <span className={styles.badge}>{FISHING_UI.biggest}</span>}
            </div>
          )}
          <p className={styles.prompt}>
            <KeepWords text={FISHING_TEXT.caught} />
          </p>
          {questDone && <p className={styles.questNote}>{FISHING_UI.questReady}</p>}
        </div>
      )}
      {picking !== null && (
        <div aria-live="polite">
          <p className={styles.prompt}>
            <KeepWords text={FISHING_UI.bucketFull} />
          </p>
          {pickedFish && (
            <p className={styles.pickDetail}>
              {FISH_NAMES[pickedFish.id]} · {FISHING_UI.length(pickedFish.cm)}
            </p>
          )}
        </div>
      )}
      {phase === "lost" && view.loss && (
        <p className={styles.lostLine} aria-live="polite">
          <KeepWords text={FISHING_LOST[view.loss]} />
        </p>
      )}
    </GameShell>
  );
}

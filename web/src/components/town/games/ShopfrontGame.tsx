"use client";

/**
 * The shop's mini-game: hang a sign, a picture and a button on a shopfront,
 * open, and keep them true while people walk by. Rules:
 * town/games/shopfront/logic.ts; picture: renderer.ts; Jai's lesson: lesson.ts.
 */
import { useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult, type Hotspot } from "./GameShell";
import { onceFor } from "./onceFor";
import { useGameState } from "./useGameState";
import { useGuide } from "./useGuide";
import { useRoomyStage } from "./useRoomyStage";
import { SHELL_TEXT } from "@/data/games/shell";
import { CARD_NAMES, CLIENT_TEXT, SHOPFRONT_TEXT as TEXT, wrongText } from "@/data/games/shopfront";
import { createLayer } from "@/town/games/layer";
import { PARTS } from "@/town/games/shopfront/clients";
import { LESSON } from "@/town/games/shopfront/lesson";
import {
  cardsOut,
  choosePart,
  clientOf,
  crowdSize,
  goOn,
  hang,
  hangCursor,
  isDressed,
  isStale,
  need,
  newGame,
  nextToSee,
  open,
  patienceOf,
  rightCard,
  spawned,
  startsAgain,
  step,
  tick,
  worstPart,
  type ShopState,
} from "@/town/games/shopfront/logic";
import { RANGES, drawShopfront, layoutOf, newFx, targetRect } from "@/town/games/shopfront/renderer";
import { SFX, bell } from "@/town/games/shopfront/sfx";
import { townAudio } from "@/town/townSound";
import styles from "./ShopfrontGame.module.css";

const waitLeft = (s: ShopState) => {
  const patience = patienceOf(s.day, spawned(s) === 1);
  return s.phase === "dress" && Number.isFinite(patience) ? Math.ceil(patience - s.waited) : null;
};

/** Everything of the state that shows in the DOM or that the lesson reads. */
const domKey = (s: ShopState) =>
  [
    s.phase, s.day, s.shop, s.client, s.part, s.cursor, s.up.sign, s.up.pic, s.up.btn, s.now, s.cameIn, s.lastMiss?.id, s.saves, s.streak, waitLeft(s),
    s.changes, spawned(s), s.verdict, s.slow, s.walkers.filter((w) => w.fate !== "gone").map((w) => `${w.fate}${w.leg}${Math.round(w.x / 6)}`).join("/"),
  ].join();

function playSounds(before: ShopState, after: ShopState) {
  if (after.up !== before.up && PARTS.some((p) => after.up[p] && after.up[p] !== before.up[p])) townAudio.playNotes(SFX.hang);
  else if (after.part !== before.part && after.up.sign) townAudio.playNotes(SFX.part);
  if (before.phase === "dress" && after.phase === "open") townAudio.playNotes(SFX.open);
  if (after.phase === "open" && before.phase === "open") {
    if (after.up.sign === null && before.up.sign !== null) townAudio.playNotes(SFX.wind);
    else if (after.now !== before.now) townAudio.playNotes(SFX.news);
    if (after.saves > before.saves) townAudio.playNotes(SFX.save);
    else if (after.walkers.some((w, i) => before.walkers[i] && w.leg > before.walkers[i].leg)) townAudio.playNotes(SFX.yes);
  }
  if (after.cameIn > before.cameIn) townAudio.playNotes(bell(after.streak));
  if (after.lastMiss && after.lastMiss !== before.lastMiss) townAudio.playNotes(SFX.no);
  if (after.phase !== before.phase) {
    if (after.phase === "cheer") townAudio.playNotes(SFX.cheer);
    if (after.phase === "quiet") townAudio.playNotes(SFX.quiet);
  }
}

export default function ShopfrontGame(props: GameProps) {
  const { meta, stamped, best, rand, slow, onSlow, onStamp, onBest, onClose, portrait, art } = props;
  const { stage, anchor } = useRoomyStage(RANGES);
  const layout = layoutOf(stage);
  const [street] = useState(createLayer);
  /** The best score this run has to beat. */
  const [toBeat, setToBeat] = useState(best);
  const [stampIsNew, setStampIsNew] = useState(false);
  const fxRef = useRef(newFx());
  /** The one line under the picture: the last thing somebody said, or what went well. */
  const [said, setSaid] = useState<{ text: string; good: boolean } | null>(null);
  /** The shopkeeper's last news; it stays, since it is what holds now. */
  const [news, setNews] = useState<string | null>(null);

  const { view, stateRef, commit } = useGameState<ShopState>(
    () => onceFor(rand, () => newGame(rand, slow)),
    domKey,
    (before, after) => {
      playSounds(before, after);
      const fx = fxRef.current;
      if (after.phase !== before.phase) fx.phaseAt = fx.now;
      for (const part of PARTS) if (after.up[part] && after.up[part] !== before.up[part]) fx.hangAt[part] = fx.now;
      // The cross belongs to the card that is gone.
      for (const part of PARTS) if (after.changes > before.changes && after.up[part] !== before.up[part]) fx.refuseAt[part] = -9;
      if (after.cameIn > before.cameIn) {
        fx.doorAt = fx.now;
        setSaid({ text: after.streak >= 3 ? TEXT.row : TEXT.welcome, good: true });
      }
      after.walkers.forEach((w, i) => {
        const old = before.walkers[i];
        if (after.shop === before.shop && after.day === before.day && old && w.leg > old.leg && old.leg < 3 && after.up[PARTS[old.leg]] === rightCard(after, w, PARTS[old.leg])) fx.likeAt[PARTS[old.leg]] = fx.now;
      });
      // A card changed: what was said about the old one is over.
      if (after.changes > before.changes) setSaid(null);
      if (before.up.sign === null && after.up.sign !== null && after.phase === "open") setNews(CLIENT_TEXT[after.client].news && Number.isFinite(after.changedTruthAt) ? CLIENT_TEXT[after.client].news![after.now] : null);
      if (after.saves > before.saves) setSaid({ text: TEXT.save, good: true });
      if (after.lastMiss && after.lastMiss !== before.lastMiss) {
        const { part, card, want } = after.lastMiss;
        if (part !== "closed") fx.refuseAt[part] = fx.now;
        setSaid({ text: `“${wrongText(after.client, part, card, want)}”`, good: false });
      }
      if (after.phase === "open" && before.phase === "open") {
        const shout = after.up.sign === null && before.up.sign !== null ? TEXT.wind : after.now !== before.now ? CLIENT_TEXT[after.client].news?.[after.now] : undefined;
        if (shout) {
          if (shout === TEXT.wind) fx.windAt = fx.now;
          fx.newsAt = fx.now;
          setNews(shout);
        }
      }
      if (after.phase !== before.phase || after.shop !== before.shop || after.day !== before.day) {
        setNews(null);
        if (after.phase === "dress" || after.phase === "open") setSaid(null);
      }
      if (before.phase !== "result" && after.phase === "result") {
        setStampIsNew(!stamped && after.verdict === "day");
        if (after.verdict === "day") onStamp();
        onBest(after.total);
      }
      guide.check(after);
    },
  );
  const guide = useGuide(props, LESSON, view, (target) => targetRect(layout, view, target));

  const { phase, part } = view;
  const dressing = phase === "dress";
  const live = phase === "open";
  const client = CLIENT_TEXT[view.client];

  const onTick = (dt: number, clock: number) => {
    fxRef.current.now = clock;
    commit(tick(stateRef.current, dt));
  };

  const move = () => {
    const s = stateRef.current;
    if (s.phase === "result" && s.verdict === "over") setToBeat(best);
    commit(goOn(s, rand));
  };

  const hangPointed = () => commit(hangCursor(stateRef.current, guide.view?.holds()));
  const main = dressing || (live && view.cursor !== null)
    ? isDressed(view) && view.cursor === null
      ? { label: TEXT.mainOpen, onPress: () => commit(open(stateRef.current)) }
      : view.cursor !== null
        ? { label: TEXT.mainHang(CARD_NAMES[view.cards[part][view.cursor]]), onPress: hangPointed }
        : { label: TEXT.mainChoose[part], disabled: true, onPress: () => {} }
    : live
      ? { label: guide.view && guide.view.step !== "watch" ? TEXT.mainHeld : TEXT.mainLive, disabled: true, onPress: () => {} }
      : {
          label:
            phase === "cheer"
              ? view.shop + 1 < 3
                ? TEXT.nextShop
                : TEXT.endDay
              : phase === "quiet"
                ? startsAgain(view)
                  ? TEXT.redo
                  : TEXT.seeResult
                : view.verdict === "day"
                  ? TEXT.nextDay(view.day + 1)
                  : TEXT.again,
          onPress: move,
        };

  const toggleSlow = () => {
    const now = !stateRef.current.slow;
    commit({ ...stateRef.current, slow: now });
    onSlow(now);
  };
  const teach = () => {
    commit(newGame(rand, stateRef.current.slow));
    guide.replay(stateRef.current);
  };
  const slowButton = { id: "slow", label: view.slow ? TEXT.slowOn : TEXT.slowOff, pressed: view.slow, onPress: toggleSlow };

  const spots: Hotspot[] = [];
  if (phase !== "result" && phase !== "quiet") {
    for (const p of PARTS) {
      const card = view.up[p];
      spots.push({
        id: `part-${p}`,
        ...layout.parts[p],
        label: TEXT.partLabel(p, card && CARD_NAMES[card]),
        caption: card ? (p === "pic" ? undefined : CARD_NAMES[card]) : TEXT.partNames[p],
        captionLift: card && p === "btn" ? undefined : card ? 0.2 : 0.12,
        pressed: part === p,
        disabled: !cardsOut(view),
        onPress: () => commit(choosePart(stateRef.current, p)),
      });
    }
    if (cardsOut(view)) view.cards[part].forEach((card, i) => {
      spots.push({
        id: `card-${i}`,
        ...layout.card(i),
        label: TEXT.cardLabel(part, CARD_NAMES[card]),
        caption: CARD_NAMES[card],
        captionLift: 0.04,
        pressed: view.up[part] === card,
        onPress: () => commit(hang(stateRef.current, i, guide.view?.holds())),
      });
    });
  }

  const wait = waitLeft(view);
  const line = dressing
    ? isDressed(view)
      ? TEXT.ready
      : TEXT.choose[part]
    : live
      ? TEXT.count(view.cameIn, need(view), crowdSize(view) - view.walkers.filter((w) => w.fate !== "coming").length)
      : phase === "cheer"
        ? view.cameIn === crowdSize(view)
          ? TEXT.full(view.cameIn)
          : TEXT.enough(view.cameIn)
        : phase === "quiet"
          ? view.redo
            ? TEXT.redress
            : TEXT.quiet(view.cameIn, need(view))
          : "";
  const moving = clientOf(view).moving;
  // Said only when it is so: the next one in sight would mind.
  const stale = live && view.day < 3 && cardsOut(view) && isStale(view, moving) && (nextToSee(view, moving)?.x ?? 0) > -90;
  const staleText = { want: TEXT.staleWant, hands: TEXT.staleHands, sky: TEXT.stale(moving), news: TEXT.stale(moving) }[clientOf(view).kind];
  const under =
    dressing && wait !== null ? TEXT.waiting(wait) : said && !said.good ? said.text : stale ? staleText : said ? said.text : live ? (cardsOut(view) ? TEXT.live : TEXT.watch) : "";
  const newBest = phase === "result" && (toBeat === null || view.total > toBeat);

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={`${TEXT.day} ${view.day} · ${TEXT.shop} ${view.shop + 1}/3`}
      step={phase === "result" ? `result-${view.verdict}` : dressing ? `dress-${part}` : phase}
      stage={stage}
      stageLabel={TEXT.stageLabel}
      timed={live || (dressing && wait !== null)}
      isResult={() => ["cheer", "quiet", "result"].includes(stateRef.current.phase)}
      draw={(ctx, clock, reduced) =>
        drawShopfront(ctx, { state: stateRef.current, layout, art, fx: fxRef.current, street, guided: guide.view !== null }, clock, reduced)
      }
      tick={onTick}
      guide={guide.view}
      hotspots={spots}
      main={main}
      aux={
        dressing || live
          ? [slowButton]
          : phase === "result"
            ? [
                { id: "back", label: TEXT.back, onPress: onClose },
                { id: "teach", label: SHELL_TEXT.replayGuide, onPress: teach },
              ]
            : []
      }
      onDir={(dir) => commit(step(stateRef.current, dir))}
      onClose={onClose}
    >
      <span ref={anchor} hidden />
      {phase !== "result" && (
        <>
          <div className={news ? `${styles.speech} ${styles.news}` : styles.speech} aria-live="polite">
            <strong>{phase === "quiet" ? TEXT.jai : client.name}</strong>
            <p>
              {phase === "quiet"
                ? { ...TEXT.hint, ...(view.redo && TEXT.redoHint) }[worstPart(view)]
                : phase === "cheer"
                  ? TEXT.thanks
                  : news
                  ? news
                  : client.ask.map(([text, about], i) => (about && dressing && about === part && !isDressed(view) ? <mark key={i}>{text}</mark> : <span key={i}>{text}</span>))}
            </p>
          </div>
          {!guide.view && (
            <>
              <p className={styles.line} aria-live="polite">
                {line}
              </p>
              <p className={styles.said} aria-live="polite">
                {under}
              </p>
            </>
          )}
          {guide.view && live && said && !said.good && <p className={styles.said}>{said.text}</p>}
        </>
      )}
      <div aria-live="polite">
        {phase === "result" && (
          <GameResult
            title={view.verdict === "day" ? TEXT.dayTitle : TEXT.overTitle}
            lines={[
              { id: "total", ok: true, text: TEXT.total(view.total) },
              { id: "best", ok: newBest, text: newBest ? TEXT.newBest : view.total === toBeat ? `${SHELL_TEXT.best} ${toBeat}` : TEXT.toBest((toBeat ?? 0) - view.total) },
            ]}
            portrait={portrait}
            earned={stampIsNew ? meta.stampEarned : undefined}
          >
            {view.verdict === "over" ? (
              <p>{TEXT.hint[worstPart(view)]}</p>
            ) : (
              <>
                <p>{view.day === 1 ? TEXT.jaiWin : TEXT.tomorrow[Math.min(view.day, TEXT.tomorrow.length + 1) - 2]}</p>
              </>
            )}
          </GameResult>
        )}
      </div>
    </GameShell>
  );
}


"use client";

/**
 * The library's mini-game: a food shop's orders by hand, then with a system.
 * Rules: town/games/orders/logic.ts; picture: renderer.ts.
 */
import { useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult, type Hotspot, type Point } from "./GameShell";
import { onceFor } from "./onceFor";
import { useGuide } from "./useGuide";
import { useGameState } from "./useGameState";
import { useRoomyStage } from "./useRoomyStage";
import { KeepWords } from "@/components/KeepWords";
import { CAPTIONS, DISH_NAMES, JAI, ORDERS_TEXT as TEXT, ORDER_STEPS } from "@/data/games/orders";
import { SHELL_TEXT } from "@/data/games/shell";
import { createLayer } from "@/town/games/layer";
import { LESSON, taughtOrders } from "@/town/games/orders/lesson";
import {
  LEVER_COMES,
  askHint,
  goOn,
  moveCursor,
  newGame,
  perMinute,
  press,
  pressCursor,
  skipGuide,
  stepShown,
  switchOn,
  tick,
  totalOf,
  waits,
  wrongItems,
  type OrdersState,
  type Place,
} from "@/town/games/orders/logic";
import { RANGES, customerRect, drawOrders, kitchenRect, layoutOf, leverRect, pairRect, targetRect, wholePlace, type OrdersFx } from "@/town/games/orders/renderer";
import { SFX, streakNote, systemBell } from "@/town/games/orders/sfx";
import { townAudio } from "@/town/townSound";
import shell from "./GameShell.module.css";
import styles from "./OrdersGame.module.css";

/** A line that has just become true stays readable this long. */
const NOTE_SECONDS = 3;

const served = (s: OrdersState) => (s.phase === "guide" || s.phase === "rush" || s.phase === "over" ? s.hand.served : totalOf(s));

const domKey = (s: OrdersState) =>
  [
    s.phase,
    s.day,
    s.queue,
    served(s),
    s.hearts,
    s.tally.gone,
    s.cursor.place,
    s.cursor.item,
    s.idle > 5,
    s.hint,
    s.waiting,
    s.at < NOTE_SECONDS,
    s.at < NOTE_SECONDS * 2,
    s.phase === "switch" && s.at > 0.5,
    s.phase === "over" && s.at >= LEVER_COMES,
    s.streak,
    s.verdict,
    ...s.places.map((p) => [p.step, p.want, p.slip, p.asks, p.fine, p.returned].join()),
  ].join("|");

function playSounds(before: OrdersState, after: OrdersState) {
  const more = (what: keyof OrdersState["tally"]) => after.tally[what] > before.tally[what];
  const byHand = before.phase === "guide" || before.phase === "rush";
  if (more("received")) townAudio.playNotes(SFX.receive);
  if (more("fixed")) townAudio.playNotes(after.streak > 0 ? streakNote(after.streak) : SFX.fix);
  if (more("fine")) townAudio.playNotes(SFX.fine);
  if (more("sent")) townAudio.playNotes(SFX.send);
  if (more("served")) townAudio.playNotes(byHand ? SFX.serve : systemBell(after.tally.served));
  if (more("back")) townAudio.playNotes(SFX.back);
  if (more("gone")) townAudio.playNotes(SFX.gone);
  if (more("asks")) townAudio.playNotes(SFX.ask);
  if (after.phase === before.phase) return;
  if (after.phase === "over") townAudio.playNotes(SFX.over);
  if (after.phase === "switch") townAudio.playNotes(SFX.lever);
  if (after.phase === "result") townAudio.playNotes(after.verdict === "win" ? SFX.win : SFX.lose);
}

/** The slip lies there to be looked at. */
const checks = (p: Place) => p.step === "check" || p.step === "back";

/** Jai's line now, outside the guided steps. */
function jaiSays(s: OrdersState): string {
  if (s.phase === "over") return JAI.over;
  if (s.phase === "switch") return JAI.switched;
  if (s.phase === "ask") return JAI.ask;
  if (s.phase === "flow") {
    if (s.at < NOTE_SECONDS) return s.day > 1 ? JAI.day(s.day) : JAI.coach;
    return s.streak >= 5 ? JAI.quick(s.streak) : JAI.flow;
  }
  if (s.phase === "rush") {
    if (s.waiting) return waits(s, 0) ? JAI.start : JAI.coming;
    if (s.places.some((p) => p.returned && checks(p))) return JAI.back;
    if (s.at < NOTE_SECONDS * 2) return JAI.rush;
    return s.tally.gone > 0 ? JAI.gone : s.queue > 4 ? JAI.rushMore : JAI.rush;
  }
  const { step } = s.places[1];
  return step === "ready" ? JAI.ready : step === "happy" || step === "empty" ? JAI.thanks : JAI.cooking;
}

export default function OrdersGame(props: GameProps) {
  const { meta, stamped, best, rand, slow, onSlow, taught, onStamp, onBest, onClose, portrait, art, heroIndex } = props;
  /** With a finger or mouse the picture is pressed; with keys a frame shows what the big button does. */
  const [byKeys, setByKeys] = useState(() => !window.matchMedia("(pointer: coarse)").matches);
  const [streetLayer] = useState(createLayer);
  const [counterLayer] = useState(createLayer);
  /** The best before this try, to compare with. */
  const [toBeat, setToBeat] = useState(best);
  const fxRef = useRef({
    now: 0,
    draw: {
      servedAt: -9,
      servedCount: 0,
      fixedAt: Array.from({ length: 3 }, () => ({ at: -9, item: 0 })),
      fineAt: Array.from({ length: 3 }, () => ({ at: -9, item: 0 })),
    } as OrdersFx,
  });

  const { view, stateRef, commit } = useGameState<OrdersState>(() => onceFor(rand, () => newGame(rand, slow, taughtOrders(taught))), domKey, (before, after) => {
    playSounds(before, after);
    const fx = fxRef.current;
    if (after.tally.served > before.tally.served) fx.draw = { ...fx.draw, servedAt: fx.now, servedCount: after.tally.served };
    if (after.tally.fixed > before.tally.fixed) {
      const { place, item } = after.places.reduce((found, p, i) => {
        const at = p.slip.findIndex((dish, k) => dish !== before.places[i].slip[k]);
        return at >= 0 && before.places[i].step === "check" ? { place: i, item: at } : found;
      }, { place: 0, item: 0 });
      fx.draw = { ...fx.draw, fixedAt: fx.draw.fixedAt.map((f, i) => (i === place ? { at: fx.now, item } : f)) };
    }
    if (after.phase === "result" && before.phase !== "result") {
      if (after.verdict === "win") onStamp();
      onBest(totalOf(after));
    }
    guide.check(after);
  });
  const { stage, anchor } = useRoomyStage(RANGES);
  const guide = useGuide(props, LESSON, view, (target) => targetRect(stage, view, target));
  const draw = (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) =>
    drawOrders(ctx, { state: stateRef.current, stage, art, heroIndex, showCursor: byKeys || stateRef.current.phase === "rush", showHand: !guide.view, fx: fxRef.current.draw, streetLayer, counterLayer }, clock, reduced);

  const { phase, places, cursor, verdict } = view;
  const leverHere = phase === "over" && view.at >= LEVER_COMES;
  const at = places[cursor.place];
  const atWaits = waits(view, cursor.place);

  const deal = () => {
    setToBeat(best);
    commit(newGame(rand, stateRef.current.slow));
    guide.replay(stateRef.current);
  };
  const go = (next: (s: OrdersState) => OrdersState) => () => commit(next(stateRef.current));

  // The big button is never dead while the player has something to do.
  const mainNow = () => {
    if (phase === "result") {
      return {
        label: verdict === "win" ? TEXT.nextDay(view.day + 1) : TEXT.retry,
        onPress: () => {
          setToBeat(best);
          commit(goOn(stateRef.current, rand));
        },
      };
    }
    if (phase === "over") return leverHere ? { label: TEXT.lever, onPress: go(switchOn) } : { label: TEXT.wait, disabled: true, onPress: () => {} };
    // One steady button while the system runs: its words must not change every second.
    if (phase === "flow" && !byKeys) return { label: TEXT.point, disabled: !atWaits, onPress: go(askHint) };
    if (!atWaits) return { label: phase === "switch" ? TEXT.watch : TEXT.wait, disabled: true, onPress: () => {} };
    if (checks(at) && (at.asks || ((phase === "guide" || at.returned) && wrongItems(at).length > 0))) {
      return byKeys && cursor.item >= 0 ? { label: TEXT.fix(DISH_NAMES[at.slip[cursor.item]]), onPress: go((s) => pressCursor(s, rand)) } : { label: TEXT.point, onPress: go(askHint) };
    }
    if (checks(at) && cursor.item >= 0) return { label: TEXT.fix(DISH_NAMES[at.slip[cursor.item]]), onPress: go((s) => pressCursor(s, rand)) };
    return { label: at.step === "call" ? TEXT.take : at.step === "ready" ? TEXT.call : TEXT.send, onPress: go((s) => pressCursor(s, rand)) };
  };

  const { cx } = layoutOf(stage);
  const tap = (place: number, item: number) => (point: Point | null) => {
    // On a small phone neighbouring targets overlap: the finger's own place decides which picture it meant.
    const meant = point && item >= 0 ? Number(point.x >= cx(place)) : item;
    const next = press(stateRef.current, place, meant, rand);
    if (!point) return commit(next);
    // A finger picks for itself: the big button keeps to the step's own act.
    setByKeys(false);
    commit({ ...next, cursor: { ...next.cursor, item: -1 } });
  };
  const spots: Hotspot[] = [];
  if (phase === "over") {
    if (leverHere) spots.push({ id: "lever", ...leverRect(stage), label: TEXT.lever, caption: TEXT.lever, tab: false, onPress: go(switchOn) });
  } else {
    places.forEach((p, i) => {
      if (!waits(view, i)) return;
      const n = i + 1;
      if (!checks(p)) {
        // The whole place answers; its word stands on the thing meant.
        const whole = wholePlace(stage, i);
        const thing = p.step === "call" ? customerRect(stage, i) : kitchenRect(stage, i);
        spots.push({
          id: `${p.step}-${i}`,
          ...whole,
          label: p.step === "call" ? TEXT.takeFrom(n) : TEXT.ringFor(n),
          caption: CAPTIONS[p.step],
          captionLift: p.step === "call" ? Math.max(0, (whole.y + whole.h - thing.y - thing.h - 34) / whole.h) : 0,
          tab: false,
          onPress: tap(i, -1),
        });
        return;
      }
      p.want.forEach((want, item) => {
        spots.push({ id: `pair-${i}-${item}`, ...pairRect(stage, i, item), label: TEXT.pair(n, DISH_NAMES[want], DISH_NAMES[p.slip[item]]), pressed: p.fine[item] || undefined, tab: false, onPress: tap(i, item) });
      });
      if (p.asks) spots.push({ id: `who-${i}`, ...customerRect(stage, i), label: TEXT.pointAt(n), caption: TEXT.changed, captionLift: 0.8, tab: false, onPress: tap(i, -1) });
      else spots.push({ id: `kitchen-${i}`, ...kitchenRect(stage, i), label: TEXT.sendFrom(n), caption: CAPTIONS.check, tab: false, onPress: tap(i, -1) });
    });
  }

  const slowButton = {
    id: "slow",
    label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff,
    pressed: view.slow,
    onPress: () => {
      const next = !stateRef.current.slow;
      commit({ ...stateRef.current, slow: next });
      onSlow(next);
    },
  };
  const teachButton = { id: "teach", label: SHELL_TEXT.replayGuide, onPress: deal };
  // The game's point in two numbers.
  const compare = (
    <span className={styles.compare}>
      <span>
        {TEXT.byHand}
        <strong>{perMinute(view.hand)}</strong>
      </span>
      <span aria-hidden="true">→</span>
      <span>
        {TEXT.withSystem}
        <strong>{perMinute(view.system)}</strong>
      </span>
      <span>{TEXT.perMinute}</span>
    </span>
  );
  const now = stepShown(view);
  const total = totalOf(view);
  const beaten = toBeat === null || total > toBeat;
  const systemOn = phase === "switch" || phase === "ask" || phase === "flow";

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={systemOn || phase === "result" ? TEXT.day(view.day) : undefined}
      step={phase === "result" ? `result-${verdict}` : phase === "guide" ? `guide-${view.taken}-${places[1].step}` : phase}
      stage={stage}
      stageLabel={TEXT.stageLabel}
      timed={(phase === "rush" && !view.waiting) || phase === "switch" || phase === "flow"}
      isResult={() => stateRef.current.phase === "result"}
      draw={draw}
      tick={(dt, clock) => {
        fxRef.current.now = clock;
        commit(tick(stateRef.current, dt, rand));
      }}
      hotspots={spots}
      main={mainNow()}
      aux={phase === "result" ? [{ id: "back", label: TEXT.back, onPress: onClose }, slowButton, ...(verdict === "win" ? [] : [teachButton])] : view.waiting ? [teachButton] : []}
      guide={
        guide.view && {
          ...guide.view,
          onSkip: () => {
            guide.view?.onSkip();
            commit(skipGuide(stateRef.current));
          },
          // Only a step with a button of its own can be ended by a tap that meant the moment before.
          deaf: () => guide.view?.next !== undefined && guide.view.deaf(),
        }
      }
      onDir={(dir) => {
        setByKeys(true);
        commit(moveCursor(stateRef.current, dir));
      }}
      onClose={onClose}
    >
      <span ref={anchor} hidden />
      {phase !== "result" && (
        <>
          {!guide.view && (
            <div className={`${shell.hint} ${styles.jai}`}>
              <span className={shell.portrait}>{portrait}</span>
              <p aria-live="polite">
                <KeepWords text={jaiSays(view)} />
              </p>
            </div>
          )}
          <ol className={styles.steps}>
            {ORDER_STEPS.map((name, i) => {
              // Only the check still needs a person, from the first change of mind on.
              const helps = (step: number) => step === 1 && phase !== "switch";
              const system = systemOn && (phase !== "switch" || view.at > 0.5);
              return (
                <li key={name} className={system && !helps(i) ? styles.system : now === i || (system && helps(i)) ? styles.now : undefined}>
                  {name}
                  {phase !== "guide" && <small>{!system ? TEXT.byYou : helps(i) ? TEXT.together : TEXT.bySystem}</small>}
                </li>
              );
            })}
          </ol>
          <div className={styles.numbers}>
            {phase !== "guide" && (
              <>
                <div>
                  {TEXT.served}
                  <strong>{served(view)}</strong>
                </div>
                <div>
                  {TEXT.queue}
                  <strong>{view.queue}</strong>
                </div>
                <div>
                  {systemOn ? TEXT.spare : TEXT.gone}
                  <strong>{systemOn ? TEXT.people(view.hearts) : view.tally.gone}</strong>
                </div>
              </>
            )}
          </div>
        </>
      )}
      <div aria-live="polite">
        {phase === "result" && (
          <GameResult
            title={verdict === "win" ? (view.day === 1 ? TEXT.win : TEXT.winDay(view.day)) : TEXT.lose}
            lines={[
              { id: "total", ok: true, text: toBeat !== null && beaten ? `${TEXT.total(total)} ${TEXT.newBest}` : TEXT.total(total) },
              ...(toBeat !== null && !beaten ? [{ id: "best", ok: true, text: `${SHELL_TEXT.best} ${TEXT.people(toBeat)}` }] : []),
            ]}
            note={verdict === "win" ? compare : undefined}
            portrait={portrait}
            earned={verdict === "win" && view.day === 1 ? meta.stampEarned : undefined}
          >
            <p>
              <KeepWords text={verdict === "lose" ? TEXT.jaiLose : view.day === 1 ? TEXT.jaiWin : TEXT.jaiDay} />
            </p>
            {verdict === "win" && <p>{TEXT.tomorrow(view.day + 1, JAI.day(view.day + 1))}</p>}
          </GameResult>
        )}
      </div>
    </GameShell>
  );
}

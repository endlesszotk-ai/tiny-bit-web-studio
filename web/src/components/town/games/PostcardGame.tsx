"use client";

/**
 * The post office's postcard: a photo of the living town, a few words, a stamp
 * and a postmark, to keep. Jai leads the first one (lesson.ts). Rules in town/games/postcard/logic.ts
 * and scene.ts, pictures in renderer.ts and card.ts. The words the player
 * types stay in this component: never stored, never sent.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult, type Hotspot, type Point } from "./GameShell";
import { onceFor } from "./onceFor";
import { useGuide } from "./useGuide";
import { useGameState } from "./useGameState";
import { useMouseKeepsFocus } from "./useMouseKeepsFocus";
import { useCoreStage } from "./useCoreStage";
import {
  POSTCARD_LINES as LINES,
  POSTCARD_MARKS,
  POSTCARD_RANKS,
  POSTCARD_SEASONS,
  POSTCARD_SPOTS,
  POSTCARD_STAMPS,
  POSTCARD_TAGS as TAG_WORDS,
  POSTCARD_TEXT as TEXT,
  POSTCARD_TIMES,
} from "@/data/games/postcard";
import { SHELL_TEXT } from "@/data/games/shell";
import { drawBuilding, stampBack, type CardFonts } from "@/town/games/postcard/card";
import {
  CARD_FILE,
  FIRST,
  STAMPS,
  TELL_SECONDS,
  addToAlbum,
  albumTags,
  canShoot,
  catReady,
  changeSeason,
  changeSpot,
  changeTime,
  chooseStamp,
  choosePhoto,
  cleanText,
  countTags,
  cueDone,
  filmLeft,
  framed,
  goTo,
  guidedCard,
  hasTag,
  isFull,
  markSwings,
  newPostcard,
  pose,
  press,
  readAlbum,
  tick,
  total,
  type PostcardState,
} from "@/town/games/postcard/logic";
import { LESSON, levelOf } from "@/town/games/postcard/lesson";
import { CORE, createPainter, deskLayout, lookAt, targetRect, type PostcardFx } from "@/town/games/postcard/renderer";
import { HOT_POINTS, SPOTS, TAGS, TAG_POINTS, spotOf, type TagId } from "@/town/games/postcard/scene";
import { SFX } from "@/town/games/postcard/sfx";
import type { GameRoom } from "@/town/games/registry";
import { HERO_CHOICES } from "@/town/townCast";
import type { TownArt } from "@/town/townArt";
import type { Dir } from "@/town/townLogic";
import { TOWN_TILE } from "@/town/townMap";
import { townKey } from "@/town/townKeys";
import { townAudio } from "@/town/townSound";
import shell from "./GameShell.module.css";
import styles from "./PostcardGame.module.css";
import { saveCard } from "./saveCard";

/** With room to spare the stage shows more of the town around the frame. */
const ROOMY = { w: 420, h: 210 } as const;
const KEY_DIR: Readonly<Record<string, Dir>> = {
  arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right",
};
const NO_FONTS: CardFonts = { body: "sans-serif", heading: "sans-serif", pixel: "monospace" };

const sound = (name: keyof typeof SFX) => townAudio.playNotes(SFX[name]);

/** What the viewfinder says now: the tags in the frame that are worth waiting for. */
function liveTags(s: PostcardState): readonly TagId[] {
  if (s.step !== "shoot") return [];
  const had = s.shots.flatMap((shot) => shot.tags);
  return framed(s).tags.filter((t) => !had.includes(t));
}

/** What the last photo caught, while it is news. */
const justCaught = (s: PostcardState) => (s.step === "shoot" && s.sinceShot < TELL_SECONDS ? s.shots[s.shots.length - 1] : undefined);

/** Everything of the state that shows in the DOM; a change re-renders. */
const domKey = (s: PostcardState) =>
  [
    s.step, s.level, s.scene.spot, s.scene.time, s.scene.season, s.shots.length, canShoot(s), catReady(s), s.cue !== null, s.pick, s.line, s.own,
    s.stamp, s.slam === null, liveTags(s).join(" "), s.step === "shoot" ? framed(s).tags.join(" ") : "", s.wanted, s.slow, justCaught(s) !== undefined,
    s.step === "shoot" ? [framed(s).peak, framed(s).points].join() : "",
  ].join("|");

function playSounds(before: PostcardState, after: PostcardState) {
  if (after.shots.length > before.shots.length) {
    const shot = after.shots[after.shots.length - 1];
    sound("shutter");
    if (shot.peak) sound("peak");
    else if (shot.points >= HOT_POINTS) sound("catch");
  }
  if (after.step !== before.step && after.step !== "result" && after.step !== "shoot") sound("paper");
  if (after.step === "pick" && before.step === "pick" && after.pick !== before.pick) sound("paper");
  if (after.stamp !== before.stamp || after.line !== before.line) sound("paper");
  const [a, b] = [before.scene, after.scene];
  if (after.step === "shoot" && a !== b) {
    if (b.moment !== a.moment && b.moment) sound(b.moment === "chase" ? "cats" : "steps");
    if (b.letter && !a.letter) sound("flutter");
    if (b.wind !== null && a.wind === null) sound("gust");
    if (b.pose === 0 && a.pose !== 0) sound("pose");
  }
  if (after.mark && !before.mark) {
    sound("thud");
    sound("land");
  }
}

/** A moment's name, never broken in the middle of a word. */
const Name = ({ children }: { children: ReactNode }) => <span className={styles.name}>{children}</span>;

/** The names worth most, as many as fit on two lines of a phone. */
const topTags = (tags: readonly TagId[], n: number) => [...tags].sort((a, b) => TAG_POINTS[b] - TAG_POINTS[a]).slice(0, n);

/** Seconds a fresh result keeps its card: a press meant for one more slam must not throw it away. */
const RESULT_GUARD = 1.2;

const GHOST_SECONDS = 0.5;

/** A stamp's picture for its button. */
function StampPicture({ art, room }: { art: TownArt; room: GameRoom }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = stampBack(room).back;
    ctx.fillRect(0, 0, 80, 84);
    drawBuilding(ctx, art, room, 4, 4, 72, 78);
  }, [art, room]);
  return <canvas ref={ref} width={80} height={84} aria-hidden />;
}

const today = () => {
  const now = new Date();
  return [now.toLocaleDateString("th-TH", { day: "numeric", month: "short" }), now.toLocaleDateString("th-TH", { year: "numeric" }).replace(/\D/g, "")] as const;
};

export default function PostcardGame(props: GameProps) {
  const { meta, taught, stamped, stamps, best, rand, slow, onSlow, onStamp, onBest, onClose, portrait, art, heroIndex, season, night } = props;
  const stage = useCoreStage(CORE, ROOMY);
  useMouseKeepsFocus();
  const [painter] = useState(createPainter);
  const [fonts, setFonts] = useState(NO_FONTS);
  const [date] = useState(today);
  /** The album and stamp as they were before this card, to say what is new. */
  const [start, setStart] = useState({ best, stamped });
  const [picture, setPicture] = useState<{ url: string; saved: boolean } | null>(null);
  const clockRef = useRef({ now: 0, result: -Infinity, step: -Infinity, reduced: false });
  const heldRef = useRef<Dir[]>([]);
  const savesOnLift = useRef(false);

  const { view, stateRef, commit } = useGameState<PostcardState>(
    () =>
      onceFor(rand, () =>
        newPostcard(
          { spot: 0, time: night ? "night" : "day", season, heroClass: (HERO_CHOICES[heroIndex] ?? HERO_CHOICES[0]).attack },
          readAlbum(best).bits,
          rand,
          slow,
          levelOf(taught),
        ),
      ),
    domKey,
    (before, after) => {
      playSounds(before, after);
      guide.check(after);
      if (before.step !== after.step) clockRef.current.step = clockRef.current.now;
      if (before.step === "result" || after.step !== "result") return;
      clockRef.current.result = clockRef.current.now;
      setStart({ best, stamped });
      onBest(addToAlbum(best, after.shots));
      onStamp();
      if (!isFull(readAlbum(best).bits) && isFull(readAlbum(addToAlbum(best, after.shots)).bits)) sound("full");
    },
  );

  const guide = useGuide(props, LESSON, view, (target) => targetRect(target, view.scene, stage));

  const { step, level } = view;
  const guided = guidedCard(view);
  const room = STAMPS[view.stamp];
  const golden = stamps.includes(room);
  /** Twelve of twelve, this round's photos included: the card gets a golden edge, for good. */
  const gilded = isFull(readAlbum(addToAlbum(best, view.shots)).bits) && step !== "shoot";
  const shot = view.shots[view.pick];
  const text = view.own.trim() || LINES[view.line];

  // The card is drawn with the page's own fonts, once they are here.
  useEffect(() => {
    let wanted = true;
    const css = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);
    const family = (name: string, fallback: string) => (css.getPropertyValue(name) || body.getPropertyValue(name)).trim() || fallback;
    const found: CardFonts = {
      body: family("--font-sans", "sans-serif"),
      heading: family("--font-thai-pixel-ui", "sans-serif"),
      pixel: family("--pixel-font", "monospace"),
    };
    void Promise.allSettled([
      document.fonts.load(`600 38px ${found.body}`, "กข"),
      document.fonts.load(`76px ${found.heading}`, "กข"),
      document.fonts.load(`17px ${found.pixel}`, "AB"),
    ]).then(() => {
      if (wanted) setFonts(found);
    });
    return () => {
      wanted = false;
    };
  }, []);

  // The shell hears keys go down; walking also needs to know when they come up.
  useEffect(() => {
    const drop = (e: globalThis.KeyboardEvent) => {
      const dir = KEY_DIR[townKey(e)];
      heldRef.current = heldRef.current.filter((d) => d !== dir);
    };
    const dropAll = () => {
      heldRef.current = [];
    };
    window.addEventListener("keyup", drop, true);
    window.addEventListener("blur", dropAll);
    return () => {
      window.removeEventListener("keyup", drop, true);
      window.removeEventListener("blur", dropAll);
    };
  }, []);

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.url);
  }, [picture]);

  const words = useMemo(
    () => ({
      text,
      place: shot ? POSTCARD_SPOTS[SPOTS[shot.spot].id].card : "",
      moments: shot ? shot.tags.map((t) => TAG_WORDS[t].name) : [],
      stampName: POSTCARD_STAMPS[room],
      credit: TEXT.credit,
      date,
    }),
    [text, shot, room, date],
  );
  const fx = (clock: number): PostcardFx => ({ art, heroIndex, fonts, words, golden, gilded, sinceResult: clock - clockRef.current.result });

  const draw = (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) => {
    clockRef.current.reduced = reduced;
    painter.draw(ctx, stage, stateRef.current, clock, reduced, fx(clock));
  };

  const snap = () => {
    const s = stateRef.current;
    const { now, reduced } = clockRef.current;
    painter.snap(s.shots.length, s.scene, now, reduced, fx(now));
  };

  const onTick = (dt: number, clock: number) => {
    clockRef.current.now = clock;
    const held = heldRef.current;
    const input = {
      x: (held.includes("right") ? 1 : 0) - (held.includes("left") ? 1 : 0),
      y: (held.includes("down") ? 1 : 0) - (held.includes("up") ? 1 : 0),
    };
    commit(tick(stateRef.current, dt, input, rand));
    if (cueDone(stateRef.current)) {
      snap();
      commit(press(stateRef.current, rand));
    }
  };

  const deal = (at: number, before: PostcardState | null) => {
    const s = stateRef.current;
    painter.forget();
    setPicture(null);
    const { spot, time, season: now, heroClass } = s.scene;
    commit(newPostcard({ spot: at === 0 ? 0 : (spot + 1) % SPOTS.length, time, season: now, heroClass }, readAlbum(best).bits, rand, s.slow, at, before));
  };
  const restart = () => deal(stateRef.current.level + 1, stateRef.current);
  const teach = () => {
    deal(0, null);
    guide.replay(stateRef.current);
  };

  const onPress = () => {
    const s = stateRef.current;
    if (s.step === "result") {
      if (clockRef.current.now - clockRef.current.result < RESULT_GUARD) return;
      // A finger may share a picture only once it is lifted; a mouse or key already may.
      if (navigator.userActivation?.isActive) void save();
      else savesOnLift.current = true;
      return;
    }
    if (canShoot(s) && !guidedCard(s)) snap();
    commit(press(s, rand));
  };
  const onRelease = () => {
    if (savesOnLift.current) void save();
    savesOnLift.current = false;
  };

  const save = async () => {
    const card = painter.card();
    const made = card && (await saveCard(card, CARD_FILE));
    if (made) setPicture(made);
  };

  /** On a phone the click of the tap that brought this step may land on the button that has just come under the finger. */
  const isGhost = () => clockRef.current.now - clockRef.current.step < GHOST_SECONDS;
  const change = (next: Partial<Pick<PostcardState, "line" | "own" | "slow">>) => commit({ ...stateRef.current, ...next });
  const toggleSlow = () => {
    if (isGhost()) return;
    const next = !stateRef.current.slow;
    change({ slow: next });
    onSlow(next);
  };
  const turnLine = (by: number) => !isGhost() && change({ line: (stateRef.current.line + by + LINES.length) % LINES.length, own: "" });
  const walk = (at: Point | null) => {
    if (!at) return;
    const s = stateRef.current;
    const { view: seen } = lookAt(s.scene, stage);
    commit(goTo(s, { x: (at.x + seen.x) / TOWN_TILE, y: (at.y + seen.y) / TOWN_TILE }));
  };

  const live = liveTags(view);
  const now = step === "shoot" ? framed(view) : null;
  const fresh = albumTags(view.shots).filter((t) => !hasTag(readAlbum(start.best).bits, t));
  const album = readAlbum(best).bits;
  const points = total(view.shots);
  const rank = POSTCARD_RANKS.findIndex((r) => points >= r.from);
  const above = POSTCARD_RANKS[rank - 1];
  const record = Math.max(readAlbum(best).points, points);
  const justFull = isFull(album) && !isFull(readAlbum(start.best).bits);
  const caught = justCaught(view);
  /** Points, ranks and the album come with the album. */
  const collects = level >= FIRST.album;

  const hotspots: Hotspot[] =
    step === "shoot" && !guided
      ? [{ id: "ground", label: TEXT.walk, x: 0, y: 0, w: stage.w, h: stage.h, tab: false, onPress: walk, onDrag: walk }]
      : step === "pick"
        ? deskLayout(stage).thumbs.map((thumb, i) => ({
            ...thumb,
            id: `photo-${i + 1}`,
            label: TEXT.photo(i + 1),
            pressed: i === view.pick,
            onPress: () => commit(choosePhoto(stateRef.current, i)),
          }))
        : [];

  const label = {
    hello: TEXT.go,
    shoot: guided ? (view.cue !== null || view.shots.length > 0 ? TEXT.smile : catReady(view) ? TEXT.shoot : TEXT.waitCat) : canShoot(view) ? TEXT.shoot : filmLeft(view) === 0 ? TEXT.packed : TEXT.winding,
    pick: TEXT.use,
    write: TEXT.useLine,
    stamp: TEXT.useStamp,
    mark: TEXT.slam,
    result: picture?.saved ? TEXT.saved : TEXT.save,
  }[step];
  const slowButton = { id: "slow", label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff, pressed: view.slow, onPress: toggleSlow };
  const teachButton = { id: "teach", label: SHELL_TEXT.replayGuide, onPress: () => !isGhost() && teach() };
  const count = { hello: 0, shoot: 1, pick: 1, write: 2, stamp: 3, mark: 4, result: 0 }[step];

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={count > 0 ? TEXT.step(count) : step === "result" && collects ? `${TEXT.chip} ${countTags(album)}/${TAGS.length}` : undefined}
      step={step}
      stage={stage}
      stageLabel={step === "hello" ? TEXT.blank : step === "shoot" ? TEXT.scene : `${TEXT.cardAlt} ${words.place} ${words.moments.join(" ")}`}
      timed={(step === "shoot" && !guided) || (step === "mark" && markSwings(view))}
      isResult={() => stateRef.current.step === "result"}
      draw={draw}
      tick={onTick}
      main={{ label, disabled: (step === "shoot" && !canShoot(view)) || (step === "mark" && view.slam !== null), onPress, onRelease, onCancel: () => (savesOnLift.current = false) }}
      aux={
        step === "shoot"
          ? [...(collects ? [{ id: "pose", label: TEXT.pose, onPress: () => commit(pose(stateRef.current)) }] : []), slowButton]
          : step === "result"
            ? [
                { id: "again", label: TEXT.again, onPress: restart },
                { id: "back", label: TEXT.back, onPress: onClose },
              ]
            : step === "write"
              ? [teachButton]
              : []
      }
      guide={guide.view}
      hotspots={hotspots}
      onDir={(dir) => {
        const s = stateRef.current;
        const by = dir === "left" || dir === "up" ? -1 : 1;
        if (s.step === "shoot") {
          if (!heldRef.current.includes(dir)) heldRef.current = [...heldRef.current, dir];
        } else if (s.step === "pick") commit(choosePhoto(s, s.pick + by));
        else if (s.step === "stamp") commit(chooseStamp(s, s.stamp + by));
        else if (s.step === "write") turnLine(by);
        else return false;
      }}
      onKey={(key) => {
        const n = Number(key);
        const s = stateRef.current;
        if (!Number.isInteger(n) || n < 1) return false;
        if (s.step === "pick" && n <= s.shots.length) commit(choosePhoto(s, n - 1));
        else if (s.step === "stamp" && n <= STAMPS.length) commit(chooseStamp(s, n - 1));
        else return false;
        return true;
      }}
      onClose={onClose}
    >
      {/* On a phone held sideways the arrow over the main button would cover Jai's words. */}
      {guide.view?.at === "main" && <div style={{ height: 30 }} />}
      {step === "shoot" && now && (!guide.view || guide.view.step === "choices") && (
        <>
          {level >= FIRST.choices && (
            <div className={shell.slot}>
              <div className={styles.choices}>
                <button type="button" className={styles.choice} onClick={() => commit(changeSpot(stateRef.current, rand))}>
                  <small>{TEXT.spot}</small>
                  {POSTCARD_SPOTS[spotOf(view.scene).id].name}
                </button>
                <button type="button" className={styles.choice} onClick={() => commit(changeSeason(stateRef.current))}>
                  <small>{TEXT.season}</small>
                  {POSTCARD_SEASONS[view.scene.season]}
                </button>
                <button type="button" className={styles.choice} onClick={() => commit(changeTime(stateRef.current))}>
                  <small>{TEXT.time}</small>
                  {POSTCARD_TIMES[view.scene.time]}
                </button>
              </div>
            </div>
          )}
          {!guide.view && (
            <>
              <p className={shell.goal}>{TEXT.film(filmLeft(view))}</p>
              <p className={`${shell.how} ${styles.balanced}`}>
                {filmLeft(view) === 0 ? null : view.wanted ? (
                  <>
                    {TEXT.wanted}{" "}
                    <strong>
                      <Name>{TAG_WORDS[view.wanted].name}</Name>
                    </strong>{" "}
                    {TAG_WORDS[view.wanted].how}
                  </>
                ) : (
                  TEXT.shootHow
                )}
              </p>
              {/* Always two lines high, so the picture stays put while moments come and go. */}
              <p className={`${caught || now.points >= HOT_POINTS ? shell.noteGood : shell.note} ${styles.live}`} aria-live="polite">
                {caught ? `${TEXT.got} ` : now.tags.length > 0 && `${TEXT.inFrame} `}
                {topTags(caught?.tags ?? (live.length > 0 ? live : now.tags), 2).map((t, i) => (
                  <span key={t}>
                    {i > 0 && " · "}
                    <Name>{TAG_WORDS[t].name}</Name>
                  </span>
                ))}
                {!caught && live.length === 0 && now.tags.length > 0 && ` ${TEXT.had}`}
                {collects && (caught ?? now).points > 0 && <Name>{` +${(caught ?? now).points}`}</Name>}
              </p>
            </>
          )}
        </>
      )}

      {step === "pick" && shot && (
        <div aria-live="polite">
          <h3 className={shell.verdict}>{TEXT.pickName}</h3>
          {collects && (
            <p className={shell.how}>
              <Name>
                {POSTCARD_RANKS[rank]?.name} {TEXT.sum} {points} {TEXT.points}
              </Name>
            </p>
          )}
          <p className={styles.tags}>
            {shot.tags.map((t, i) => (
              <span key={t}>
                {i > 0 && " · "}
                <Name>{!collects || hasTag(readAlbum(best).bits, t) ? TAG_WORDS[t].name : <b>{`${TAG_WORDS[t].name} (${TEXT.fresh})`}</b>}</Name>
              </span>
            ))}
          </p>
          {collects && (
            <p className={shell.previous}>
              <Name>
                {SHELL_TEXT.best} {record}
              </Name>
              {above && (
                <>
                  {" · "}
                  <Name>{TEXT.toNext(above.from - points, above.name.replace("!", ""))}</Name>
                </>
              )}
            </p>
          )}
        </div>
      )}

      {step === "write" && (
        <>
          {!guide.view && <p className={shell.goal}>{TEXT.writeHow}</p>}
          <div className={shell.row}>
            <button type="button" className={shell.button} onClick={() => turnLine(-1)} aria-label={`${TEXT.line} ${TEXT.previous}`}>
              ‹
            </button>
            <p className={styles.line} aria-live="polite">
              {view.own || LINES[view.line] || TEXT.noLine}
            </p>
            <button type="button" className={shell.button} onClick={() => turnLine(1)} aria-label={`${TEXT.line} ${TEXT.next}`}>
              ›
            </button>
          </div>
          <input
            className={styles.field}
            value={view.own}
            placeholder={TEXT.own}
            aria-label={TEXT.own}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(e) => change({ own: cleanText(e.target.value) })}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              // Done typing: the keyboard goes back to the main button.
              e.currentTarget.closest("dialog")?.querySelector<HTMLElement>(`.${shell.main}`)?.focus();
            }}
          />
          <p className={shell.previous}>
            <small>{TEXT.privacy}</small>
          </p>
        </>
      )}

      {step === "stamp" && (
        <>
          {!guide.view && <p className={shell.goal}>{TEXT.stampHow}</p>}
          <div className={styles.stamps} role="group" aria-label={TEXT.stamp}>
            {STAMPS.map((id, i) => (
              <button
                key={id}
                type="button"
                className={styles.stampButton}
                aria-pressed={i === view.stamp}
                aria-label={`${TEXT.stamp} ${POSTCARD_STAMPS[id]}${stamps.includes(id) ? ` ${TEXT.golden}` : ""}`}
                onClick={() => {
                  if (!isGhost()) commit(chooseStamp(stateRef.current, i));
                }}
              >
                <StampPicture art={art} room={id} />
              </button>
            ))}
          </div>
        </>
      )}

      {step === "mark" && !guide.view && !view.mark && <p className={shell.goal}>{markSwings(view) ? TEXT.swingHow : TEXT.markHow}</p>}

      {step === "result" && (
        <div aria-live="polite">
          <GameResult
            title={justFull ? TEXT.full : TEXT.done}
            note={
              !collects ? undefined : fresh.length > 0 ? (
                <span className={styles.tags}>
                  <b>{TEXT.freshCount(fresh.length)}</b>{" "}
                  {topTags(fresh, 2).map((t, i) => (
                    <span key={t}>
                      {i > 0 && " · "}
                      <Name>{TAG_WORDS[t].name}</Name>
                    </span>
                  ))}
                  {fresh.length > 2 && ` ${TEXT.andMore}`}
                </span>
              ) : (
                `${points} ${TEXT.points} · ${SHELL_TEXT.best} ${record}`
              )
            }
            portrait={portrait}
            earned={!start.stamped ? meta.stampEarned : undefined}
          >
            <p>{justFull ? TEXT.fullNow : view.mark && markSwings(view) ? POSTCARD_MARKS[view.mark.grade] : TEXT.keep}</p>
          </GameResult>
          {picture && !picture.saved && (
            <>
              <p>{TEXT.hold}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture made here, in memory */}
              <img className={styles.picture} src={picture.url} alt={TEXT.cardAlt} />
            </>
          )}
        </div>
      )}
    </GameShell>
  );
}

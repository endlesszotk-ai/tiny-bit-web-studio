"use client";

/**
 * The gallery's darkroom: choose the right test print, hold the light, tap the
 * tray, lift the picture out. Jai leads the first print (lesson.ts). Rules in town/games/darkroom/logic.ts, picture in renderer.ts.
 */
import { useEffect, useRef, useState } from "react";
import type { GameProps } from "./gameProps";
import GameShell, { GameResult, type Hotspot } from "./GameShell";
import { onceFor } from "./onceFor";
import { useGuide } from "./useGuide";
import { useGameState } from "./useGameState";
import { useMouseKeepsFocus } from "./useMouseKeepsFocus";
import { useCoreStage } from "./useCoreStage";
import {
  DARKROOM_HINTS,
  DARKROOM_LINES as LINES,
  DARKROOM_NOTES as NOTES,
  DARKROOM_PHOTO_NAMES,
  DARKROOM_PRAISE,
  DARKROOM_SUBJECTS,
  DARKROOM_TEXT as TEXT,
  DARKROOM_VERDICTS,
} from "@/data/games/darkroom";
import { SHELL_TEXT } from "@/data/games/shell";
import {
  DEV_FOG,
  FIRST,
  TESTS,
  cancelHold,
  choose,
  countPhotos,
  developReady,
  guidedPrint,
  hasPhoto,
  joinWalls,
  lightReady,
  lightZone,
  newDarkroom,
  paperFor,
  photoOf,
  press,
  readWall,
  release,
  rock,
  tick,
  swapPhoto,
  wallValue,
  type Grade,
  type DarkroomState,
} from "@/town/games/darkroom/logic";
import { LESSON, levelOf, wrongPrint } from "@/town/games/darkroom/lesson";
import { DARKROOM_PHOTOS, PHOTO_H, PHOTO_W, type DarkroomPhoto } from "@/town/games/darkroom/photos";
import { CORE, FINE, TRAY, coreAt, createPainter, targetRect, testCorner, testSpot, type PhotoPixels } from "@/town/games/darkroom/renderer";
import { SFX, rockNote } from "@/town/games/darkroom/sfx";
import { HERO_CHOICES, HOST_SPRITE, suitSprite } from "@/town/townCast";
import { townAudio } from "@/town/townSound";
import styles from "./GameShell.module.css";

const PHOTO_COUNT = DARKROOM_PHOTOS.length;
const LOAD_TRIES = 4;
const GHOST_SECONDS = 0.5;
/** With room to spare the stage shows more of the darkroom around the bench. */
const ROOMY = { w: 420, h: 210 } as const;

/** Light values of a picture cropped to `w` x `h`; null when it came out blank. */
function lightOf(image: HTMLImageElement, w: number, h: number): Float32Array | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const k = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.naturalWidth - w / k) / 2, (image.naturalHeight - h / k) / 2, w / k, h / k, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  if (data[3] === 0) return null;
  return Float32Array.from({ length: w * h }, (_, i) => (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255);
}

/**
 * A photo as light values, or null. iPhone Safari can fire `load` before the
 * picture is decoded and then draws nothing, so decode, check, try again.
 */
async function loadPhoto({ file, test }: DarkroomPhoto, wanted: () => boolean): Promise<PhotoPixels | null> {
  for (let attempt = 0; attempt < LOAD_TRIES && wanted(); attempt += 1) {
    if (attempt > 0) await new Promise((done) => window.setTimeout(done, 150 * 2 ** attempt));
    const image = new Image();
    image.src = `/gallery/${file}.webp`;
    if (!(await image.decode().then(() => true, () => false))) continue;
    const small = lightOf(image, PHOTO_W, PHOTO_H);
    const fine = lightOf(image, PHOTO_W * FINE, PHOTO_H * FINE);
    if (small && fine) return { small, fine, paper: paperFor(testCorner(small, test)) };
  }
  return null;
}

/** The line under the picture, most urgent first. */
function noteOf(s: DarkroomState): { text: string; good: boolean } | null {
  if (s.step === "expose") {
    if (s.lit && s.exposed > lightZone(s).to) return { text: NOTES.over, good: false };
    if (s.lit && lightReady(s)) return { text: NOTES.letGo, good: true };
    return s.tooSoon && !s.lit ? { text: NOTES.more, good: false } : null;
  }
  if (s.step === "strip") return s.pick === null ? null : s.pick === s.ideal ? { text: NOTES.right, good: true } : { text: wrongPrint(s), good: false };
  if (s.step !== "develop") return null;
  if (s.leak.phase === "open") return { text: NOTES.leak, good: false };
  if (s.dev > DEV_FOG) return { text: NOTES.fog, good: false };
  if (s.leak.phase === "spoiled" && s.leak.t < 1.5) return { text: NOTES.spoiled, good: false };
  if (developReady(s)) return { text: NOTES.ready, good: true };
  return s.leak.phase === "shut" && s.leak.t < 1.5 ? { text: NOTES.shut, good: true } : null;
}

/** Everything of the state that shows in the DOM; a change re-renders. */
const domKey = (s: DarkroomState) =>
  [s.step, s.level, s.slow, s.pick, s.lit, s.tooSoon, lightReady(s), developReady(s), s.rocks > 0, s.leak.phase, photoOf(s), s.sheets, noteOf(s)?.text].join();

function playSounds(before: DarkroomState, after: DarkroomState) {
  const play = (name: keyof typeof SFX) => townAudio.playNotes(SFX[name]);
  if (after.pick !== before.pick && after.step === before.step) play("pick");
  if (after.lit !== before.lit) play(after.lit ? "lampOn" : "lampOff");
  if (after.lit && Math.floor(after.exposed) > Math.floor(before.exposed)) play("tick");
  if (after.lit && lightReady(after) && !lightReady(before)) play("ready");
  if (after.step === "develop" && developReady(after) && !developReady(before)) play("ready");
  if (after.rocks > before.rocks) {
    play("slosh");
    if (after.streak > 1) townAudio.playNotes([rockNote(after.streak - 1)]);
  }
  if (after.leak.phase !== before.leak.phase) {
    if (after.leak.phase === "open") play("creak");
    if (after.leak.phase === "shut") play("shut");
    if (after.leak.phase === "spoiled") play("spoiled");
  }
  if (before.step === "develop" && after.step === "dark") play("tongs");
  if (before.step === "dark" && after.result) play(after.result.verdict);
}

export default function DarkroomGame(props: GameProps) {
  const { meta, taught, stamped, best, rand, slow, onSlow, onStamp, onBest, onClose, portrait, art, heroIndex } = props;
  const stage = useCoreStage(CORE, ROOMY);
  const core = coreAt(stage);
  useMouseKeepsFocus();
  const [painter] = useState(createPainter);
  /** Photos in hand, and whether every one of them refused to load. */
  const [loaded, setLoaded] = useState<readonly number[]>([]);
  const [failed, setFailed] = useState(false);
  const [start, setStart] = useState({ best, stamped });
  /** The game's clock now, and when the last print was judged. */
  const clockRef = useRef({ now: 0, judged: -Infinity, step: -Infinity });
  const { view, stateRef, commit } = useGameState<DarkroomState>(
    () => onceFor(rand, () => newDarkroom(PHOTO_COUNT, rand, slow, readWall(best), levelOf(taught))),
    domKey,
    (before, after) => {
      playSounds(before, after);
      guide.check(after);
      if (before.step !== after.step) clockRef.current.step = clockRef.current.now;
      if (before.step === "result" || !after.result) return;
      clockRef.current.judged = clockRef.current.now;
      setStart({ best, stamped });
      onBest(wallValue(joinWalls(readWall(best), after.wall)));
      if (after.result.verdict !== "bad") onStamp();
    },
  );

  const guide = useGuide(props, LESSON, view, (target) => {
    const rect = targetRect(target);
    return { ...rect, x: rect.x + core.x, y: rect.y + core.y };
  });

  const photo = photoOf(view);
  const upNext = view.photos[1];
  const ready = loaded.includes(photo);

  // The photo on the easel first, then the next one while this one is printed.
  useEffect(() => {
    if (failed) return;
    let wanted = true;
    const fetchPhoto = async (index: number) => {
      if (painter.photos.has(index)) return true;
      const pixels = await loadPhoto(DARKROOM_PHOTOS[index], () => wanted);
      if (!pixels) return false;
      painter.photos.set(index, pixels);
      if (wanted) setLoaded((all) => [...all, index]);
      return true;
    };
    void (async () => {
      if (await fetchPhoto(photo)) {
        await fetchPhoto(upNext);
        // Then, one by one, what already hangs on the wall.
        for (const index of stateRef.current.photos) if (wanted && hasPhoto(stateRef.current.wall.hung, index)) await fetchPhoto(index);
        return;
      }
      // Any other photo in its place, before giving up.
      for (const other of stateRef.current.photos) {
        if (other === photo || !(await fetchPhoto(other))) continue;
        if (wanted) commit(swapPhoto(stateRef.current, other));
        return;
      }
      if (wanted) setFailed(true);
    })();
    return () => {
      wanted = false;
    };
  }, [photo, upNext, failed, painter, commit, stateRef]);

  const draw = (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) =>
    painter.draw(ctx, stage, stateRef.current, clock, reduced, {
      sinceResult: clock - clockRef.current.judged,
      art,
      hero: suitSprite(HERO_CHOICES[heroIndex]?.sprite ?? HERO_CHOICES[0].sprite),
      host: HOST_SPRITE,
    });

  const onPress = () => {
    if (failed) setFailed(false);
    else commit(press(stateRef.current, rand));
  };
  const pick = (index: number) => commit(choose(stateRef.current, index));
  const tip = () => commit(rock(stateRef.current));
  /** On a phone the click of the tap that brought this step may land on the button that has just come under the finger. */
  const isGhost = () => clockRef.current.now - clockRef.current.step < GHOST_SECONDS;
  const teach = () => {
    if (isGhost()) return;
    commit(newDarkroom(PHOTO_COUNT, rand, stateRef.current.slow, stateRef.current.wall));
    guide.replay(stateRef.current);
  };
  const toggleSlow = () => {
    if (isGhost()) return;
    const next = !stateRef.current.slow;
    commit({ ...stateRef.current, slow: next });
    onSlow(next);
  };

  const { step, result, lit } = view;
  const earned = result !== null && result.verdict !== "bad" && !start.stamped;
  const guided = guidedPrint(view);
  const note = noteOf(view);
  const hung = countPhotos(view.wall.hung);
  const allGold = countPhotos(view.wall.gold) === PHOTO_COUNT;
  /** Six on the wall: from here on the golden frames are counted. */
  const chip = hung < PHOTO_COUNT ? `${TEXT.chip} ${hung}/${PHOTO_COUNT}` : `${TEXT.chipGold} ${countPhotos(view.wall.gold)}/${PHOTO_COUNT}`;
  const before = readWall(start.best);
  const filled = hung === PHOTO_COUNT && countPhotos(before.hung) < PHOTO_COUNT;
  const gilded = allGold && countPhotos(before.gold) < PHOTO_COUNT;
  const label = {
    film: TEXT.start,
    strip: view.pick === null ? TEXT.pickFirst : TEXT.use,
    expose: !lit ? TEXT.hold : lightReady(view) ? TEXT.letGo : TEXT.holding,
    slide: TEXT.lift,
    develop: view.leak.phase === "open" ? TEXT.shut : TEXT.lift,
    dark: TEXT.wait,
    result: result?.verdict === "bad" ? TEXT.retry : TEXT.next,
  }[step];
  /** The button does nothing yet. */
  const idle =
    step === "slide" ||
    step === "dark" ||
    (step === "strip" && view.pick !== view.ideal) ||
    (step === "develop" && view.leak.phase !== "open" && !developReady(view));

  const hotspots: Hotspot[] =
    step === "strip"
      ? Array.from({ length: TESTS }, (_, i) => ({
          ...testSpot(i),
          id: `test-${i + 1}`,
          label: TEXT.tests[i],
          caption: TEXT.tests[i],
          pressed: i === view.pick,
          tab: false,
          onPress: () => pick(i),
        }))
      : step === "slide" || step === "develop"
        ? [{ ...TRAY, id: "tray", label: TEXT.tray, tab: false, onPress: tip }]
        : [];

  const name = { film: TEXT.filmName, strip: TEXT.stripName, expose: TEXT.exposeName, slide: TEXT.developName, develop: TEXT.developName, dark: TEXT.darkName, result: "" }[step];
  const how = { film: "", strip: TEXT.stripHow(DARKROOM_SUBJECTS[photo]), expose: TEXT.exposeHow, slide: TEXT.developHow, develop: TEXT.developHow, dark: TEXT.darkHow, result: "" }[step];
  const slowButton = { id: "slow", label: view.slow ? SHELL_TEXT.slowOn : SHELL_TEXT.slowOff, pressed: view.slow, onPress: toggleSlow };
  const teachButton = { id: "teach", label: SHELL_TEXT.replayGuide, onPress: teach };

  return (
    <GameShell
      meta={meta}
      stamped={stamped}
      chip={chip}
      step={step}
      stage={stage}
      stageLabel={result ? `${DARKROOM_PHOTO_NAMES[result.photo]} ${DARKROOM_VERDICTS[verdictKey(result)]}` : name}
      timed={lit || step === "slide" || step === "dark" || (step === "develop" && view.leak.at !== null)}
      isResult={() => stateRef.current.step === "result"}
      draw={draw}
      tick={(dt, clock) => {
        clockRef.current.now = clock;
        commit(tick(stateRef.current, dt));
      }}
      main={{
        label: failed ? TEXT.loadFailed : ready ? label : TEXT.loading,
        disabled: !failed && (!ready || idle),
        holding: lit,
        onPress,
        onRelease: () => commit(release(stateRef.current)),
        onCancel: () => commit(cancelHold(stateRef.current)),
      }}
      aux={
        step === "strip"
          ? [slowButton, teachButton]
          : step === "result"
            ? [{ id: "back", label: TEXT.back, onPress: onClose }, ...(result?.verdict === "bad" ? [teachButton] : [])]
            : []
      }
      hotspots={hotspots.map((spot) => ({ ...spot, x: spot.x + core.x, y: spot.y + core.y }))}
      guide={guide.view}
      onDir={(dir) => {
        if (dir === "up" || dir === "down") return false;
        const s = stateRef.current;
        if (s.step === "develop") tip();
        else if (dir === "left") pick((s.pick ?? TESTS) - 1);
        else pick((s.pick ?? -1) + 1);
      }}
      onClose={onClose}
    >
      {/* On a phone held sideways the arrow over the main button would cover Jai's words. */}
      {guide.view?.at === "main" && <div style={{ height: 30 }} />}
      {!result && !guide.view && (
        <>
          <p className={styles.how} style={{ textWrap: "balance" }}>
            <strong>{name}</strong> {how}
          </p>
          <p className={note?.good ? styles.noteGood : styles.note} aria-live="polite">
            {note?.text}
          </p>
        </>
      )}

      <div aria-live="polite">
        {result && (
          <GameResult
            title={guided ? (before.hung === 0 ? TEXT.firstDone : TEXT.guidedDone) : `${DARKROOM_VERDICTS[verdictKey(result)]} ${result.score} ${TEXT.score}`}
            lines={
              guided
                ? []
                : [
                    { id: "light", ok: result.exposure !== "bad", text: LINES.light + fair(result.exposure) },
                    ...(view.level >= FIRST.cat ? [{ id: "leak", ok: !result.leaked, text: LINES.leak }] : []),
                    { id: "dev", ok: result.developing !== "bad", text: LINES.dev + fair(result.developing) },
                  ]
            }
            note={!guided && !earned && result.verdict !== "bad" && start.best !== null && `${SHELL_TEXT.best} ${Math.max(before.score, result.score)}`}
            portrait={portrait}
            earned={earned ? meta.stampEarned : undefined}
          >
            {filled || gilded ? (
              <p>{gilded ? TEXT.allGold : TEXT.full}</p>
            ) : guided ? (
              <p>{TEXT.firstNext}</p>
            ) : (
              <p>{result.fault && result.verdict !== "perfect" ? DARKROOM_HINTS[result.fault] : DARKROOM_PRAISE}</p>
            )}
          </GameResult>
        )}
      </div>
    </GameShell>
  );
}

/** Says so when a ticked part only just passed, so the tick does not argue with the hint. */
const fair = (grade: Grade) => (grade === "pass" ? ` ${LINES.fair}` : "");

const verdictKey = ({ verdict, fault }: NonNullable<DarkroomState["result"]>) => (verdict === "bad" ? (fault ?? "over") : verdict);

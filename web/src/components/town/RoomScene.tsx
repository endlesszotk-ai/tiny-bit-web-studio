"use client";

/**
 * A walk-in room: the hero walks in through an iris, Jai (the host) welcomes
 * them in a text box, and the door at the bottom (or "กลับเมือง") leads back to
 * town. Each room supplies its own map, art and words through `RoomSpec`.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import town from "./TownScene.module.css";
import { PixelIcon } from "@/components/PixelIcon";
import styles from "./RoomScene.module.css";
import TouchControls, { type CombatStatus } from "./TouchControls";
import { drawsOnCpu } from "./cpuCanvas";
import {
  createFreeHero,
  heroTile,
  inputFromKeys,
  steerToward,
  stepFreeHero,
  WALK_CADENCE,
  type Dir8,
  type FreeHero,
} from "@/town/freeMove";
import { roomTap } from "@/town/roomTap";
import { isTap, onTouchPad, tapToTile, type TapPoint } from "@/town/tapAct";
import { IRIS_SECONDS, irisRadius } from "@/town/galleryMap";
import { drawIris } from "@/town/galleryRenderer";
import {
  pickRoomLine,
  roomChoices,
  roomSpeaker,
  roomTalkText,
  type RoomChoice,
  type RoomTalk,
  type RoomTalkConfig,
} from "@/town/roomTalk";
import {
  cameraFor,
  canvasPixelRatio,
  computePixelScale,
  padCameraBias,
  WALK_SPEED,
  type Dir,
} from "@/town/townLogic";
import { TOWN_TILE, type TilePoint } from "@/town/townMap";
import { drawActorOnly, labelUnitFor } from "@/town/townRenderer";
import { HERO_CHOICES, type SpriteSet } from "@/town/townCast";
import { isBlipUnit, townAudio, typeStops, unitDelay } from "@/town/townSound";
import { isShortcut, townKey } from "@/town/townKeys";
import type { TownArt } from "@/town/townArt";

export type RoomTarget =
  | { kind: "host" }
  | { kind: "game" }
  | { kind: "frame"; index: number }
  | { kind: "item"; id: string };

/** What a room draws each frame; the context is already on the camera. */
export interface RoomFrame {
  art: TownArt;
  background: HTMLCanvasElement;
  /** x, y in tile units. */
  hero: { x: number; y: number; facing: Dir8; moving: boolean; walkClock: number; sprite: SpriteSet };
  hostFacing: Dir8;
  /** What the hero is looking at, null while talking or in a transition. */
  target: RoomTarget | null;
  clock: number;
  reduced: boolean;
  labelFont: string | null;
  labelUnit: number;
}

export interface RoomSpec {
  /** The HUD badge. */
  title: string;
  ariaLabel: string;
  cols: number;
  rows: number;
  /** The hero walks in from this row to `entryTo` while the iris opens. */
  entryFromY: number;
  entryTo: { x: number; y: number };
  host: TilePoint;
  talk: RoomTalkConfig;
  hostSprite: SpriteSet;
  heroSprite: (heroIndex: number) => SpriteSet;
  isSolid(x: number, y: number): boolean;
  findTarget(hero: { x: number; y: number; facing: Dir8 }): RoomTarget | null;
  isAtExit(hero: { x: number; y: number }): boolean;
  prerender(art: TownArt): HTMLCanvasElement;
  draw(ctx: CanvasRenderingContext2D, frame: RoomFrame): void;
}

export interface RoomEntryProps {
  art: TownArt;
  heroIndex: number;
  labelFont: string | null;
  /** False while the list view shows: no keys, no frames. */
  active: boolean;
  /** The hero has left: show the town again. */
  onExit: () => void;
  /** The HUD's "อ่านแบบรายการ" button. */
  onShowList?: () => void;
}

export interface RoomSceneProps extends RoomEntryProps {
  /** Must be a stable reference. */
  room: RoomSpec;
  /** A window is over the room: it keeps drawing but takes no input. */
  paused?: boolean;
  /** Called on arrival; the intro or greeting then waits until `paused` has been and gone. */
  onArrive?: () => void;
  /** The intro has played before: after `onArrive`'s window one line greets instead, else nothing opens. */
  skipIntro?: boolean;
  /** Called when the arrival intro opens. */
  onIntro?: () => void;
  /** The text box's button that opens the room's window. */
  onOpen?: () => void;
  /** Start the room's mini-game, from the text box or its counter tiles. */
  onPlay?: () => void;
  /** The hero looked closer at a frame. */
  onFrame?: (index: number) => void;
  children?: ReactNode;
}

const KEY_DIR: Record<string, Dir> = {
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
};

const READY: CombatStatus = { attack: 1, dash: 1, dodge: 1, charge: 0 };
const getStatus = () => READY;
const noop = () => undefined;

type Phase = "in" | "play" | "out";

function isFormTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** The 4-way direction the host turns to look at the hero. */
function hostFacingToward(host: TilePoint, hero: { x: number; y: number }): Dir8 {
  const dx = hero.x - host.x;
  const dy = hero.y - host.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy < 0 ? "up" : "down";
}

export default function RoomScene({
  room,
  art,
  heroIndex,
  labelFont,
  active,
  paused = false,
  onExit,
  onShowList,
  onArrive,
  skipIntro = false,
  onIntro,
  onOpen,
  onPlay,
  onFrame,
  children,
}: RoomSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const padCoverRef = useRef(0);
  /** What the host is saying, null when the text box is closed. */
  const [talk, setTalk] = useState<RoomTalk | null>(null);
  const [shown, setShown] = useState(0);
  /** The choice button under the cursor. */
  const [cursor, setCursor] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const talkRef = useRef<RoomTalk | null>(null);
  const shownRef = useRef(0);
  const cursorRef = useRef(0);
  const lastLineRef = useRef<number | null>(null);
  /** The intro or greeting waits for the window opened on arrival to close. */
  const introPendingRef = useRef(false);
  const sawPausedRef = useRef(false);
  const reducedRef = useRef(false);
  const heroRef = useRef<FreeHero>(createFreeHero({ x: room.entryTo.x, y: room.entryFromY }, "up"));
  const phaseRef = useRef<Phase>("in");
  /** Seconds into the "in" or "out" iris. */
  const phaseTimeRef = useRef(0);
  const exitedRef = useRef(false);
  const heldRef = useRef<Dir[]>([]);
  const stickRef = useRef<{ x: number; y: number } | null>(null);
  const viewRef = useRef({ cam: { x: 0, y: 0 }, scale: 2, dpr: 1 });
  const pointerDownRef = useRef<TapPoint | null>(null);
  const tapWalkRef = useRef<{ path: TilePoint[]; facing: Dir; act: "use" | "exit" | null; stuck: number } | null>(null);
  const interactRef = useRef<() => void>(noop);
  const loopSyncRef = useRef<() => void>(noop);
  const activeRef = useRef(active);
  const pausedRef = useRef(paused);
  const heroIndexRef = useRef(heroIndex);
  const labelFontRef = useRef(labelFont);
  const onExitRef = useRef(onExit);
  const onArriveRef = useRef(onArrive);
  const skipIntroRef = useRef(skipIntro);
  const onIntroRef = useRef(onIntro);
  const onOpenRef = useRef(onOpen);
  const onPlayRef = useRef(onPlay);
  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    activeRef.current = active;
    pausedRef.current = paused;
    heroIndexRef.current = heroIndex;
    labelFontRef.current = labelFont;
    onExitRef.current = onExit;
    onArriveRef.current = onArrive;
    skipIntroRef.current = skipIntro;
    onIntroRef.current = onIntro;
    onOpenRef.current = onOpen;
    onPlayRef.current = onPlay;
    onFrameRef.current = onFrame;
    loopSyncRef.current();
  }, [active, paused, heroIndex, labelFont, onExit, onArrive, skipIntro, onIntro, onOpen, onPlay, onFrame]);

  // --------------------------------------------------------------- text box
  const showAll = useCallback((length: number) => {
    shownRef.current = length;
    setShown(length);
  }, []);

  const showTalk = useCallback(
    (next: RoomTalk | null) => {
      talkRef.current = next;
      setTalk(next);
      if (next?.kind === "line") lastLineRef.current = next.index;
      cursorRef.current = 0;
      setCursor(0);
      showAll(0);
      heldRef.current = [];
    },
    [showAll],
  );

  const showLine = useCallback(
    (greeting?: true) => {
      const index = pickRoomLine(room.talk.lines?.length ?? 0, lastLineRef.current, Math.random);
      showTalk({ kind: "line", index, greeting });
    },
    [room, showTalk],
  );

  /** The intro that greets a visitor on arrival. */
  const openIntro = useCallback(() => {
    showTalk({ kind: "intro", page: 0 });
    onIntroRef.current?.();
  }, [showTalk]);

  const closeDialog = useCallback(() => {
    if (pausedRef.current || talkRef.current === null) return;
    townAudio.play("close");
    showTalk(null);
  }, [showTalk]);

  const runChoice = useCallback(
    (id: RoomChoice["id"]) => {
      const current = talkRef.current;
      if (current === null) return;
      if (id === "next") {
        if (current.kind === "intro") showTalk({ kind: "intro", page: current.page + 1 });
      } else if (id === "more") showLine();
      else if (id === "close") closeDialog();
      else {
        showTalk(null);
        townAudio.play("menu");
        if (id === "play") onPlayRef.current?.();
        else onOpenRef.current?.();
      }
    },
    [closeDialog, showLine, showTalk],
  );

  /** A click on a choice: moving on or closing shows the whole text first. */
  const pressChoice = useCallback(
    (id: RoomChoice["id"]) => {
      const current = talkRef.current;
      if (current === null) return;
      const { length } = roomTalkText(room.talk, current);
      if (shownRef.current < length && (id === "next" || id === "close")) showAll(length);
      else runChoice(id);
    },
    [room, runChoice, showAll],
  );

  /** A click on the text: show all of it, then move on or close; it never opens a window. */
  const readOn = useCallback(() => {
    const current = talkRef.current;
    if (current === null) return;
    const { length } = roomTalkText(room.talk, current);
    if (shownRef.current < length) {
      showAll(length);
      return;
    }
    const [first] = roomChoices(room.talk, current);
    if (first.id === "next" || first.id === "close") runChoice(first.id);
  }, [room, runChoice, showAll]);

  const moveCursor = useCallback(
    (dir: Dir) => {
      const current = talkRef.current;
      if (current === null) return;
      const { length } = roomChoices(room.talk, current);
      const step = dir === "left" || dir === "up" ? -1 : 1;
      cursorRef.current = (cursorRef.current + step + length) % length;
      setCursor(cursorRef.current);
    },
    [room],
  );

  const interact = useCallback(() => {
    if (!activeRef.current || pausedRef.current || phaseRef.current !== "play") return;
    const current = talkRef.current;
    if (current !== null) {
      const { length } = roomTalkText(room.talk, current);
      if (shownRef.current < length) showAll(length);
      else runChoice(roomChoices(room.talk, current)[cursorRef.current].id);
      return;
    }
    const target = room.findTarget(heroRef.current);
    if (target?.kind === "host") {
      if (room.talk.hello) showTalk({ kind: "hello" });
      else if (room.talk.lines?.length) showLine();
      else showTalk({ kind: "intro", page: 0 });
    } else if (target?.kind === "item") {
      showTalk({ kind: "item", id: target.id });
    } else if (target?.kind === "game") {
      heldRef.current = [];
      townAudio.play("menu");
      onPlayRef.current?.();
    } else if (target?.kind === "frame") {
      heldRef.current = [];
      townAudio.play("menu");
      onFrameRef.current?.(target.index);
    }
  }, [room, runChoice, showAll, showLine, showTalk]);
  interactRef.current = interact;

  const handleTap = useCallback(
    (clientX: number, clientY: number) => {
      if (!activeRef.current || pausedRef.current || phaseRef.current !== "play") return;
      if (talkRef.current !== null) {
        closeDialog();
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas || onTouchPad(padRef.current, clientX, clientY)) return;
      const rect = canvas.getBoundingClientRect();
      const view = viewRef.current;
      const pt = tapToTile(clientX, clientY, rect, view.dpr, view.scale, view.cam);
      const tapped = { x: Math.floor(pt.x), y: Math.floor(pt.y) };
      const res = roomTap(room, heroRef.current, tapped);
      if (!res) return;
      tapWalkRef.current = { path: res.path, facing: res.facing, act: res.act, stuck: 0 };
    },
    [closeDialog, room],
  );

  const onCanvasPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    pointerDownRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  }, []);

  const onCanvasPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      if (!down) return;
      if (isTap(down, { x: e.clientX, y: e.clientY, t: performance.now() })) handleTap(e.clientX, e.clientY);
    },
    [handleTap],
  );

  const onCanvasPointerCancel = useCallback(() => {
    pointerDownRef.current = null;
  }, []);

  // A window over the room drops whatever is held; the pending intro or greeting opens once it has closed.
  useEffect(() => {
    if (paused) {
      heldRef.current = [];
      stickRef.current = null;
      if (introPendingRef.current) sawPausedRef.current = true;
    } else if (introPendingRef.current && sawPausedRef.current && phaseRef.current === "play") {
      introPendingRef.current = false;
      if (!skipIntroRef.current) openIntro();
      else if (room.talk.lines?.length) showLine(true);
    }
  }, [paused, room, openIntro, showLine]);

  // ------------------------------------------------------------ transitions
  const arrive = useCallback(() => {
    heroRef.current = createFreeHero(room.entryTo, "up");
    phaseRef.current = "play";
    if (onArriveRef.current) {
      introPendingRef.current = true;
      sawPausedRef.current = pausedRef.current;
      onArriveRef.current();
    } else if (!skipIntroRef.current) openIntro();
  }, [room, openIntro]);

  const leave = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    onExitRef.current();
  }, []);

  const startOut = useCallback(() => {
    if (phaseRef.current === "out") return;
    tapWalkRef.current = null;
    phaseRef.current = "out";
    phaseTimeRef.current = 0;
    showTalk(null);
    if (reducedRef.current) leave();
  }, [leave, showTalk]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    apply();
    if (mq.matches && phaseRef.current === "in") arrive();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [arrive]);

  // The canvas takes the keys on entry and after the text box or a window closes.
  const talking = talk !== null;
  useEffect(() => {
    if (active && !paused) canvasRef.current?.focus({ preventScroll: true });
  }, [active, paused, talking]);

  // Words type out as in the town: Jai's soft blips, the neutral one for things looked at.
  useEffect(() => {
    if (talk === null) return;
    const text = roomTalkText(room.talk, talk);
    const voice = talk.kind === "item" ? "neutral" : "jai";
    townAudio.play("open");
    if (reducedMotion) {
      showAll(text.length);
      const first = [...text].find(isBlipUnit);
      if (first) townAudio.blip(voice, first);
      return;
    }
    const stops = typeStops(text);
    showAll(0);
    let i = 0;
    let timer = 0;
    const next = () => {
      if (i >= stops.length || shownRef.current >= text.length) return;
      const unit = text.slice(i === 0 ? 0 : stops[i - 1], stops[i]);
      showAll(stops[i]);
      if (isBlipUnit(unit)) townAudio.blip(voice, unit);
      i += 1;
      timer = window.setTimeout(next, unitDelay(unit));
    };
    timer = window.setTimeout(next, 120);
    return () => window.clearTimeout(timer);
  }, [room, talk, reducedMotion, showAll]);

  // ------------------------------------------------------------------- input
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      // A window's Escape must not also close the text box that opens right after it.
      if (e.defaultPrevented) return;
      if (!activeRef.current || pausedRef.current || isFormTarget(e.target)) return;
      if (isShortcut(e)) {
        // Cmd+key never sends the key's keyup on macOS, so drop what is held.
        if (e.metaKey) heldRef.current = [];
        return;
      }
      const k = townKey(e);
      const onButton = e.target instanceof HTMLElement && ["BUTTON", "A"].includes(e.target.tagName);
      const dir = KEY_DIR[k];
      if (dir) {
        e.preventDefault();
        if (onButton) canvasRef.current?.focus({ preventScroll: true });
        if (talkRef.current === null) heldRef.current = [dir, ...heldRef.current.filter((d) => d !== dir)];
        else if (!e.repeat) moveCursor(dir);
        return;
      }
      if (k === "escape" || k === "x" || k === "b") {
        if (talkRef.current !== null) {
          e.preventDefault();
          closeDialog();
        }
        return;
      }
      if ((k === "enter" || k === " " || k === "z" || k === "e") && !(onButton && (k === "enter" || k === " "))) {
        e.preventDefault();
        if (!e.repeat) interact();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const dir = KEY_DIR[townKey(e)];
      if (dir) heldRef.current = heldRef.current.filter((d) => d !== dir);
    };
    const onBlur = () => {
      heldRef.current = [];
      stickRef.current = null;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [closeDialog, interact, moveCursor]);

  // A long press on the pad or the canvas must never open the browser's menus.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const targets = [padRef.current, canvasRef.current].filter((t): t is HTMLDivElement | HTMLCanvasElement => t !== null);
    for (const t of targets) {
      t.addEventListener("touchstart", stop, { passive: false });
      t.addEventListener("contextmenu", stop);
    }
    return () => {
      for (const t of targets) {
        t.removeEventListener("touchstart", stop);
        t.removeEventListener("contextmenu", stop);
      }
    };
  }, []);

  // How much of the screen bottom the touch pad covers, for the camera.
  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;
    const measure = () => {
      const rect = pad.getBoundingClientRect();
      padCoverRef.current = rect.height > 0 ? Math.max(0, window.innerHeight - rect.top) : 0;
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(pad);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // -------------------------------------------------------------------- loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const touchScreen = () => window.matchMedia("(any-pointer: coarse)").matches;
    const cpu = drawsOnCpu();
    const ctx = canvas.getContext("2d", { willReadFrequently: cpu });
    if (!ctx) return;
    const background = room.prerender(art);
    let raf = 0;
    let last = performance.now();
    let clock = 0;
    let scale = 2;
    let dpr = 1;
    let labelUnit = 1;
    let sized = false;
    let steps = 0;
    let lift = 0;

    const resize = () => {
      const cssW = window.innerWidth;
      const cssH = window.innerHeight;
      const ratio = canvasPixelRatio(cssW, cssH, window.devicePixelRatio, touchScreen());
      const devW = Math.round(cssW * ratio);
      const devH = Math.round(cssH * ratio);
      // Assigning canvas.width clears the picture, so skip no-op resize events.
      if (sized && ratio === dpr && canvas.width === devW && canvas.height === devH) return;
      sized = true;
      dpr = ratio;
      canvas.width = devW;
      canvas.height = devH;
      canvas.style.width = `${devW / dpr}px`;
      canvas.style.height = `${devH / dpr}px`;
      scale = computePixelScale(devW, devH, TOWN_TILE, undefined, Math.min(cssW, cssH));
      labelUnit = labelUnitFor(dpr, scale);
    };
    resize();
    window.addEventListener("resize", resize);

    const update = (dt: number) => {
      const h = heroRef.current;
      if (phaseRef.current === "in") {
        phaseTimeRef.current += dt;
        const p = Math.min(1, phaseTimeRef.current / IRIS_SECONDS);
        const y = room.entryFromY + (room.entryTo.y - room.entryFromY) * p;
        heroRef.current = { ...h, y, walkClock: h.walkClock + (Math.abs(y - h.y) * WALK_CADENCE) / WALK_SPEED };
        if (p >= 1) arrive();
        return;
      }
      if (phaseRef.current === "out") {
        phaseTimeRef.current += dt;
        // Walking out through the door carries on while the iris closes.
        if (room.isAtExit(h)) {
          heroRef.current = { ...h, facing: "down", walkClock: h.walkClock + dt * WALK_CADENCE };
        }
        if (phaseTimeRef.current >= IRIS_SECONDS) leave();
        return;
      }
      if (talkRef.current !== null || pausedRef.current) {
        tapWalkRef.current = null;
        heroRef.current = { ...h, vx: 0, vy: 0, walkClock: 0 };
        return;
      }
      const stick = stickRef.current;
      let input = stick && (stick.x !== 0 || stick.y !== 0) ? stick : inputFromKeys(heldRef.current);
      if (tapWalkRef.current && (input.x !== 0 || input.y !== 0)) tapWalkRef.current = null;
      const tw = tapWalkRef.current;
      if (tw) {
        while (tw.path.length && Math.hypot(tw.path[0].x - h.x, tw.path[0].y - h.y) < 0.05) {
          tw.path = tw.path.slice(1);
        }
        const next = tw.path[0];
        if (next) {
          input = steerToward(h, next.x, next.y);
        } else {
          const done = tw;
          tapWalkRef.current = null;
          heroRef.current = { ...h, facing: done.facing, vx: 0, vy: 0, walkClock: 0 };
          if (done.act === "use") interactRef.current();
          else if (done.act === "exit") startOut();
          return;
        }
      }
      const after = stepFreeHero(h, input, dt, room.isSolid);
      heroRef.current = after;
      if (tapWalkRef.current) {
        if (Math.hypot(after.x - h.x, after.y - h.y) < 0.001) {
          tapWalkRef.current.stuck += dt;
          if (tapWalkRef.current.stuck > 1) tapWalkRef.current = null;
        } else {
          tapWalkRef.current.stuck = 0;
        }
      }
      const from = heroTile(h);
      const to = heroTile(after);
      if (from.x !== to.x || from.y !== to.y) {
        steps += 1;
        if (steps % 2 === 0) townAudio.play("step");
      }
      if (input.y > 0 && room.isAtExit(after)) startOut();
    };

    const draw = () => {
      const h = heroRef.current;
      const phase = phaseRef.current;
      const viewW = canvas.width / scale;
      const viewH = canvas.height / scale;
      const cx = h.x * TOWN_TILE + TOWN_TILE / 2;
      const cy = h.y * TOWN_TILE + TOWN_TILE / 2;
      const cam = cameraFor(
        cx,
        cy + padCameraBias(padCoverRef.current, dpr, scale),
        viewW,
        viewH,
        room.cols * TOWN_TILE,
        room.rows * TOWN_TILE,
      );
      // The text box must not hide who is talking: the room slides up until both stand above it.
      const boxTop = dialogRef.current?.getBoundingClientRect().top;
      const feet = (Math.max(h.y, room.host.y + 1) + 1) * TOWN_TILE;
      const wanted = boxTop === undefined ? 0 : Math.max(0, feet + 4 - cam.y - (boxTop * dpr) / scale);
      lift = reducedRef.current || Math.abs(wanted - lift) < 1 ? wanted : lift + (wanted - lift) * 0.25;
      cam.y += Math.round(lift);
      viewRef.current = { cam: { x: cam.x, y: cam.y }, scale, dpr };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#120c14";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, -cam.x * scale, -cam.y * scale);
      room.draw(ctx, {
        art,
        background,
        hero: {
          x: h.x,
          y: h.y,
          facing: h.facing,
          moving: phase === "in" || (phase === "out" ? room.isAtExit(h) : Math.hypot(h.vx, h.vy) > 0.05),
          walkClock: h.walkClock,
          sprite: room.heroSprite(heroIndexRef.current),
        },
        // He turns to the hero only when he is the one talking.
        hostFacing:
          talkRef.current === null || talkRef.current.kind === "item" ? "down" : hostFacingToward(room.host, h),
        target: phase === "play" && talkRef.current === null ? room.findTarget(h) : null,
        clock,
        reduced: reducedRef.current,
        labelFont: labelFontRef.current,
        labelUnit,
      });
      if (phase !== "play" && !reducedRef.current) {
        const radius = irisRadius(phaseTimeRef.current, phase === "out", Math.hypot(viewW, viewH));
        drawIris(ctx, { x: cam.x, y: cam.y, w: viewW, h: viewH }, cx, cy, radius);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      clock += dt;
      update(dt);
      // A mini-game's window covers the whole room; drawing behind it took a weak device most of its frames.
      if (!document.querySelector("dialog[data-game]")) draw();
    };

    const sync = () => {
      if (document.hidden || !activeRef.current) {
        cancelAnimationFrame(raf);
        raf = 0;
        heldRef.current = [];
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", sync);
    loopSyncRef.current = sync;
    sync();
    return () => {
      loopSyncRef.current = noop;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [art, room, arrive, leave, startOut]);

  const onStick = useCallback((v: { x: number; y: number } | null) => {
    stickRef.current = pausedRef.current ? null : v;
  }, []);

  const onDir = useCallback(
    (dir: Dir | null) => {
      if (dir && activeRef.current && !pausedRef.current) moveCursor(dir);
    },
    [moveCursor],
  );

  const text = talk === null ? "" : roomTalkText(room.talk, talk);
  const typing = shown < text.length;
  const speaker = talk === null ? "" : roomSpeaker(room.talk, talk);

  return (
    <div className={`${town.root} ${styles.scene}`} onContextMenu={(e) => e.preventDefault()}>
      <canvas
        ref={canvasRef}
        className={town.canvas}
        tabIndex={0}
        role="img"
        aria-label={room.ariaLabel}
        onPointerDown={onCanvasPointerDown}
        onPointerUp={onCanvasPointerUp}
        onPointerCancel={onCanvasPointerCancel}
      />

      <div className={town.hud}>
        <span className={town.badge}>{room.title}</span>
        {onShowList && (
          <button type="button" className={`${town.homeLink} ${styles.hudButton}`} onClick={onShowList}>
            ดูพอร์ตแบบอ่านไว (HR)
          </button>
        )}
        <button type="button" className={`${town.homeLink} ${styles.hudButton}`} onClick={startOut}>
          กลับเมือง
        </button>
      </div>

      {talk !== null && (
        <div ref={dialogRef} className={`${town.dialog} ${styles.talk}`} role="dialog" aria-modal="false" aria-label={speaker}>
          {talk.kind !== "item" && (
            <div className={town.portrait} aria-hidden="true">
              <HostPortrait art={art} sprite={room.hostSprite} reduced={reducedMotion} />
            </div>
          )}
          <div className={town.dialogBody}>
            <div className={town.speakerRow}>
              <p className={town.speaker}>{speaker}</p>
              {talk.kind === "intro" && (
                <span className={town.pageNo}>
                  {talk.page + 1}/{room.talk.intro.length}
                </span>
              )}
              <button type="button" className={town.dialogClose} onClick={closeDialog} aria-label="ปิดกล่องข้อความ">
                <PixelIcon name="close" />
              </button>
            </div>
            <p className={town.text} aria-live="polite" onClick={readOn}>
              {text.slice(0, shown)}
              {typing && shown > 0 && <span className={town.caret}>▌</span>}
            </p>
            <div className={town.choices}>
              {roomChoices(room.talk, talk).map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  className={`${town.choice} ${i === cursor ? town.choiceActive : ""}`}
                  onClick={() => pressChoice(c.id)}
                >
                  {i === cursor ? "▶ " : ""}
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <TouchControls
        className={town.pad}
        rootRef={padRef}
        fighting={false}
        heroClass={(HERO_CHOICES[heroIndex] ?? HERO_CHOICES[0]).attack}
        onDir={onDir}
        onStick={onStick}
        onTap={handleTap}
        onA={interact}
        onBDown={closeDialog}
        onBUp={noop}
        onBCancel={noop}
        onDash={noop}
        onDodge={noop}
        getStatus={getStatus}
      />

      {children}

      <p className={town.credit}>
        <span className={town.creditFull}>Art by TheTogi (Starter Village) · Puny Characters by Shade (CC0) · Ninja Adventure by Pixel-boy and AAA (CC0)</span>
        <span className={town.creditShort}>Art: TheTogi · Shade (CC0) · Pixel-boy & AAA (CC0)</span>
      </p>
    </div>
  );
}

/** Jai for the text box: the room's standing sprite (with any steaming mug), enlarged 4x. */
export function HostPortrait({ art, sprite, reduced }: { art: TownArt; sprite: SpriteSet; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx) return;
    const start = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      drawActorOnly(ctx, art, sprite, "down", false, 0, 7, 1, (now - start) / 1000, reduced);
      // Only the steam moves; with reduced motion it is drawn once.
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(raf);
  }, [art, sprite, reduced]);
  return <canvas ref={ref} width={96} height={80} className={town.portraitCanvas} />;
}

/**
 * How every mini-game takes input and time: one main button that is held and
 * let go in pairs, directions, a pause, and a result that ignores a late tap.
 * No React and no DOM; components/town/games/GameShell.tsx feeds it events.
 */
import type { Dir } from "../townLogic.ts";
import { isShortcut, townKey } from "../townKeys.ts";
import { clamp } from "./kit.ts";

/** How long a result ignores the main button, so a late tap does not skip it. */
export const RESULT_GUARD_MS = 600;
/** The longest step of time a game sees, whatever the frame rate. */
export const MAX_DT = 0.05;
/** Smallest side of anything to tap, CSS px. */
export const MIN_TAP = 44;

export interface GameMain {
  label: string;
  disabled?: boolean;
  /** Held right now; a screen reader's click then lets go. */
  holding?: boolean;
  onPress: () => void;
  onRelease?: () => void;
  /** The hold was broken off by the system, not by the player; `onRelease` when missing. */
  onCancel?: () => void;
}

export interface GameAux {
  id: string;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** What the shell needs from a game; read afresh on every event. */
export interface ShellGame {
  /** The clock matters now: leaving the page pauses instead of losing time. */
  timed: boolean;
  /** Is the result showing? Read live, not from the last render. */
  isResult: () => boolean;
  main: GameMain;
  /** Buttons beside the main one; Q presses the first. */
  aux?: readonly GameAux[];
  /** Arrows and WASD; return false for a direction the game does not use. */
  onDir?: (dir: Dir, repeat: boolean) => boolean | void;
  /** Any other key ("r", "1"); return true when used. */
  onKey?: (key: string, repeat: boolean) => boolean | void;
  /** `clock` is the game's own time in seconds; it stands still while paused. */
  tick: (dt: number, clock: number) => void;
  onClose: () => void;
}

export interface ShellKey {
  key: string;
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** Focus is on a button other than the main one: Enter and Space are that button's. */
  onOtherButton: boolean;
}

const KEY_DIR: Readonly<Record<string, Dir>> = {
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
};

/** The key's name, the same on a Thai and an English layout. */
function shellKeyName(e: ShellKey): string {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  return digit ? digit[1] : townKey(e);
}

export interface Shell {
  isPaused: () => boolean;
  clock: () => number;
  /** The main button or a main key goes down; `by` names the finger or key. */
  press: (by: string) => void;
  release: (by: string) => void;
  /** A screen reader's click on the main button. */
  click: () => void;
  /** True when the key was used and the browser must leave it alone. */
  keyDown: (e: ShellKey) => boolean;
  keyUp: (code: string) => boolean;
  /** The window lost focus, the tab was hidden or the screen turned. */
  interrupt: () => void;
  /** `seconds` have passed since the last frame. */
  frame: (seconds: number) => void;
}

export function createShell(
  game: () => ShellGame,
  onPauseChange: () => void,
  now: () => number = () => performance.now(),
): Shell {
  let paused = false;
  let clock = 0;
  /** What holds the main button, and whether the game heard the press. */
  let hold: { by: string; heard: boolean } | null = null;
  let resultAt: number | null = null;

  const watchResult = () => {
    if (!game().isResult()) resultAt = null;
    else resultAt ??= now();
  };

  /** Hands the press to the game; false when it was not for the game. */
  const pressGame = (): boolean => {
    if (paused) {
      paused = false;
      onPauseChange();
      return false;
    }
    watchResult();
    if (game().main.disabled) return false;
    if (resultAt !== null && now() - resultAt < RESULT_GUARD_MS) return false;
    game().main.onPress();
    watchResult();
    return true;
  };

  const press = (by: string) => {
    // One hold at a time; the same key again means its key-up was lost.
    if (hold !== null && hold.by !== by) return;
    hold = { by, heard: false };
    hold.heard = pressGame();
  };

  const letGo = (cancelled: boolean) => {
    const heard = hold?.heard ?? false;
    hold = null;
    if (!heard) return;
    const { onRelease, onCancel } = game().main;
    (cancelled ? (onCancel ?? onRelease) : onRelease)?.();
    watchResult();
  };

  return {
    isPaused: () => paused,
    clock: () => clock,
    press,
    release: (by) => {
      if (hold?.by === by) letGo(false);
    },
    click: () => {
      if (!paused && game().main.holding) game().main.onRelease?.();
      else pressGame();
    },
    keyDown: (e) => {
      if (isShortcut(e)) return false;
      const key = shellKeyName(e);
      const activates = e.key === "Enter" || e.key === " ";
      if (activates && e.onOtherButton) return e.repeat;
      if (activates || key === "z" || key === "e") {
        if (!e.repeat) press(e.code);
        return true;
      }
      if (key === "x" || key === "b" || e.key === "Escape") {
        game().onClose();
        return true;
      }
      if (paused) return false;
      const dir = KEY_DIR[key];
      if (dir) return game().onDir !== undefined && game().onDir?.(dir, e.repeat) !== false;
      if (key === "q") {
        const first = game().aux?.[0];
        if (!first) return false;
        if (!e.repeat && !first.disabled) first.onPress();
        return true;
      }
      return game().onKey?.(key, e.repeat) === true;
    },
    keyUp: (code) => {
      if (hold?.by !== code) return false;
      letGo(false);
      return true;
    },
    interrupt: () => {
      letGo(true);
      if (paused || !game().timed || game().isResult()) return;
      paused = true;
      onPauseChange();
    },
    frame: (seconds) => {
      if (paused) return;
      const dt = clamp(seconds, 0, MAX_DT);
      clock += dt;
      game().tick(dt, clock);
      watchResult();
    },
  };
}

// ------------------------------------------------------------------ layout

export interface Size {
  w: number;
  h: number;
}

/** Whole device pixels per stage pixel, the most that fit in a box of CSS px. */
export function fitScale(box: Size, stage: Size, dpr: number): number {
  return Math.max(1, Math.floor(Math.min((box.w * dpr) / stage.w, (box.h * dpr) / stage.h)));
}

export interface StageRect extends Size {
  x: number;
  y: number;
}

/**
 * Where the button over a part of the picture goes, in CSS px from the stage's
 * corner: at least `min` a side, grown from its centre, kept on the stage.
 * `css` is CSS px per stage pixel.
 */
export function hotspotBox(spot: StageRect, stage: Size, css: number, min: number = MIN_TAP): StageRect {
  const side = (at: number, size: number, all: number) => {
    const length = Math.max(size * css, min);
    const start = (at + size / 2) * css - length / 2;
    return [clamp(start, 0, Math.max(0, all * css - length)), length] as const;
  };
  const [x, w] = side(spot.x, spot.w, stage.w);
  const [y, h] = side(spot.y, spot.h, stage.h);
  return { x, y, w, h };
}

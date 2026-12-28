/** The foundation every mini-game stands on: registry, shared helpers and the window's input, pause and layout rules. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { GALLERY_GAME, GALLERY_SPAWN, findGalleryTarget, reachableInGallery } from "../../town/galleryMap.ts";
import { clamp, ease, mulberry32, parseGameSeed, triangle } from "../../town/games/kit.ts";
import { GAMES, GAME_IDS, readyGame } from "../../town/games/registry.ts";
import {
  MAX_DT,
  MIN_TAP,
  RESULT_GUARD_MS,
  createShell,
  fitScale,
  hotspotBox,
  type ShellGame,
  type ShellKey,
} from "../../town/games/shell.ts";
import type { Note } from "../../town/townSound.ts";

const GAMES_DIR = new URL("../../town/games/", import.meta.url);

test("registry: seven games, one per room, each with its words and its own files", () => {
  assert.equal(GAME_IDS.length, 7);
  assert.equal(new Set(GAME_IDS.map((id) => GAMES[id].room)).size, 7);
  for (const id of GAME_IDS) {
    const { room, ready, ...meta } = GAMES[id];
    assert.equal(meta.id, id);
    for (const words of [meta.title, meta.playLabel, meta.playHint, meta.stampBar, meta.stampEarned]) assert.ok(words, id);
    assert.equal(readyGame(room)?.id ?? null, ready ? id : null);
    assert.ok(existsSync(new URL(`${id}/meta.ts`, GAMES_DIR)), id);
  }
  assert.ok(GAMES.coffee.ready);
});

test("game sounds are short and quiet: at most 0.4 s and 0.1 loud", async () => {
  for (const { name } of readdirSync(GAMES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const file = new URL(`${name}/sfx.ts`, GAMES_DIR);
    if (!existsSync(file)) continue;
    const { SFX }: { SFX: Record<string, readonly Note[]> } = await import(file.href);
    assert.ok(Object.keys(SFX).length > 0, `${name}/sfx.ts exports SFX`);
    for (const [sound, notes] of Object.entries(SFX)) {
      for (const n of notes) assert.ok(n.d <= 0.4 && n.g <= 0.1, `${name} ${sound}`);
    }
  }
});

test("kit: seeded dice repeat, the seed is read strictly, waves stay in 0..1", () => {
  const roll = (seed: number) => Array.from({ length: 50 }, mulberry32(seed));
  assert.deepEqual(roll(7), roll(7));
  assert.notDeepEqual(roll(7), roll(8));
  assert.ok(roll(7).every((n) => n >= 0 && n < 1));
  assert.equal(parseGameSeed("?gseed=123"), 123);
  assert.equal(parseGameSeed("?gseed=0"), 0);
  for (const search of ["", "?gseed=", "?gseed=-1", "?gseed=1.5", "?gseed=abc", "?gseed=12345678901"]) {
    assert.equal(parseGameSeed(search), null, search);
  }
  assert.deepEqual([0, 0.5, 1, 1.5, 2, -0.5].map((t) => triangle(t, 2)), [0, 0.5, 1, 0.5, 0, 0.5]);
  assert.deepEqual([-1, 0, 0.5, 1, 2].map(ease), [0, 0, 0.5, 1, 1]);
  assert.equal(clamp(5, 0, 3), 3);
});

test("gallery: the darkroom's door is within reach and does nothing until its game is ready", () => {
  const stand = { x: GALLERY_GAME.x, y: GALLERY_GAME.y + 1, facing: "up" } as const;
  assert.ok(reachableInGallery(GALLERY_SPAWN).has(`${stand.x},${stand.y}`));
  assert.deepEqual(findGalleryTarget(stand, true), { kind: "game" });
  assert.equal(findGalleryTarget(stand, false), null);
  for (const x of [8, 9, 11, 12]) assert.equal(findGalleryTarget({ ...stand, x }, true)?.kind, "frame", `tile ${x}`);
});

// ------------------------------------------------------------------ the window

const key = (code: string, more: Partial<ShellKey> = {}): ShellKey => ({
  key: code.startsWith("Key") ? code.slice(3).toLowerCase() : code === "Space" ? " " : code,
  code,
  repeat: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  onOtherButton: false,
  ...more,
});

/**
 * A tiny real game: hold the button for one to two seconds. Less or more loses;
 * the button on the result starts again.
 */
function testGame(start: Partial<ShellGame> = {}) {
  const log: string[] = [];
  const state = { held: 0, holding: false, result: null as "win" | "lose" | null, ms: 0, closed: 0 };
  const game: ShellGame = {
    timed: true,
    isResult: () => state.result !== null,
    main: {
      label: "hold",
      onPress: () => {
        log.push("press");
        if (state.result) Object.assign(state, { held: 0, result: null });
        else state.holding = true;
      },
      onRelease: () => {
        log.push("release");
        if (!state.holding) return;
        state.holding = false;
        state.result = state.held >= 1 && state.held <= 2 ? "win" : "lose";
      },
      onCancel: () => {
        log.push("cancel");
        Object.assign(state, { holding: false, held: 0 });
      },
    },
    aux: [{ id: "slow", label: "slow", onPress: () => log.push("aux") }],
    onDir: (dir) => {
      log.push(dir);
      return dir === "left" || dir === "right";
    },
    onKey: (name) => {
      log.push(name);
      return name === "1";
    },
    tick: (dt) => {
      if (state.holding) state.held += dt;
    },
    onClose: () => {
      state.closed += 1;
    },
    ...start,
  };
  const pauses: boolean[] = [];
  const shell = createShell(() => game, () => pauses.push(shell.isPaused()), () => state.ms);
  /** Seconds at 60 frames a second. */
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i += 1) {
      state.ms += 1000 / 60;
      shell.frame(1 / 60);
    }
  };
  return { shell, game, state, log, pauses, run };
}

test("a test game can be won, lost, restarted and closed, by finger and by key", () => {
  const byFinger = (g: ReturnType<typeof testGame>) => [() => g.shell.press("pointer 1"), () => g.shell.release("pointer 1")];
  const byKey = (g: ReturnType<typeof testGame>) => [() => g.shell.keyDown(key("Space")), () => g.shell.keyUp("Space")];
  for (const input of [byFinger, byKey]) {
    const g = testGame();
    const [down, up] = input(g);
    down();
    g.run(1.5);
    up();
    assert.equal(g.state.result, "win");
    // A late tap does not skip the result.
    down();
    up();
    assert.equal(g.state.result, "win");
    g.run(RESULT_GUARD_MS / 1000 + 0.05);
    down();
    assert.equal(g.state.result, null, "one press restarts");
    up();
    down();
    g.run(0.3);
    up();
    assert.equal(g.state.result, "lose");
    for (const code of ["KeyX", "KeyB", "Escape"]) assert.equal(g.shell.keyDown(key(code)), true);
    assert.equal(g.state.closed, 3);
  }
});

test("every press the game hears gets one release, from the finger or key that made it", () => {
  const g = testGame();
  g.shell.keyDown(key("Space"));
  g.shell.keyDown(key("Space", { repeat: true }));
  g.shell.press("pointer 1");
  assert.equal(g.shell.keyUp("KeyZ"), false);
  g.shell.release("pointer 1");
  assert.deepEqual(g.log, ["press"], "a second finger or key neither presses nor lets go");
  assert.equal(g.shell.keyUp("Space"), true);
  assert.equal(g.shell.keyUp("Space"), false);
  assert.deepEqual(g.log, ["press", "release"]);

  // A key-up lost to another window does not lock the button.
  const lost = testGame({ timed: false });
  lost.shell.keyDown(key("KeyZ"));
  lost.shell.keyDown(key("KeyZ"));
  assert.deepEqual(lost.log, ["press", "press"]);

  // A disabled button and a guarded result hear nothing, not even the release.
  const off = testGame();
  off.game.main.disabled = true;
  off.shell.press("pointer 1");
  off.shell.release("pointer 1");
  assert.deepEqual(off.log, []);
});

test("pause: leaving a timed game stops its clock, and the press that resumes is not a move", () => {
  const g = testGame();
  g.shell.press("pointer 1");
  g.run(0.5);
  g.shell.interrupt();
  assert.deepEqual(g.log, ["press", "cancel"], "the hold is taken back, not judged");
  const clock = g.shell.clock();
  g.run(5);
  assert.equal(g.shell.clock(), clock);
  g.shell.interrupt();
  assert.deepEqual(g.pauses, [true]);
  for (const code of ["ArrowLeft", "KeyQ", "Digit1"]) assert.equal(g.shell.keyDown(key(code)), false, code);
  g.shell.keyDown(key("Space"));
  g.shell.keyUp("Space");
  assert.deepEqual(g.pauses, [true, false]);
  assert.deepEqual(g.log, ["press", "cancel"]);
  g.run(0.1);
  assert.ok(g.shell.clock() > clock);
  // Closing works from the pause too.
  g.shell.interrupt();
  g.shell.keyDown(key("Escape"));
  assert.equal(g.state.closed, 1);
});

test("pause: an untimed step and a result are left alone; without onCancel the hold is let go", () => {
  const calm = testGame({ timed: false });
  calm.game.main.onCancel = undefined;
  calm.shell.press("pointer 1");
  calm.shell.interrupt();
  assert.deepEqual(calm.log, ["press", "release"]);
  assert.deepEqual(calm.pauses, []);

  const done = testGame();
  done.shell.press("pointer 1");
  done.run(1.5);
  done.shell.release("pointer 1");
  done.shell.interrupt();
  assert.deepEqual(done.pauses, []);
});

test("keys: directions, Q, other keys, shortcuts and buttons of their own", () => {
  const g = testGame();
  assert.equal(g.shell.keyDown(key("ArrowLeft")), true);
  assert.equal(g.shell.keyDown(key("KeyD")), true);
  assert.equal(g.shell.keyDown(key("ArrowUp")), false, "an unused direction stays with the browser");
  assert.equal(g.shell.keyDown(key("KeyQ")), true);
  assert.equal(g.shell.keyDown(key("Digit1")), true);
  assert.equal(g.shell.keyDown(key("KeyR")), false);
  assert.deepEqual(g.log, ["left", "right", "up", "aux", "1", "r"]);
  // A Thai layout: the physical key decides.
  assert.equal(g.shell.keyDown(key("KeyQ", { key: "ๆ" })), true);
  assert.equal(g.shell.keyDown(key("Digit1", { key: "ๅ" })), true);
  assert.deepEqual(g.log.slice(6), ["aux", "1"]);
  assert.equal(g.shell.keyDown(key("KeyD", { ctrlKey: true })), false);
  assert.equal(g.shell.keyDown(key("Enter", { onOtherButton: true })), false, "Enter is the focused button's");
  assert.equal(g.shell.keyDown(key("Enter", { onOtherButton: true, repeat: true })), true, "but does not repeat");
  assert.equal(g.log.length, 8);
});

test("a screen reader's click presses, then lets go", () => {
  const g = testGame();
  g.shell.click();
  g.game.main.holding = g.state.holding;
  g.run(1.2);
  g.shell.click();
  assert.deepEqual(g.log, ["press", "release"]);
  assert.equal(g.state.result, "win");
});

test("a long frame never makes time jump", () => {
  const g = testGame();
  g.shell.press("pointer 1");
  g.shell.frame(9);
  assert.equal(g.state.held, MAX_DT);
  g.shell.frame(-1);
  assert.equal(g.state.held, MAX_DT);
});

test("layout: the picture is scaled by whole device pixels and every hotspot is at least 44 px and on it", () => {
  const stage = { w: 160, h: 120 };
  assert.equal(fitScale({ w: 374, h: 430 }, stage, 1), 2);
  assert.equal(fitScale({ w: 374, h: 430 }, stage, 3), 7);
  assert.equal(fitScale({ w: 0, h: 0 }, stage, 2), 1);
  for (const css of [1, 7 / 3, 4]) {
    for (const spot of [
      { x: 0, y: 0, w: 4, h: 4 },
      { x: 156, y: 116, w: 4, h: 4 },
      { x: 70, y: 50, w: 20, h: 20 },
      { x: 0, y: 40, w: 160, h: 6 },
    ]) {
      const box = hotspotBox(spot, stage, css);
      const at = `${JSON.stringify(spot)} at ${css}`;
      assert.ok(box.w >= MIN_TAP && box.h >= MIN_TAP, at);
      assert.ok(box.w >= spot.w * css && box.h >= spot.h * css, at);
      assert.ok(box.x >= 0 && box.y >= 0, at);
      assert.ok(box.x + box.w <= stage.w * css + 1e-9 && box.y + box.h <= stage.h * css + 1e-9, at);
    }
  }
  assert.deepEqual(hotspotBox({ x: 10, y: 10, w: 20, h: 20 }, stage, 4), { x: 40, y: 40, w: 80, h: 80 });
  assert.equal(hotspotBox({ x: 10, y: 10, w: 10, h: 10 }, stage, 4, 40).w, 40);
});

test("the coffee game runs in the shared window; a game never opens a dialog of its own", () => {
  const dir = new URL("../../components/town/games/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith("Game.tsx"))) {
    assert.doesNotMatch(readFileSync(new URL(file, dir), "utf8"), /<dialog|requestAnimationFrame|showModal/, file);
  }
  assert.match(readFileSync(new URL("CoffeeGame.tsx", dir), "utf8"), /<GameShell/);
});

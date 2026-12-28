import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isShortcut, townKey } from "../../town/townKeys.ts";

const source = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");

test("town keys: QWERTY letters in either case", () => {
  assert.equal(townKey({ key: "w", code: "KeyW" }), "w");
  assert.equal(townKey({ key: "W", code: "KeyW" }), "w");
});

test("town keys: Thai layout falls back to the physical key", () => {
  const thai: Array<[string, string, string]> = [
    ["ไ", "KeyW", "w"],
    ["ฟ", "KeyA", "a"],
    ["ห", "KeyS", "s"],
    ["ก", "KeyD", "d"],
    ["ป", "KeyX", "x"],
    ["ิ", "KeyB", "b"],
    ["แ", "KeyC", "c"],
    ["ผ", "KeyZ", "z"],
    ["ำ", "KeyE", "e"],
    ['"', "KeyW", "w"], // Shift+W on Thai: Shift must still read as dash with W
  ];
  for (const [key, code, expected] of thai) assert.equal(townKey({ key, code }), expected);
});

test("town keys: a Latin letter keeps its own letter (AZERTY)", () => {
  assert.equal(townKey({ key: "z", code: "KeyW" }), "z");
});

test("town keys: non-letter keys use the lower-cased key", () => {
  assert.equal(townKey({ key: "ArrowUp", code: "ArrowUp" }), "arrowup");
  assert.equal(townKey({ key: " ", code: "Space" }), " ");
  assert.equal(townKey({ key: "Enter", code: "Enter" }), "enter");
  assert.equal(townKey({ key: "Shift", code: "" }), "shift");
});

test("town keys: Ctrl, Meta or Alt make a shortcut", () => {
  assert.equal(isShortcut({ ctrlKey: false, metaKey: false, altKey: false }), false);
  assert.equal(isShortcut({ ctrlKey: true, metaKey: false, altKey: false }), true);
  assert.equal(isShortcut({ ctrlKey: false, metaKey: true, altKey: false }), true);
  assert.equal(isShortcut({ ctrlKey: false, metaKey: false, altKey: true }), true);
});

test("town scene: key handlers use townKey, skip shortcuts and restart unpauses Jai", () => {
  assert.equal(source.split("townKey(e)").length - 1, 2);
  assert.ok(!source.includes("e.key.toLowerCase()"));
  const shortcut = source.indexOf("if (isShortcut(e))");
  assert.ok(shortcut > 0);
  assert.ok(shortcut < source.indexOf("pressDir(", shortcut));
  const restart = source.indexOf("const restartTown");
  const body = source.slice(restart, source.indexOf("}, [focusGame, setHero]);", restart));
  assert.match(body, /jaiRef\.current = \{ \.\.\.jaiRef\.current, paused: false, wait: 1\.5 \}/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { TOWN_PROPS, TOWN_SPAWN, isTownTileSolid, reachableFrom, TOWN_QUEST_BOARD } from "../../town/townMap.ts";
import { createWalker, findInteraction } from "../../town/townLogic.ts";
import {
  NOTICE_BOARD,
  questActive,
  questFrozen,
  questNext,
  type QuestPhase,
} from "../../town/bugHunt/questState.ts";

test("bug hunt: the trigger is the notice board prop in front of the coffee shop, not the quest board", () => {
  const prop = TOWN_PROPS.find((p) => p.kind === "notice-board");
  assert.deepEqual(prop && { x: prop.x, y: prop.y }, { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y });
  const from = { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y - 1 };
  assert.ok(!isTownTileSolid(from.x, from.y));
  assert.ok(reachableFrom(TOWN_SPAWN).has(`${from.x},${from.y}`));
  assert.equal(findInteraction(createWalker(from, "down"), [])?.kind, "notice-board");
  // Beside it, any facing reads it (Owner, 2026-12-24); two tiles away does not.
  assert.equal(findInteraction(createWalker(from, "up"), [])?.kind, "notice-board");
  assert.equal(findInteraction(createWalker({ x: from.x, y: from.y - 1 }, "up"), []), null);
  // The existing quest board beside the shop still opens the brief window.
  const q = TOWN_QUEST_BOARD;
  assert.equal(findInteraction(createWalker(q.approach, "up"), [])?.kind, "quest-board");
});

test("bug hunt: phases follow the spec and exit goes home from anywhere", () => {
  assert.equal(questNext("town", "open"), "offer");
  assert.equal(questNext("offer", "decline"), "town");
  assert.equal(questNext("offer", "accept"), "wave1");
  assert.equal(questNext("wave1", "advance"), "bossIntro");
  assert.equal(questNext("bossIntro", "advance"), "wave2");
  assert.equal(questNext("wave2", "win"), "victory");
  assert.equal(questNext("wave2", "lose"), "defeat");
  assert.equal(questNext("defeat", "retry"), "wave1");
  assert.equal(questNext("defeat", "retryBoss"), "defeat", "after a loss there is no short cut to the boss");
  assert.equal(questNext("victory", "retryBoss"), "bossIntro");
  assert.equal(questNext("wave1", "retryBoss"), "wave1");
  assert.equal(questNext("victory", "advance"), "town");
  const all: QuestPhase[] = ["town", "offer", "wave1", "bossIntro", "wave2", "victory", "defeat"];
  for (const p of all) assert.equal(questNext(p, "exit"), "town");
  // An event that does not fit changes nothing.
  assert.equal(questNext("town", "accept"), "town");
  assert.equal(questNext("offer", "win"), "offer");
  assert.equal(questNext("wave1", "retry"), "wave1");
});

test("bug hunt: the quest runs from accept until it ends (the whole town is the arena)", () => {
  assert.equal(questActive("town"), false);
  assert.equal(questActive("offer"), false);
  for (const p of ["wave1", "bossIntro", "wave2", "victory", "defeat"] as const) assert.equal(questActive(p), true);
});

test("bug hunt (review fix): the fight freezes while any dialog, window, badge or menu is open", () => {
  const none = { dialog: false, pageWindow: false, badge: false, menu: false, heroMenu: false, guide: false, cutscene: false, paused: false };
  assert.equal(questFrozen(none), false);
  for (const k of Object.keys(none) as (keyof typeof none)[]) {
    assert.equal(questFrozen({ ...none, [k]: true }), true, k);
  }
});

test("bug hunt: no arena frame or fountain bounds are left in the code", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../../", import.meta.url));
  assert.equal(existsSync(`${root}town/bugHunt/questFrame.ts`), false);
  const scene = readFileSync(`${root}components/town/TownScene.tsx`, "utf8");
  for (const gone of ["arenaLock", "arenaKeepOut", "drawArenaFrame", "inArena", "ARENA_START"]) {
    assert.ok(!scene.includes(gone), gone);
  }
});

import {
  CHARGE_SECONDS, DASH_COOLDOWN, DASH_IFRAMES, HEARTS_MAX, HIT_INVULN,
  canDash, chargeMove, chargeRatio, dashDistance, dashEnd, grantSafety, heartsLabel, isDefeated, newHearts,
  releaseKind, takeHit, heroRecoil, recoilSign,
} from "../../town/bugHunt/combat.ts";

test("bug hunt hero: hurt recoil is 2 px back to 0 in 0.1 s, none with reduced motion", () => {
  assert.equal(heroRecoil(0, false), 2);
  assert.ok(Math.abs(heroRecoil(0.05, false) - 1) < 1e-9);
  assert.equal(heroRecoil(0.1, false), 0);
  assert.equal(heroRecoil(-0.01, false), 0);
  assert.equal(heroRecoil(0, true), 0);
  assert.equal(recoilSign(5, 3, "up"), 1);
  assert.equal(recoilSign(3, 5, "up"), -1);
  assert.equal(recoilSign(4, 4, "left"), 1);
  assert.equal(recoilSign(4, 4, "right"), -1);
  assert.equal(recoilSign(4, 4, "up"), 0);
});

test("bug hunt dash: 0.7 s cooldown, 0.2 s safety, stops before a blocked tile", () => {
  assert.equal(canDash(5, null), true);
  assert.equal(canDash(5.5, 5), false);
  assert.equal(canDash(5 + DASH_COOLDOWN, 5), true);
  assert.equal(DASH_IFRAMES, 0.2);
  const wall = (x: number) => x === 14;
  assert.equal(dashDistance({ x: 10, y: 5 }, "right", (x) => wall(x)), 3);
  assert.equal(dashDistance({ x: 12, y: 5 }, "right", (x) => wall(x)), 1);
  assert.equal(dashDistance({ x: 13, y: 5 }, "right", (x) => wall(x)), 0);
});

test("bug hunt dash (review fix): a second tap mid-step dashes from the tile being entered", () => {
  const open = () => false;
  // Standing still: from the tile itself.
  assert.deepEqual(dashEnd({ x: 10, y: 5 }, null, "right", open), { x: 13, y: 5 });
  // Mid-step (walker.target set, as while a key is held): from the target, never lost.
  assert.deepEqual(dashEnd({ x: 10, y: 5 }, { x: 11, y: 5 }, "right", open), { x: 14, y: 5 });
  // A wall right ahead of the target: no dash (null), nothing to buffer.
  assert.equal(dashEnd({ x: 10, y: 5 }, { x: 11, y: 5 }, "right", (x) => x === 12), null);
  // Stops short of a wall further on.
  assert.deepEqual(dashEnd({ x: 10, y: 5 }, { x: 11, y: 5 }, "right", (x) => x === 13), { x: 12, y: 5 });
});

test("bug hunt charge: 2 s hold, shorter release is a normal attack", () => {
  assert.equal(releaseKind(CHARGE_SECONDS - 0.01), "attack");
  assert.equal(releaseKind(CHARGE_SECONDS), "charge");
  assert.equal(chargeRatio(1), 0.5);
  assert.equal(chargeRatio(9), 1);
  assert.equal(chargeRatio(-1), 0);
});

test("bug hunt charge moves: sword wave, fireball area, three arrows (open ground)", () => {
  const open = () => false;
  const from = { x: 16, y: 15 };
  const wave = chargeMove("warrior", from, "right", open);
  assert.equal(wave.kind, "wave");
  assert.deepEqual(wave.tiles.map((t) => t.x), [17, 18, 19, 20]);
  const blast = chargeMove("mage", from, "right", open);
  assert.equal(blast.kind, "blast");
  assert.equal(blast.tiles.length, 9);
  assert.ok(blast.tiles.some((t) => t.x === 19 && t.y === 15));
  const volley = chargeMove("archer", from, "up", open);
  assert.equal(volley.kind, "volley");
  assert.deepEqual(volley.lanes.map((l) => l.offset), [-1, 0, 1]);
  assert.equal(volley.tiles.length, 12);
  // A wall stops the wave.
  assert.equal(chargeMove("warrior", from, "right", (x) => x === 19).tiles.length, 2);
});

test("bug hunt hearts: 3 hearts, a hit gives 1 s of safety, dash safety blocks hits, 0 is defeat", () => {
  let h = newHearts();
  assert.equal(h.left, HEARTS_MAX);
  h = takeHit(h, 10);
  assert.equal(h.left, 2);
  assert.equal(takeHit(h, 10.5).left, 2);
  h = takeHit(h, 10 + HIT_INVULN);
  assert.equal(h.left, 1);
  assert.equal(takeHit(grantSafety(h, 20.2), 20.1).left, 1);
  h = takeHit(h, 30);
  assert.equal(isDefeated(h), true);
  assert.equal(takeHit(h, 40).left, 0);
  assert.equal(heartsLabel(newHearts()), "พลังชีวิต 3 จาก 3");
});

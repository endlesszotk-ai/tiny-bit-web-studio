import assert from "node:assert/strict";
import test from "node:test";
import { createFreeHero, dashStep } from "../../town/freeMove.ts";
import { attackTiles, diagonalBlocked } from "../../town/townAttack.ts";
import { dashEnd, recoilSign } from "../../town/bugHunt/combat.ts";
import { dodgeEnd } from "../../town/bugHunt/classKit.ts";
import { dashLane } from "../../town/bugHunt/jaiQuest.ts";
import { spriteFrame, type SpriteSet } from "../../town/townCast.ts";

const open = () => false;
const solidAt =
  (...cells: [number, number][]) =>
  (x: number, y: number) =>
    cells.some(([cx, cy]) => cx === x && cy === y);

test("attackTiles: diagonal line on open ground, range counts steps", () => {
  assert.deepEqual(attackTiles({ x: 5, y: 5 }, "down-right", 3, open), [
    { x: 6, y: 6 },
    { x: 7, y: 7 },
    { x: 8, y: 8 },
  ]);
  assert.deepEqual(attackTiles({ x: 5, y: 5 }, "up-left", 2, open), [
    { x: 4, y: 4 },
    { x: 3, y: 3 },
  ]);
});

test("attackTiles: corner rule needs both orthogonal neighbours solid", () => {
  const both = solidAt([6, 5], [5, 6]);
  assert.deepEqual(attackTiles({ x: 5, y: 5 }, "down-right", 3, both), []);
  const one = solidAt([6, 5]);
  assert.equal(attackTiles({ x: 5, y: 5 }, "down-right", 3, one).length, 3);
  assert.equal(diagonalBlocked({ x: 5, y: 5 }, { x: 1, y: 1 }, solidAt([6, 6])), true);
});

test("attackTiles: cardinal result unchanged", () => {
  assert.deepEqual(attackTiles({ x: 2, y: 2 }, "right", 3, solidAt([5, 2])), [
    { x: 3, y: 2 },
    { x: 4, y: 2 },
  ]);
  assert.deepEqual(attackTiles({ x: 2, y: 2 }, "up", 2, open), [
    { x: 2, y: 1 },
    { x: 2, y: 0 },
  ]);
});

test("dashEnd and dodgeEnd work on a diagonal", () => {
  assert.deepEqual(dashEnd({ x: 0, y: 0 }, null, "down-right", open), { x: 3, y: 3 });
  assert.deepEqual(dashEnd({ x: 0, y: 0 }, null, "down-right", solidAt([3, 3])), { x: 2, y: 2 });
  assert.equal(dashEnd({ x: 0, y: 0 }, null, "down-right", solidAt([1, 1])), null);
  assert.deepEqual(dodgeEnd({ x: 4, y: 4 }, null, "up-left", open), { x: 3, y: 3 });
  assert.deepEqual(dodgeEnd({ x: 4, y: 4 }, null, "up-left", solidAt([3, 3])), { x: 4, y: 4 });
});

test("recoilSign follows a diagonal facing on the same column", () => {
  assert.equal(recoilSign(3, 3, "up-left"), 1);
  assert.equal(recoilSign(3, 3, "down-right"), -1);
  assert.equal(recoilSign(3, 3, "up"), 0);
});

test("dashLane follows the diagonal", () => {
  assert.deepEqual(dashLane({ x: 2, y: 2 }, "down-left"), [
    { x: 1, y: 3 },
    { x: 0, y: 4 },
    { x: -1, y: 5 },
  ]);
});

test("spriteFrame: Puny diagonal rows and unchanged cardinal rows", () => {
  const puny: SpriteSet = { kind: "puny", sheet: "Warrior-Blue" };
  assert.equal(spriteFrame(puny, "up-left", false, 0).sy, 5 * 32);
  assert.equal(spriteFrame(puny, "down", false, 0).sy, 0);
  assert.equal(spriteFrame(puny, "right", false, 0).sy, 64);
  assert.equal(spriteFrame(puny, "up", false, 0).sy, 128);
  assert.equal(spriteFrame(puny, "left", false, 0).sy, 192);
});

test("spriteFrame: a cat facing diagonally uses the 4-way image", () => {
  const cat: SpriteSet = { kind: "cat", coat: "ginger" };
  assert.equal(spriteFrame(cat, "down-right", true, 0).image, spriteFrame(cat, "down", true, 0).image);
});

test("dashStep travels exactly `left` on open ground and keeps facing", () => {
  let hero = createFreeHero({ x: 5, y: 5 }, "left");
  let left = 3;
  let done = false;
  for (let i = 0; i < 20 && !done; i += 1) {
    ({ hero, left, done } = dashStep(hero, "down-right", 18, left, 1 / 30, open));
  }
  assert.equal(done, true);
  assert.ok(Math.abs(left) < 1e-6);
  assert.ok(Math.abs(Math.hypot(hero.x - 5, hero.y - 5) - 3) < 1e-6);
  assert.equal(hero.facing, "left");
  assert.equal(hero.vx, 0);
  assert.equal(hero.vy, 0);
});

test("dashStep mid-dash velocity and stop flush at a wall", () => {
  const wall = solidAt(...Array.from({ length: 11 }, (_, y): [number, number] => [3, y - 5]));
  let hero = createFreeHero({ x: 0, y: 0 }, "right");
  let left = 5;
  const first = dashStep(hero, "right", 18, left, 1 / 60, wall);
  assert.equal(first.done, false);
  assert.equal(first.hero.vx, 18);
  hero = first.hero;
  left = first.left;
  let done = false;
  for (let i = 0; i < 30 && !done; i += 1) {
    ({ hero, left, done } = dashStep(hero, "right", 18, left, 1 / 60, wall));
  }
  assert.equal(done, true);
  assert.ok(left > 0);
  assert.ok(hero.x < 2.2 && hero.x > 2.19);
  assert.equal(hero.facing, "right");
  assert.equal(hero.vx, 0);
});

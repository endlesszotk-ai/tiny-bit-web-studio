import assert from "node:assert/strict";
import { test } from "node:test";
import { followHero } from "../../town/catFollow.ts";
import { createWalker, makeBlocked } from "../../town/townLogic.ts";
import { TOWN_BUILDINGS, doorApproach } from "../../town/townMap.ts";

const run = (from: { x: number; y: number }, hero: { x: number; y: number }, seconds: number) => {
  let cat = createWalker(from, "down");
  const blocked = makeBlocked([hero]);
  for (let t = 0; t < seconds; t += 1 / 60) {
    cat = followHero(cat, hero, 1 / 60, blocked);
    assert.ok(!blocked(cat.tile.x, cat.tile.y) || (cat.tile.x === from.x && cat.tile.y === from.y), "never on the hero or in a wall");
  }
  return Math.abs(cat.tile.x - hero.x) + Math.abs(cat.tile.y - hero.y);
};

test("the cat reaches the hero at every door and stops one tile away", () => {
  for (const b of TOWN_BUILDINGS) assert.equal(run({ x: 13, y: 19 }, doorApproach(b), 8), 1, b.id);
});

test("the cat steps aside when the hero walks onto it", () => {
  assert.equal(run({ x: 16, y: 17 }, { x: 16, y: 17 }, 1), 1);
});

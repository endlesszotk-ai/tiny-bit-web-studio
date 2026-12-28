import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FLOWER_SPOTS,
  INVITE_SPOTS,
  NEW_QUEST,
  QUEST_IDS,
  acceptQuest,
  finishQuest,
  landQuestFish,
  lightLanterns,
  pickFlower,
  takeInvite,
  type QuestSave,
} from "../../town/lanternQuest.ts";
import { activeLures, flowerLureAt } from "../../town/questLures.ts";
import { TOWN_BUILDINGS, TOWN_FLOWER_CART, TOWN_GROUND, TOWN_TILE } from "../../town/townMap.ts";

function finishOne(q: QuestSave, id: "flowers" | "invites" | "fish"): QuestSave {
  let s = acceptQuest(q, id);
  if (id === "flowers") for (const spot of FLOWER_SPOTS) s = pickFlower(s, spot);
  else if (id === "invites") for (const spot of INVITE_SPOTS) s = takeInvite(s, spot);
  else for (let i = 0; i < 3; i += 1) s = landQuestFish(s);
  return finishQuest(s, id);
}

test("questLures: activeLures truth table over new, active, done and lit", () => {
  assert.deepEqual(activeLures(NEW_QUEST), { flower: true, paws: true, bobber: true });

  assert.deepEqual(activeLures(acceptQuest(NEW_QUEST, "flowers")), { flower: false, paws: true, bobber: true });
  assert.deepEqual(activeLures(acceptQuest(NEW_QUEST, "invites")), { flower: true, paws: false, bobber: true });
  assert.deepEqual(activeLures(acceptQuest(NEW_QUEST, "fish")), { flower: true, paws: true, bobber: false });

  const fDone = finishOne(NEW_QUEST, "flowers");
  assert.deepEqual(activeLures(fDone), { flower: false, paws: true, bobber: true });
  const iDone = finishOne(NEW_QUEST, "invites");
  assert.deepEqual(activeLures(iDone), { flower: true, paws: false, bobber: true });
  const bDone = finishOne(NEW_QUEST, "fish");
  assert.deepEqual(activeLures(bDone), { flower: true, paws: true, bobber: false });

  let allDone = NEW_QUEST;
  for (const id of QUEST_IDS) allDone = finishOne(allDone, id);
  assert.deepEqual(activeLures(allDone), { flower: false, paws: false, bobber: false });
  assert.deepEqual(activeLures(lightLanterns(allDone)), { flower: false, paws: false, bobber: false });
});

test("questLures: flower path is continuous over two loops, hides, sorts behind cart, and avoids water/buildings", () => {
  const dt = 1 / 30;
  const cartBase = (TOWN_FLOWER_CART.y + 1) * TOWN_TILE - 1;
  let sawNull = false;
  let sawVisible = false;
  let prev: { x: number; y: number } | null = null;

  for (let t = 0; t <= 14; t += dt) {
    const pose = flowerLureAt(t, false);
    if (pose === null) {
      sawNull = true;
      prev = null;
      continue;
    }
    sawVisible = true;
    const tx = Math.floor(pose.x);
    const ty = Math.floor(pose.y);
    assert.notEqual(TOWN_GROUND[ty]?.[tx], "water", `flower over water at ${pose.x},${pose.y}`);
    for (const b of TOWN_BUILDINGS) {
      const inB: boolean = pose.x >= b.x && pose.x < b.x + b.w && pose.y >= b.y + 1 && pose.y < b.y + b.h;
      assert.equal(inB, false, `flower inside building ${b.id} at ${pose.x},${pose.y}`);
    }
    const feetY = (pose.y + 1) * TOWN_TILE;
    assert.ok(feetY < cartBase, `flower feet ${feetY} must sort behind cart base ${cartBase}`);
    if (prev) {
      const step = Math.hypot(pose.x - prev.x, pose.y - prev.y);
      assert.ok(step <= 0.35, `flower jumped ${step} tiles at t=${t}`);
    }
    prev = pose;
  }

  assert.equal(sawNull, true);
  assert.equal(sawVisible, true);

  const reducedA = flowerLureAt(0, true);
  const reducedB = flowerLureAt(5.2, true);
  assert.ok(reducedA);
  assert.deepEqual(reducedA, reducedB);
  assert.equal(reducedA.hopping, false);
});

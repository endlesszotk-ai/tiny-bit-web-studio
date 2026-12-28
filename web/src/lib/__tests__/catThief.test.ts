import assert from "node:assert/strict";
import { test } from "node:test";
import { BOLT_SECONDS, lurePaws, newThief, pawTrail, peekLevel, stepThief } from "../../town/catThief.ts";
import { createFreeHero, steerToward, stepFreeHero } from "../../town/freeMove.ts";
import {
  NEW_QUEST,
  acceptQuest,
  finishQuest,
  landQuestFish,
  lightLanterns,
  pickFlower,
  takeInvite,
  type QuestSave,
} from "../../town/lanternQuest.ts";
import { PAW_ANCHORS, RUN_ZONES } from "../../town/townAnchors.ts";
import { isTownTileSolid } from "../../town/townMap.ts";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finishOne(q: QuestSave, id: "flowers" | "invites" | "fish"): QuestSave {
  let next = acceptQuest(q, id);
  if (id === "flowers") {
    next = pickFlower(pickFlower(pickFlower(next, "west"), "east"), "south");
  } else if (id === "invites") {
    next = takeInvite(takeInvite(takeInvite(next, "bush"), "crate"), "bag");
  } else {
    next = landQuestFish(landQuestFish(landQuestFish(next)));
  }
  return finishQuest(next, id);
}

test("catThief: pawTrail is non-empty and never crosses solid tiles on all 3 legs", () => {
  let q = acceptQuest(NEW_QUEST, "invites");
  for (const expectedSpot of ["bush", "crate", "bag"] as const) {
    const trail = pawTrail(q);
    assert.ok(trail.length > 0, `empty trail for ${expectedSpot}`);
    for (const step of trail) {
      assert.equal(isTownTileSolid(step.x, step.y), false, `trail hits solid at ${step.x},${step.y}`);
    }
    const last = trail[trail.length - 1];
    assert.deepEqual({ x: last.x, y: last.y }, PAW_ANCHORS[expectedSpot]);
    q = takeInvite(q, expectedSpot);
  }
  assert.deepEqual(pawTrail(q), []);
  assert.deepEqual(pawTrail(NEW_QUEST), []);
});

test("catThief: lurePaws shows 4 steps only when invites is new and not lit", () => {
  const lure = lurePaws(NEW_QUEST);
  assert.equal(lure.length, 4);
  const active = acceptQuest(NEW_QUEST, "invites");
  assert.deepEqual(lurePaws(active), []);
  assert.deepEqual(lure, pawTrail(active).slice(0, 4));

  const done = finishOne(NEW_QUEST, "invites");
  assert.deepEqual(lurePaws(done), []);
  const lit = lightLanterns(finishOne(finishOne(done, "flowers"), "fish"));
  assert.deepEqual(lurePaws(lit), []);
});

test("catThief: cannot skip spots and collects all 3 invites in order", () => {
  const rand = mulberry32(1);
  let q = acceptQuest(NEW_QUEST, "invites");
  let thief = newThief(q);

  // Walking near crate or bag while next is bush does nothing.
  for (const skip of [PAW_ANCHORS.crate, PAW_ANCHORS.bag]) {
    const res = stepThief(
      thief,
      q,
      { x: skip.x, y: skip.y, facing: "down", moving: false },
      0.05,
      isTownTileSolid,
      rand,
    );
    assert.equal(res.take, null);
    assert.equal(res.event, null);
  }

  // Trigger bush
  const r1 = stepThief(
    thief,
    q,
    { x: PAW_ANCHORS.bush.x, y: PAW_ANCHORS.bush.y, facing: "down", moving: false },
    0.05,
    isTownTileSolid,
    rand,
  );
  assert.equal(r1.take, "bush");
  assert.equal(r1.event, "pop");
  assert.equal(r1.state.kind, "bolt");
  q = takeInvite(q, "bush");
  thief = r1.state;

  // Finish bolt animation (1.4s)
  for (let i = 0; i < 20; i += 1) {
    thief = stepThief(
      thief,
      q,
      { x: PAW_ANCHORS.bush.x, y: PAW_ANCHORS.bush.y, facing: "down", moving: false },
      BOLT_SECONDS / 20 + 0.01,
      isTownTileSolid,
      rand,
    ).state;
  }
  assert.deepEqual(thief, { kind: "hide", spot: "crate" });

  // Trigger crate
  const r2 = stepThief(
    thief,
    q,
    { x: PAW_ANCHORS.crate.x, y: PAW_ANCHORS.crate.y, facing: "down", moving: false },
    0.05,
    isTownTileSolid,
    rand,
  );
  assert.equal(r2.take, "crate");
  assert.equal(r2.event, "pop");
  q = takeInvite(q, "crate");
  thief = r2.state;

  // Finish bolt
  for (let i = 0; i < 20; i += 1) {
    thief = stepThief(
      thief,
      q,
      { x: PAW_ANCHORS.crate.x, y: PAW_ANCHORS.crate.y, facing: "down", moving: false },
      BOLT_SECONDS / 20 + 0.01,
      isTownTileSolid,
      rand,
    ).state;
  }
  assert.deepEqual(thief, { kind: "hide", spot: "bag" });

  // Approach bag -> starts chase
  const r3 = stepThief(
    thief,
    q,
    { x: PAW_ANCHORS.bag.x - 2, y: PAW_ANCHORS.bag.y, facing: "right", moving: true },
    0.05,
    isTownTileSolid,
    rand,
  );
  assert.equal(r3.take, null);
  assert.equal(r3.event, "pop");
  assert.equal(r3.state.kind, "chase");
});

test("catThief: bot catches bag chase within 30s across 20 seeds", () => {
  const dt = 1 / 60;
  const q = takeInvite(takeInvite(acceptQuest(NEW_QUEST, "invites"), "bush"), "crate");

  for (let seed = 1; seed <= 20; seed += 1) {
    const rand = mulberry32(seed);
    let thief = newThief(q);
    let hero = createFreeHero({ x: 21, y: 26 }, "right");
    let t = 0;
    let caught = false;
    while (t < 30) {
      const target = thief.kind === "chase" ? { x: thief.x, y: thief.y } : PAW_ANCHORS.bag;
      const input = steerToward(hero, target.x, target.y);
      hero = stepFreeHero(hero, input, dt, isTownTileSolid);
      const res = stepThief(
        thief,
        q,
        { x: hero.x, y: hero.y, facing: hero.facing, moving: Math.hypot(hero.vx, hero.vy) > 0.05 },
        dt,
        isTownTileSolid,
        rand,
      );
      thief = res.state;
      if (thief.kind === "chase") {
        assert.ok(
          thief.x >= RUN_ZONES.thief.x0 - 1e-6 &&
            thief.x <= RUN_ZONES.thief.x1 + 1e-6 &&
            thief.y >= RUN_ZONES.thief.y0 - 1e-6 &&
            thief.y <= RUN_ZONES.thief.y1 + 1e-6,
          `thief left zone on seed ${seed}`,
        );
        assert.equal(isTownTileSolid(Math.round(thief.x), Math.round(thief.y)), false);
      }
      t += dt;
      if (res.take === "bag" && res.event === "caught") {
        caught = true;
        break;
      }
    }
    assert.equal(caught, true, `thief not caught on seed ${seed}`);
  }
});

test("catThief: peekLevel for every count, order, active invites and lit", () => {
  assert.equal(peekLevel(NEW_QUEST), 0);
  assert.equal(peekLevel(acceptQuest(NEW_QUEST, "invites")), null);

  const orders: ("flowers" | "invites" | "fish")[][] = [
    ["flowers", "fish", "invites"],
    ["fish", "flowers", "invites"],
    ["invites", "flowers", "fish"],
    ["flowers", "invites", "fish"],
    ["fish", "invites", "flowers"],
    ["invites", "fish", "flowers"],
  ];

  for (const order of orders) {
    let q = NEW_QUEST;
    assert.equal(peekLevel(q), 0);
    q = finishOne(q, order[0]);
    assert.equal(peekLevel(q), 1);
    q = finishOne(q, order[1]);
    assert.equal(peekLevel(q), 2);
    q = finishOne(q, order[2]);
    assert.equal(peekLevel(q), 3);
    assert.equal(peekLevel(lightLanterns(q)), null);
  }
});

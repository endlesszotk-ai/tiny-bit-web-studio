import assert from "node:assert/strict";
import { test } from "node:test";
import { createFreeHero, steerToward, stepFreeHero } from "../../town/freeMove.ts";
import { CATCH_DIST, isShaking, newRunaways, stepRunaways } from "../../town/runaway.ts";
import { FAKER_PATCH, FLOWER_ANCHORS, RUN_ZONES } from "../../town/townAnchors.ts";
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

function insideZone(x: number, y: number, z: { x0: number; y0: number; x1: number; y1: number }): boolean {
  return x >= z.x0 - 1e-6 && x <= z.x1 + 1e-6 && y >= z.y0 - 1e-6 && y <= z.y1 + 1e-6;
}

test("runaway: shy bot catches west within 0.8..25s across 20 seeds", () => {
  const dt = 1 / 60;
  for (let seed = 1; seed <= 20; seed += 1) {
    const rand = mulberry32(seed);
    let state = newRunaways(rand);
    let hero = createFreeHero({ x: 12, y: 18 }, "left");
    let t = 0;
    let caught = false;
    while (t < 25) {
      const input = steerToward(hero, state.west.x, state.west.y);
      hero = stepFreeHero(hero, input, dt, isTownTileSolid);
      const res = stepRunaways(
        state,
        ["west"],
        { x: hero.x, y: hero.y, facing: hero.facing, moving: Math.hypot(hero.vx, hero.vy) > 0.05 },
        dt,
        isTownTileSolid,
        rand,
        false,
      );
      state = res.state;
      assert.equal(insideZone(state.west.x, state.west.y, RUN_ZONES.west), true, `shy left zone on seed ${seed}`);
      assert.equal(isTownTileSolid(Math.round(state.west.x), Math.round(state.west.y)), false, `shy on solid tile`);
      t += dt;
      if (res.caught === "west") {
        caught = true;
        break;
      }
    }
    assert.equal(caught, true, `shy not caught on seed ${seed}`);
    assert.ok(t >= 0.8 && t <= 25, `shy caught in ${t.toFixed(2)}s on seed ${seed}`);
  }
});

test("runaway: clingy cannot be caught while following, bot catches within 12s by turning", () => {
  const dt = 1 / 60;
  const rand = mulberry32(42);
  let state = newRunaways(rand);
  let hero = createFreeHero({ x: 18, y: 25 }, "right");
  let t = 0;
  let caught = false;

  // Walk away to the east so clingy follows behind the hero's back.
  while (t < 1.5) {
    hero = stepFreeHero(hero, { x: 1, y: 0 }, dt, isTownTileSolid);
    const res = stepRunaways(
      state,
      ["south"],
      { x: hero.x, y: hero.y, facing: hero.facing, moving: true },
      dt,
      isTownTileSolid,
      rand,
      false,
    );
    state = res.state;
    assert.equal(res.caught, null, "clingy must not be caught while following");
    assert.equal(insideZone(state.south.x, state.south.y, RUN_ZONES.south), true);
    t += dt;
  }

  // Turn around and walk toward clingy to catch it while looking.
  while (t < 12) {
    const input = steerToward(hero, state.south.x, state.south.y);
    hero = stepFreeHero(hero, input, dt, isTownTileSolid);
    const res = stepRunaways(
      state,
      ["south"],
      { x: hero.x, y: hero.y, facing: hero.facing, moving: Math.hypot(hero.vx, hero.vy) > 0.05 },
      dt,
      isTownTileSolid,
      rand,
      false,
    );
    state = res.state;
    assert.equal(insideZone(state.south.x, state.south.y, RUN_ZONES.south), true);
    assert.equal(isTownTileSolid(Math.round(state.south.x), Math.round(state.south.y)), false);
    t += dt;
    if (res.caught === "south") {
      caught = true;
      break;
    }
  }
  assert.equal(caught, true, "clingy not caught within 12s");
});

test("runaway: walking straight at clingy is slower than walking away and turning", () => {
  const dt = 1 / 60;
  const run = (seed: number, trick: boolean): number => {
    const rand = mulberry32(seed);
    let state = newRunaways(rand);
    let hero = createFreeHero({ x: 24, y: 20 }, "down");
    for (let t = 0; t < 40; t += dt) {
      const s = state.south;
      const near = Math.hypot(hero.x - s.x, hero.y - s.y);
      const away = trick && s.started && s.mode !== "freeze" && near > 1.3;
      const input = away ? { x: Math.sign(hero.x - s.x) || 1, y: 0 } : steerToward(hero, s.x, s.y);
      hero = stepFreeHero(hero, input, dt, isTownTileSolid);
      const view = { x: hero.x, y: hero.y, facing: hero.facing, moving: true };
      const res = stepRunaways(state, ["south"], view, dt, isTownTileSolid, rand, false);
      state = res.state;
      if (res.caught === "south") return t;
    }
    return 40;
  };
  let straight = 0;
  let trick = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    straight += run(seed, false) / 20;
    trick += run(seed, true) / 20;
  }
  assert.ok(trick < 15, `trick took ${trick.toFixed(1)}s`);
  assert.ok(straight > trick + 2, `straight ${straight.toFixed(1)}s, trick ${trick.toFixed(1)}s`);
});

test("runaway: faker smart bot catches shaking real flower, random bot finishes within 60s", () => {
  const dt = 1 / 60;
  // Smart bot
  {
    const rand = mulberry32(7);
    let state = newRunaways(rand);
    let hero = createFreeHero({ x: 33, y: 24 }, "down");
    let t = 0;
    let sawShake = false;
    let caught = false;
    let wrongs = 0;
    while (t < 20) {
      if (isShaking(state)) sawShake = true;
      const target = sawShake ? { x: state.east.x, y: state.east.y } : { x: 33, y: 24 };
      const input = steerToward(hero, target.x, target.y);
      hero = stepFreeHero(hero, input, dt, isTownTileSolid);
      const res = stepRunaways(
        state,
        ["east"],
        { x: hero.x, y: hero.y, facing: hero.facing, moving: Math.hypot(hero.vx, hero.vy) > 0.05 },
        dt,
        isTownTileSolid,
        rand,
        false,
      );
      state = res.state;
      if (res.event === "wrong") wrongs += 1;
      t += dt;
      if (res.caught === "east") {
        caught = true;
        break;
      }
    }
    assert.equal(sawShake, true);
    assert.equal(caught, true);
    assert.equal(wrongs, 0);
  }

  // Random bot cycling patch spots
  {
    const rand = mulberry32(99);
    let state = newRunaways(rand);
    let hero = createFreeHero({ x: 33, y: 24 }, "down");
    let targetIdx = 0;
    let t = 0;
    let caught = false;
    while (t < 60) {
      const target = FAKER_PATCH[targetIdx];
      if (Math.hypot(hero.x - target.x, hero.y - target.y) <= CATCH_DIST * 0.8) {
        targetIdx = (targetIdx + 1) % FAKER_PATCH.length;
      }
      const next = FAKER_PATCH[targetIdx];
      const input = steerToward(hero, next.x, next.y);
      hero = stepFreeHero(hero, input, dt, isTownTileSolid);
      const res = stepRunaways(
        state,
        ["east"],
        { x: hero.x, y: hero.y, facing: hero.facing, moving: Math.hypot(hero.vx, hero.vy) > 0.05 },
        dt,
        isTownTileSolid,
        rand,
        false,
      );
      state = res.state;
      t += dt;
      if (res.caught === "east") {
        caught = true;
        break;
      }
    }
    assert.equal(caught, true, "random bot should catch faker within 60s");
  }
});

test("runaway: same seed produces identical results and inactive flowers stay put", () => {
  const runOnce = (seed: number) => {
    const rand = mulberry32(seed);
    let s = newRunaways(rand);
    const out: string[] = [];
    for (let i = 0; i < 30; i += 1) {
      const res = stepRunaways(
        s,
        ["west", "east", "south"],
        { x: 3.5 + i * 0.05, y: 18.5, facing: "left", moving: true },
        0.05,
        isTownTileSolid,
        rand,
        false,
      );
      s = res.state;
      out.push(`${s.west.x.toFixed(4)},${s.west.y.toFixed(4)},${res.caught ?? ""},${res.event ?? ""}`);
    }
    return out;
  };
  assert.deepEqual(runOnce(123), runOnce(123));

  const rand = mulberry32(5);
  const initial = newRunaways(rand);
  const res = stepRunaways(
    initial,
    [],
    { x: FLOWER_ANCHORS.west.x, y: FLOWER_ANCHORS.west.y, facing: "down", moving: false },
    5,
    isTownTileSolid,
    rand,
    false,
  );
  assert.equal(res.caught, null);
  assert.equal(res.state.west.x, FLOWER_ANCHORS.west.x);
  assert.equal(res.state.west.y, FLOWER_ANCHORS.west.y);
});

test("runaway: auto mode ignores fake flower touches and distance > 14 resets home", () => {
  const rand = mulberry32(1);
  const s0 = newRunaways(rand);
  const fakeIdx = (s0.east.real + 1) % FAKER_PATCH.length;
  const fake = FAKER_PATCH[fakeIdx];
  const autoRes = stepRunaways(
    s0,
    ["east"],
    { x: fake.x, y: fake.y, facing: "down", moving: false },
    0.05,
    isTownTileSolid,
    rand,
    true,
  );
  assert.equal(autoRes.event, null);
  assert.equal(autoRes.state.east.real, s0.east.real);

  // Move shy away then push hero far away (>14 tiles)
  const movedShy = {
    ...s0,
    west: { ...s0.west, x: 10, y: 18, mode: "flee" as const },
  };
  const resetRes = stepRunaways(
    movedShy,
    ["west"],
    { x: 30, y: 18, facing: "right", moving: false },
    0.05,
    isTownTileSolid,
    rand,
    false,
  );
  assert.equal(resetRes.state.west.x, FLOWER_ANCHORS.west.x);
  assert.equal(resetRes.state.west.y, FLOWER_ANCHORS.west.y);
  assert.equal(resetRes.state.west.mode, "idle");
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { lanternCopy, questCopy } from "../../data/lanternQuest.ts";
import { LANTERNS, POND_LANTERNS } from "../../town/lanternDecor.ts";
import {
  LANTERN_CAST,
  LANTERN_SECONDS,
  lanternCamera,
  lanternCue,
  lanternFish,
  lanternLitAt,
  pondLitAt,
} from "../../town/lanternScene.ts";
import { plazaPoint } from "../../town/townAnchors.ts";
import { TOWN_BUILDINGS, TOWN_POND, TOWN_TILE, doorCentres, isTownTileSolid } from "../../town/townMap.ts";

test("lantern decor: 27 unique lanterns, first at (320,192), none over any door", () => {
  assert.equal(LANTERNS.length, 27);
  assert.deepEqual(LANTERNS[0], { x: 320, y: 192 });
  const keys = new Set(LANTERNS.map((l) => `${l.x},${l.y}`));
  assert.equal(keys.size, LANTERNS.length);
  for (const b of TOWN_BUILDINGS) {
    if (b.id === "jai-house") continue;
    const doorX = doorCentres(b).door;
    const doorY = (b.y + b.h) * 16;
    for (const l of LANTERNS) {
      const sameHeight = l.y >= doorY - 40 && l.y <= doorY;
      if (sameHeight) {
        assert.ok(Math.abs(l.x - doorX) > 8, `lantern (${l.x},${l.y}) overlaps door of ${b.id}`);
      }
    }
  }
});

test("lantern timing: non-decreasing, all lit by 24s, reduced has at most 4 wave times", () => {
  for (const reduced of [false, true]) {
    let prev = -Infinity;
    for (let i = 0; i < LANTERNS.length; i += 1) {
      const at = lanternLitAt(i, reduced);
      assert.ok(at >= prev, `lantern ${i} (${reduced})`);
      assert.ok(at <= 24, `lantern ${i} after 24s (${reduced}): ${at}`);
      prev = at;
    }
    for (let i = 0; i < POND_LANTERNS.length; i += 1) {
      assert.ok(pondLitAt(i, reduced) >= 24);
    }
  }
  const reducedWave = new Set(LANTERNS.slice(1).map((_, k) => lanternLitAt(k + 1, true)));
  assert.ok(reducedWave.size <= 4, `reduced wave count: ${reducedWave.size}`);
});

test("lantern camera: smooth pan under 4px/frame, reduced has 2 positions, right landmarks", () => {
  const dt = 1 / 60;
  let prev = lanternCamera(0, false);
  for (let t = dt; t <= LANTERN_SECONDS; t += dt) {
    const cur = lanternCamera(t, false);
    assert.ok(Math.hypot(cur.x - prev.x, cur.y - prev.y) <= 4, `camera jump at t=${t.toFixed(2)}`);
    prev = cur;
  }
  const reducedSpots = new Set<string>();
  for (let t = 0; t <= LANTERN_SECONDS; t += 0.5) {
    const c = lanternCamera(t, true);
    reducedSpots.add(`${c.x},${c.y}`);
  }
  assert.equal(reducedSpots.size, 2);
  assert.deepEqual(lanternCamera(0, false), { x: 312, y: 242 });
  assert.deepEqual(lanternCamera(LANTERN_SECONDS, false), { x: 312, y: 242 });
  assert.deepEqual(lanternCamera(32, false), { x: 128, y: 354 });
});

test("pond lanterns and lanternfish stay in water bounds; fish jumps once; reduced fish is still", () => {
  const x0 = TOWN_POND.x * TOWN_TILE;
  const x1 = (TOWN_POND.x + TOWN_POND.w) * TOWN_TILE;
  const y0 = TOWN_POND.y * TOWN_TILE;
  const y1 = (TOWN_POND.y + TOWN_POND.h) * TOWN_TILE;
  for (const l of POND_LANTERNS) {
    assert.ok(l.x >= x0 + TOWN_TILE && l.x <= x1 - TOWN_TILE && l.y >= y0 + TOWN_TILE && l.y <= y1 - TOWN_TILE);
  }
  let jumps = 0;
  let inJump = false;
  for (let i = 0; i <= LANTERN_SECONDS * 60; i += 1) {
    const f = lanternFish(i / 60, false);
    if (!f) {
      inJump = false;
      continue;
    }
    assert.ok(f.x >= x0 && f.x <= x1 && f.y >= y0 && f.y <= y1, `fish out of water at ${(i / 60).toFixed(2)}: (${f.x},${f.y})`);
    const jumping = f.jump > 0.1;
    if (jumping && !inJump) jumps += 1;
    inJump = jumping;
  }
  assert.equal(jumps, 1);
  const reducedSpots = new Set<string>();
  for (let i = 0; i <= LANTERN_SECONDS * 10; i += 1) {
    const f = lanternFish(i / 10, true);
    if (f) {
      assert.equal(f.jump, 0);
      reducedSpots.add(`${f.x},${f.y}`);
    }
  }
  assert.equal(reducedSpots.size, 1);
});

test("lantern cast: everyone stands on free ground and at least 0.8 tiles apart", () => {
  const all = [...LANTERN_CAST, plazaPoint(1, 4)];
  for (let i = 0; i < all.length; i += 1) {
    const a = all[i];
    assert.ok(!isTownTileSolid(Math.round(a.x), Math.round(a.y)), `cast ${i} on solid tile`);
    for (let j = i + 1; j < all.length; j += 1) {
      const b = all[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 0.8, `cast ${i} and ${j} too close`);
    }
  }
});

test("lantern copy and cues: ordered lines within 0..45 with E2..E4; 1 first and 2 splash cues", () => {
  let prev = -1;
  for (const [at] of lanternCopy.lines) {
    assert.ok(at >= 0 && at <= LANTERN_SECONDS);
    assert.ok(at >= prev);
    prev = at;
  }
  const texts = lanternCopy.lines.map(([, s]) => s);
  assert.ok(texts.includes(questCopy.end.e2));
  assert.ok(texts.includes(questCopy.end.e3));
  assert.ok(texts.includes(questCopy.end.e4));

  let first = 0;
  let splash = 0;
  let before = 0;
  for (let i = 1; i <= LANTERN_SECONDS * 60; i += 1) {
    const t = i / 60;
    const cue = lanternCue(before, t);
    if (cue === "first") first += 1;
    if (cue === "splash") splash += 1;
    before = t;
  }
  assert.equal(first, 1);
  assert.equal(splash, 2);
});

test("TownScene source: lightLanterns before startFeast('lantern') and onVisibility checks 'lantern'", () => {
  const src = readFileSync(resolve(process.cwd(), "src/components/town/TownScene.tsx"), "utf8");
  const lightIdx = src.indexOf('d?.ask === "light"');
  assert.ok(lightIdx > 0);
  const branch = src.slice(lightIdx, lightIdx + 220);
  const saveIdx = branch.indexOf("lightLanterns(");
  const startIdx = branch.indexOf('startFeast("lantern")');
  assert.ok(saveIdx > 0 && startIdx > saveIdx, "lightLanterns( must precede startFeast('lantern')");

  const visIdx = src.indexOf("const onVisibility");
  assert.ok(visIdx > 0);
  const visBody = src.slice(visIdx, visIdx + 300);
  assert.ok(visBody.includes('"lantern"'), "onVisibility must pause loop during 'lantern'");
});

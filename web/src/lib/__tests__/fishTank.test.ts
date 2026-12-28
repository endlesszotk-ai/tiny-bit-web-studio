import assert from "node:assert/strict";
import { test } from "node:test";
import { FOLK } from "../../town/folk.ts";
import { FISH } from "../../town/games/fishing/fish.ts";
import { FISH_ART } from "../../town/games/fishing/fishArt.ts";
import { FLOWER_AT } from "../../town/questTalk.ts";
import { TANK_SIZE, tankFishAt } from "../../town/tankArt.ts";
import { TOWN_CATS } from "../../town/townCast.ts";
import { actionPrompt } from "../../town/townDialog.ts";
import { catIndexAll, createWalker, findInteraction, findPath, type Dir } from "../../town/townLogic.ts";
import {
  JAI_START,
  TOWN_BUILDINGS,
  TOWN_FISH_TANK,
  TOWN_FLOWER_CART,
  TOWN_QUEST_BOARD,
  TOWN_SPAWN,
  doorApproach,
  isTownTileSolid,
  propSpan,
  type TilePoint,
} from "../../town/townMap.ts";

function isTankTile(x: number, y: number): boolean {
  return y === TOWN_FISH_TANK.y && x >= TOWN_FISH_TANK.x && x < TOWN_FISH_TANK.x + TOWN_FISH_TANK.w;
}

function isCartTile(x: number, y: number): boolean {
  return y === TOWN_FLOWER_CART.y && x >= TOWN_FLOWER_CART.x && x < TOWN_FLOWER_CART.x + TOWN_FLOWER_CART.w;
}

function makeScenarioBlocked(time: "day" | "night") {
  const zones = FOLK.map((f) => (time === "night" ? f.night : f.day));
  return (x: number, y: number) => {
    if (isTownTileSolid(x, y)) return true;
    if (isTankTile(x, y)) return true;
    if (isCartTile(x, y)) return true;
    return zones.some((z) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1);
  };
}

function walkableNear(at: TilePoint, blocked: (x: number, y: number) => boolean): TilePoint | null {
  if (!blocked(at.x, at.y)) return at;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const p = { x: at.x + dx, y: at.y + dy };
    if (!blocked(p.x, p.y)) return p;
  }
  return null;
}

test("fishTank: footprint is solid and does not overlap folk zones, Jai start, or cat starts", () => {
  assert.deepEqual(TOWN_FISH_TANK, { x: 13, y: 24, w: 2, approach: { x: 14, y: 25 } });
  assert.equal(propSpan("fish-tank"), 2);
  for (let i = 0; i < TOWN_FISH_TANK.w; i += 1) {
    assert.equal(isTownTileSolid(TOWN_FISH_TANK.x + i, TOWN_FISH_TANK.y), true);
  }
  assert.equal(isTankTile(JAI_START.x, JAI_START.y), false);
  for (const cat of TOWN_CATS) {
    assert.equal(isTankTile(cat.start.x, cat.start.y), false, `cat ${cat.coat} overlaps tank`);
  }
  for (const f of FOLK) {
    for (const z of [f.day, f.night]) {
      for (let x = z.x0; x <= z.x1; x += 1) {
        for (let y = z.y0; y <= z.y1; y += 1) {
          assert.equal(isTankTile(x, y), false, `${f.id} zone overlaps tank at ${x},${y}`);
        }
      }
    }
  }
});

test("fishTank: spawn reaches doors, quest board, flowers, and tank approach with cart and folk blocked", () => {
  const tankAndCart = (x: number, y: number) => isTownTileSolid(x, y) || isTankTile(x, y) || isCartTile(x, y);
  assert.ok(
    findPath(TOWN_SPAWN, TOWN_FISH_TANK.approach, tankAndCart) !== null,
    "tank approach unreachable with tank and cart blocked",
  );

  for (const time of ["day", "night"] as const) {
    const blocked = makeScenarioBlocked(time);
    for (const b of TOWN_BUILDINGS) {
      const a = doorApproach(b);
      assert.ok(findPath(TOWN_SPAWN, a, blocked) !== null, `${time}: ${b.id} unreachable`);
    }
    assert.ok(
      findPath(TOWN_SPAWN, TOWN_QUEST_BOARD.approach, blocked) !== null,
      `${time}: quest board unreachable`,
    );
    for (const [spot, at] of Object.entries(FLOWER_AT)) {
      const goal = walkableNear(at, blocked);
      assert.ok(goal !== null, `${time}: no walkable tile near flower ${spot}`);
      assert.ok(findPath(TOWN_SPAWN, goal, blocked) !== null, `${time}: flower ${spot} unreachable`);
    }
  }
});

test("fishTank: interaction returns tank only when facing it, and actionPrompt says to look", () => {
  const up = createWalker(TOWN_FISH_TANK.approach, "up");
  assert.deepEqual(findInteraction(up, []), { kind: "tank" });
  for (const dir of ["down", "left", "right"] as Dir[]) {
    const p = createWalker(TOWN_FISH_TANK.approach, dir);
    assert.notEqual(findInteraction(p, [])?.kind, "tank");
  }
  assert.equal(actionPrompt({ kind: "tank" }), "กด A เพื่อดู");
});

test("fishTank: tankFishAt stays inside water bounds with integer coords and respects reduced motion", () => {
  assert.deepEqual(TANK_SIZE, { w: 32, h: 26 });
  for (const f of FISH) {
    const art = FISH_ART[f.id];
    for (let i = 0; i < 5; i += 1) {
      for (const clock of [0, 0.5, 1.7, 5.3, 12.9, 40]) {
        const pos = tankFishAt(i, art.w, art.h, clock, false);
        assert.ok(Number.isInteger(pos.x) && Number.isInteger(pos.y));
        assert.ok(pos.x >= 1 && pos.x + art.w <= 31, `${f.id} i=${i} x=${pos.x} w=${art.w}`);
        assert.ok(pos.y >= 3 && pos.y + art.h <= 16, `${f.id} i=${i} y=${pos.y} h=${art.h}`);
      }
      const r0 = tankFishAt(i, art.w, art.h, 0, true);
      const r1 = tankFishAt(i, art.w, art.h, 19.5, true);
      assert.deepEqual(r0, r1, "reduced motion should hold fish still");
    }
  }
});

test("fishTank: catIndexAll maps stray indices back to full cat indices", () => {
  assert.equal(catIndexAll(0, null), 0);
  assert.equal(catIndexAll(1, null), 1);
  assert.equal(catIndexAll(2, null), 2);
  assert.equal(catIndexAll(0, 0), 1);
  assert.equal(catIndexAll(1, 0), 2);
  assert.equal(catIndexAll(0, 1), 0);
  assert.equal(catIndexAll(1, 1), 2);
  assert.equal(catIndexAll(0, 2), 0);
  assert.equal(catIndexAll(1, 2), 1);
});

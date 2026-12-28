import assert from "node:assert/strict";
import { test } from "node:test";
import { FOLK } from "../../town/folk.ts";
import { heroSprite, paintLanternSheet } from "../../town/festivalOutfit.ts";
import {
  LANTERN_CORD_GROUPS,
  LANTERN_DOOR_GROUPS,
  LANTERNS,
  drawPondLantern,
} from "../../town/lanternDecor.ts";
import { FLOWER_AT } from "../../town/questTalk.ts";
import type { TownArt } from "../../town/townArt.ts";
import { HERO_CHOICES } from "../../town/townCast.ts";
import type { Pixels } from "../../town/townDecor.ts";
import { CHAT_SPOTS } from "../../town/townEvents.ts";
import { findPath } from "../../town/townLogic.ts";
import {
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

function hexToRgba(hex: string): [number, number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
    255,
  ];
}

function rgbaToHex(p: Pixels, x: number, y: number): string {
  const i = (y * p.width + x) * 4;
  return (
    "#" +
    p.data[i].toString(16).padStart(2, "0") +
    p.data[i + 1].toString(16).padStart(2, "0") +
    p.data[i + 2].toString(16).padStart(2, "0")
  );
}

function setPixel(p: Pixels, x: number, y: number, hex: string, alpha = 255): void {
  const [r, g, b] = hexToRgba(hex);
  const i = (y * p.width + x) * 4;
  p.data[i] = r;
  p.data[i + 1] = g;
  p.data[i + 2] = b;
  p.data[i + 3] = alpha;
}

function makeSheet(): Pixels {
  const width = 24 * 32;
  const height = 8 * 32;
  return { data: new Uint8ClampedArray(width * height * 4), width, height };
}

function isCartTile(x: number, y: number): boolean {
  return y === TOWN_FLOWER_CART.y && x >= TOWN_FLOWER_CART.x && x < TOWN_FLOWER_CART.x + TOWN_FLOWER_CART.w;
}

function walkableNear(at: TilePoint): TilePoint | null {
  if (!isTownTileSolid(at.x, at.y)) return at;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const p = { x: at.x + dx, y: at.y + dy };
    if (!isTownTileSolid(p.x, p.y)) return p;
  }
  return null;
}

test("paintLanternSheet: recolours cloth, trim, and sash; keeps skin and transparent; works at col 23", () => {
  const p = makeSheet();
  const base = makeSheet();
  const col23 = 23 * 32;
  const row0 = 0;

  // Head top at ry = 6 in column 23 (4 opaque pixels in columns 8..23).
  for (let rx = 10; rx < 14; rx += 1) {
    setPixel(base, col23 + rx, row0 + 6, "#f2c6a0");
  }

  // Cloth, trim, skin, and transparent pixels in column 23.
  setPixel(p, col23 + 2, row0 + 10, "#bebbb5"); // Warrior cloth -> N0
  setPixel(p, col23 + 3, row0 + 10, "#7d7b76"); // Warrior cloth -> N1
  setPixel(p, col23 + 4, row0 + 10, "#00b49d"); // Warrior trim -> G0
  setPixel(p, col23 + 5, row0 + 10, "#007966"); // Warrior trim -> G1
  setPixel(p, col23 + 6, row0 + 10, "#f2c6a0"); // skin -> untouched
  setPixel(p, col23 + 7, row0 + 10, "#bebbb5", 0); // transparent -> untouched

  // Sash row is top (6) + 11 = 17.
  setPixel(p, col23 + 2, row0 + 17, "#4d4c4b"); // cloth on sash row -> G1
  setPixel(p, col23 + 3, row0 + 17, "#f2c6a0"); // skin on sash row -> untouched

  paintLanternSheet(p, base, "Warrior-Blue");

  assert.equal(rgbaToHex(p, col23 + 2, row0 + 10), "#7f92d6");
  assert.equal(rgbaToHex(p, col23 + 3, row0 + 10), "#5468b0");
  assert.equal(rgbaToHex(p, col23 + 4, row0 + 10), "#ffe9a8");
  assert.equal(rgbaToHex(p, col23 + 5, row0 + 10), "#f0b44a");
  assert.equal(rgbaToHex(p, col23 + 6, row0 + 10), "#f2c6a0");
  assert.equal(p.data[((row0 + 10) * p.width + col23 + 7) * 4 + 3], 0);
  assert.equal(rgbaToHex(p, col23 + 2, row0 + 17), "#f0b44a");
  assert.equal(rgbaToHex(p, col23 + 3, row0 + 17), "#f2c6a0");
});

test("paintLanternSheet: Mage-Red and Archer-Green palettes, unknown sheet untouched", () => {
  const base = makeSheet();
  const mage = makeSheet();
  setPixel(mage, 2, 2, "#ff2d2d");
  setPixel(mage, 3, 2, "#866114");
  paintLanternSheet(mage, base, "Mage-Red");
  assert.equal(rgbaToHex(mage, 2, 2), "#7f92d6");
  assert.equal(rgbaToHex(mage, 3, 2), "#f0b44a");

  const archer = makeSheet();
  setPixel(archer, 2, 2, "#8b9e0f");
  setPixel(archer, 3, 2, "#686662");
  paintLanternSheet(archer, base, "Archer-Green");
  assert.equal(rgbaToHex(archer, 2, 2), "#7f92d6");
  assert.equal(rgbaToHex(archer, 3, 2), "#b8742c");

  const unknown = makeSheet();
  setPixel(unknown, 2, 2, "#ff2d2d");
  paintLanternSheet(unknown, base, "Unknown-Sheet");
  assert.equal(rgbaToHex(unknown, 2, 2), "#ff2d2d");
});

test("heroSprite: off returns original, on builds once and caches in art.img", () => {
  const origDoc = (globalThis as { document?: unknown }).document;
  let created = 0;
  let drawCalls = 0;
  const makeFakeCanvas = (width: number, height: number) => {
    const data = new Uint8ClampedArray(width * height * 4);
    return {
      width,
      height,
      getContext: () => ({
        drawImage: () => {
          drawCalls += 1;
        },
        getImageData: () => ({ data, width, height }),
        putImageData: (img: { data: Uint8ClampedArray }) => {
          data.set(img.data);
        },
      }),
    };
  };
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      created += 1;
      return makeFakeCanvas(32, 32);
    },
  };

  try {
    const art: TownArt = {
      img: {
        "puny:Warrior-Blue": makeFakeCanvas(32, 32) as unknown as HTMLCanvasElement,
        "puny:Character-Base": makeFakeCanvas(32, 32) as unknown as HTMLCanvasElement,
      },
      winter: {},
      steam: {},
    };

    assert.deepEqual(heroSprite(art, 0, false), HERO_CHOICES[0].sprite);
    assert.deepEqual(heroSprite(art, 99, false), HERO_CHOICES[0].sprite);
    assert.equal(created, 0);

    const s1 = heroSprite(art, 0, true);
    assert.deepEqual(s1, { kind: "puny", sheet: "Warrior-Blue:lantern" });
    assert.ok(art.img["puny:Warrior-Blue:lantern"]);
    const afterFirst = created;
    assert.ok(afterFirst > 0);

    const s2 = heroSprite(art, 0, true);
    assert.deepEqual(s2, s1);
    assert.equal(created, afterFirst, "should reuse cached festival sheet");
    assert.ok(drawCalls > 0);
  } finally {
    (globalThis as { document?: unknown }).document = origDoc;
  }
});

test("lanternDecor groups: all 27 lanterns accounted for with exact depth bases", () => {
  assert.equal(LANTERN_CORD_GROUPS.length, 3);
  assert.equal(LANTERN_CORD_GROUPS[0].base, LANTERN_CORD_GROUPS[0].cord.y0 + 27);
  assert.equal(LANTERN_CORD_GROUPS[0].lanterns.length, 7);
  assert.equal(LANTERN_CORD_GROUPS[1].base, Math.min(LANTERN_CORD_GROUPS[1].cord.y0, LANTERN_CORD_GROUPS[1].cord.y1) + 27);
  assert.equal(LANTERN_CORD_GROUPS[1].lanterns.length, 3);
  assert.equal(LANTERN_CORD_GROUPS[2].base, Math.min(LANTERN_CORD_GROUPS[2].cord.y0, LANTERN_CORD_GROUPS[2].cord.y1) + 27);
  assert.equal(LANTERN_CORD_GROUPS[2].lanterns.length, 3);

  const expectedBuildings = TOWN_BUILDINGS.filter((b) => b.id !== "jai-house");
  assert.equal(LANTERN_DOOR_GROUPS.length, expectedBuildings.length);
  for (const g of LANTERN_DOOR_GROUPS) {
    const b = expectedBuildings.find((x) => x.id === g.buildingId);
    assert.ok(b, `missing building ${g.buildingId}`);
    assert.equal(g.base, (b.y + b.h) * 16 + 0.5);
    assert.equal(g.lanterns.length, 2);
  }

  const grouped = new Set<string>();
  for (const g of [...LANTERN_CORD_GROUPS, ...LANTERN_DOOR_GROUPS]) {
    for (const l of g.lanterns) grouped.add(`${l.x},${l.y}`);
  }
  assert.equal(grouped.size, 27);
  for (const l of LANTERNS) {
    assert.ok(grouped.has(`${l.x},${l.y}`), `missing lantern (${l.x},${l.y})`);
  }
});

test("drawPondLantern: glow=false never calls createRadialGradient", () => {
  let gradCalls = 0;
  let fillCalls = 0;
  let stops = 0;
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    fillRect: () => {
      fillCalls += 1;
    },
    createRadialGradient: () => {
      gradCalls += 1;
      return {
        addColorStop: () => {
          stops += 1;
        },
      };
    },
  } as unknown as CanvasRenderingContext2D;

  drawPondLantern(ctx, 81, 313, true, 0, true, 0, false);
  assert.equal(gradCalls, 0);
  assert.ok(fillCalls > 0);

  drawPondLantern(ctx, 81, 313, true, 0, true, 0, true);
  assert.equal(gradCalls, 1);
  assert.ok(stops > 0);
});

test("flower cart: solid 2 tiles, spawn reaches all targets, no overlap with folk or chat spots", () => {
  assert.deepEqual(TOWN_FLOWER_CART, { x: 10, y: 14, w: 2 });
  assert.equal(propSpan("flower-cart"), 2);
  assert.equal(isTownTileSolid(TOWN_FLOWER_CART.x, TOWN_FLOWER_CART.y), true);
  assert.equal(isTownTileSolid(TOWN_FLOWER_CART.x + 1, TOWN_FLOWER_CART.y), true);

  for (const spot of Object.values(CHAT_SPOTS)) {
    assert.equal(isCartTile(spot.x, spot.y), false, `chat spot (${spot.x},${spot.y}) overlaps cart`);
  }
  for (const f of FOLK) {
    assert.equal(isCartTile(f.start.x, f.start.y), false, `${f.id} start overlaps cart`);
    for (const z of [f.day, f.night]) {
      for (let x = z.x0; x <= z.x1; x += 1) {
        for (let y = z.y0; y <= z.y1; y += 1) {
          assert.equal(isCartTile(x, y), false, `${f.id} zone overlaps cart at ${x},${y}`);
        }
      }
    }
    assert.ok(findPath(TOWN_SPAWN, f.start, isTownTileSolid) !== null, `${f.id} start unreachable`);
  }

  for (const b of TOWN_BUILDINGS) {
    assert.ok(findPath(TOWN_SPAWN, doorApproach(b), isTownTileSolid) !== null, `${b.id} door unreachable`);
  }
  assert.ok(findPath(TOWN_SPAWN, TOWN_QUEST_BOARD.approach, isTownTileSolid) !== null, "quest board unreachable");
  assert.ok(findPath(TOWN_SPAWN, TOWN_FISH_TANK.approach, isTownTileSolid) !== null, "fish tank unreachable");
  for (const [spot, at] of Object.entries(FLOWER_AT)) {
    const goal = walkableNear(at);
    assert.ok(goal !== null, `no walkable tile near flower ${spot}`);
    assert.ok(findPath(TOWN_SPAWN, goal, isTownTileSolid) !== null, `flower ${spot} unreachable`);
  }
});

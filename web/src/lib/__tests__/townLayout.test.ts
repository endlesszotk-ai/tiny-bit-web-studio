import assert from "node:assert/strict";
import { test } from "node:test";
import { SPOTS } from "../../town/games/postcard/scene.ts";
import {
  CAT_STARTS,
  CHAT_ANCHORS,
  FAKER_PATCH,
  FISHING_ANCHORS,
  FLOWER_ANCHORS,
  FOLK_ANCHORS,
  PAW_ANCHORS,
  PEEK_ANCHOR,
} from "../../town/townAnchors.ts";
import {
  TOWN_BUILDINGS,
  TOWN_COLS,
  TOWN_FOUNTAIN,
  TOWN_GROUND,
  TOWN_PROPS,
  TOWN_ROWS,
  TOWN_SPAWN,
  groundTileFor,
  isBorderTile,
  isTownTileSolid,
  reachableFrom,
} from "../../town/townMap.ts";
import { COBBLE_CALM, calmCobblePixels } from "../../town/townRenderer.ts";

test("town layout: area is 1.35x to 1.40x of the previous 34x26 map", () => {
  const ratio = (TOWN_COLS * TOWN_ROWS) / (34 * 26);
  assert.ok(ratio >= 1.35 && ratio <= 1.4, `area ratio ${ratio.toFixed(4)} outside 1.35..1.40`);
});

test("town layout: horizontal gap between buildings sharing any row is at least 3 tiles", () => {
  for (let i = 0; i < TOWN_BUILDINGS.length; i += 1) {
    for (let j = i + 1; j < TOWN_BUILDINGS.length; j += 1) {
      const a = TOWN_BUILDINGS[i];
      const b = TOWN_BUILDINGS[j];
      const shareRow = a.y < b.y + b.h && b.y < a.y + a.h;
      if (!shareRow) continue;
      const [left, right] = a.x <= b.x ? [a, b] : [b, a];
      const gap = right.x - (left.x + left.w);
      assert.ok(gap >= 3, `${left.id} and ${right.id} share a row with gap ${gap} < 3`);
    }
  }
});

test("town layout: fountain plaza (15-24, 11-22) has no solids except fountain and notice-board", () => {
  const board = TOWN_PROPS.find((p) => p.kind === "notice-board");
  assert.ok(board, "notice-board exists");
  const f = TOWN_FOUNTAIN;
  for (let y = 11; y <= 22; y += 1) {
    for (let x = 15; x <= 24; x += 1) {
      const inFountain = x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h;
      const isBoard = x === board.x && y === board.y;
      if (inFountain || isBoard) {
        assert.equal(isTownTileSolid(x, y), true, `${x},${y} expected solid`);
      } else {
        assert.equal(isTownTileSolid(x, y), false, `unexpected solid in plaza at ${x},${y}`);
      }
    }
  }
});

test("town layout: every named anchor is reachable from TOWN_SPAWN", () => {
  const reach = reachableFrom(TOWN_SPAWN);
  const points = [
    ...Object.entries(FOLK_ANCHORS).map(([id, a]) => [`folk:${id}`, a.start] as const),
    ...Object.entries(FLOWER_ANCHORS).map(([id, p]) => [`flower:${id}`, p] as const),
    ...Object.entries(PAW_ANCHORS).map(([id, p]) => [`paw:${id}`, p] as const),
    ["fishing:stand", FISHING_ANCHORS.stand] as const,
    ...Object.entries(CHAT_ANCHORS).map(([id, p]) => [`chat:${id}`, p] as const),
    ...Object.entries(CAT_STARTS).map(([id, p]) => [`cat:${id}`, p] as const),
    ...SPOTS.map((s) => [`postcard:${s.id}`, s.hero] as const),
  ];
  for (const [label, p] of points) {
    assert.ok(reach.has(`${p.x},${p.y}`), `${label} (${p.x},${p.y}) unreachable from spawn`);
  }
  assert.equal(TOWN_GROUND[FISHING_ANCHORS.bobber.y][FISHING_ANCHORS.bobber.x], "water", "fishing:bobber must be in water");
  assert.notDeepEqual(FISHING_ANCHORS.stand, FOLK_ANCHORS.bueng.start, "fishing:stand must not overlap bueng start");
});

test("town layout: low props are walkable except forest border, while barrel, crate and lamp stay solid", () => {
  const lowKinds = new Set(["flowers", "bush", "bush-flowers", "stump", "chair-right", "chair-up"]);
  for (const kind of lowKinds) {
    const matching = TOWN_PROPS.filter((p) => p.kind === kind);
    assert.ok(matching.length > 0, `expected prop ${kind}`);
    for (const p of matching) {
      if (isBorderTile(p.x, p.y)) continue;
      assert.equal(isTownTileSolid(p.x, p.y), false, `${kind} at ${p.x},${p.y} should be walkable`);
    }
  }
  for (const kind of ["barrel", "crate", "lamp"] as const) {
    const matching = TOWN_PROPS.filter((p) => p.kind === kind);
    assert.ok(matching.length > 0, `expected prop ${kind}`);
    for (const p of matching) {
      assert.equal(isTownTileSolid(p.x, p.y), true, `${kind} at ${p.x},${p.y} should stay solid`);
    }
  }
});

test("town layout: café-gallery gap has a clear vertical column in x 32-34 from y 13 to 19", () => {
  const hasClearColumn = [32, 33, 34].some((x) => {
    for (let y = 13; y <= 19; y += 1) {
      if (isTownTileSolid(x, y)) return false;
    }
    return true;
  });
  assert.equal(hasClearColumn, true, "expected at least one fully walkable column in x 32-34 for y 13-19");
});

test("town layout: special cobble stones (9, 10) never touch orthogonally or diagonally and stay sparse", () => {
  let total = 0;
  let special = 0;
  const isSpecial = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= TOWN_COLS || y >= TOWN_ROWS) return false;
    if (TOWN_GROUND[y][x] !== "cobble") return false;
    const t = groundTileFor(x, y);
    return t.set === "ground" && (t.index === 9 || t.index === 10);
  };
  for (let y = 0; y < TOWN_ROWS; y += 1) {
    for (let x = 0; x < TOWN_COLS; x += 1) {
      if (TOWN_GROUND[y][x] !== "cobble") continue;
      total += 1;
      if (!isSpecial(x, y)) continue;
      special += 1;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          assert.equal(isSpecial(x + dx, y + dy), false, `special cobble adjacent at ${x},${y} and ${x + dx},${y + dy}`);
        }
      }
    }
  }
  assert.ok(total > 0);
  assert.ok(special / total <= 1 / 20, `special cobble ratio ${special}/${total} exceeds 1/20`);
});

test("calmCobblePixels: pulls stone 35% toward rgb(112,104,116), skips grass, transparent and edge snow", () => {
  const [tr, tg, tb] = COBBLE_CALM.target;
  assert.deepEqual([tr, tg, tb], [112, 104, 116]);
  assert.equal(COBBLE_CALM.amount, 0.35);

  const buf = new Uint8ClampedArray([
    160, 140, 150, 255, // stone pixel
    80, 140, 70, 255, // grass pixel (g > r && g > b)
    220, 225, 230, 255, // snow pixel (min > 175)
    150, 140, 160, 0, // transparent pixel
  ]);

  const edgeBuf = buf.slice();
  calmCobblePixels(edgeBuf, true);
  // Stone pulled 35% toward (112, 104, 116)
  assert.deepEqual(
    [edgeBuf[0], edgeBuf[1], edgeBuf[2], edgeBuf[3]],
    [Math.round(160 + (112 - 160) * 0.35), Math.round(140 + (104 - 140) * 0.35), Math.round(150 + (116 - 150) * 0.35), 255],
  );
  // Grass skipped
  assert.deepEqual([edgeBuf[4], edgeBuf[5], edgeBuf[6], edgeBuf[7]], [80, 140, 70, 255]);
  // Snow skipped on edge tile
  assert.deepEqual([edgeBuf[8], edgeBuf[9], edgeBuf[10], edgeBuf[11]], [220, 225, 230, 255]);
  // Transparent skipped
  assert.deepEqual([edgeBuf[12], edgeBuf[13], edgeBuf[14], edgeBuf[15]], [150, 140, 160, 0]);

  // On interior cobble tile, bright stone (min > 175) IS pulled
  const interiorBuf = buf.slice();
  calmCobblePixels(interiorBuf, false);
  assert.deepEqual(
    [interiorBuf[8], interiorBuf[9], interiorBuf[10], interiorBuf[11]],
    [Math.round(220 + (112 - 220) * 0.35), Math.round(225 + (104 - 225) * 0.35), Math.round(230 + (116 - 230) * 0.35), 255],
  );
});

test("town layout: FAKER_PATCH tiles are walkable, reachable and distinct from FLOWER_ANCHORS; bush props exist", () => {
  const reach = reachableFrom(TOWN_SPAWN);
  const flowerCoords = new Set(Object.values(FLOWER_ANCHORS).map((p) => `${p.x},${p.y}`));
  for (const p of FAKER_PATCH) {
    assert.equal(isTownTileSolid(p.x, p.y), false, `FAKER_PATCH tile ${p.x},${p.y} is solid`);
    assert.equal(reach.has(`${p.x},${p.y}`), true, `FAKER_PATCH tile ${p.x},${p.y} unreachable`);
    assert.equal(flowerCoords.has(`${p.x},${p.y}`), false, `FAKER_PATCH tile ${p.x},${p.y} overlaps FLOWER_ANCHORS`);
  }
  const hasBush = (x: number, y: number) =>
    TOWN_PROPS.some((p) => (p.kind === "bush" || p.kind === "bush-flowers") && p.x === x && p.y === y);
  assert.equal(hasBush(PEEK_ANCHOR.x, PEEK_ANCHOR.y), true, "PEEK_ANCHOR must have a bush prop");
  assert.equal(hasBush(PAW_ANCHORS.bush.x, PAW_ANCHORS.bush.y), true, "PAW_ANCHORS.bush must have a bush prop");
});

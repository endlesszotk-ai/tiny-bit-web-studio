import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { NOTICE_BOARD } from "../../town/bugHunt/questState.ts";
import { FOLK, folkLine, folkSprite, folkTiles, newFolk, stepFolk } from "../../town/folk.ts";
import { SMALL_SHEETS, TOWN_CATS, spriteFrame } from "../../town/townCast.ts";
import {
  createWalker,
  doorZone,
  findInteraction,
  findNearby,
  findPath,
  makeBlocked,
  occupiedTiles,
  type TimeOfDay,
  type WanderZone,
} from "../../town/townLogic.ts";
import {
  JAI_START,
  TOWN_BUILDINGS,
  TOWN_FOUNTAIN,
  TOWN_QUEST_BOARD,
  TOWN_SPAWN,
  doorApproach,
  isTownTileSolid,
  type TilePoint,
} from "../../town/townMap.ts";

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

function zoneTiles(z: WanderZone): TilePoint[] {
  const out: TilePoint[] = [];
  for (let y = z.y0; y <= z.y1; y += 1) {
    for (let x = z.x0; x <= z.x1; x += 1) out.push({ x, y });
  }
  return out;
}

function inZone(p: TilePoint, z: WanderZone): boolean {
  return p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1;
}

function key(p: TilePoint): string {
  return `${p.x},${p.y}`;
}

test("folk: names and starts are unique and clear of Jai, cats, solids, doors, boards and fountain", () => {
  assert.equal(FOLK.length, 5);
  assert.equal(new Set(FOLK.map((f) => f.name)).size, FOLK.length);
  assert.equal(new Set(FOLK.map((f) => f.id)).size, FOLK.length);

  const otherStarts = new Set([key(JAI_START), ...TOWN_CATS.map((c) => key(c.start))]);
  const folkStarts = new Set<string>();

  for (const [i, f] of FOLK.entries()) {
    const sk = key(f.start);
    assert.equal(folkStarts.has(sk), false, `duplicate start ${sk}`);
    folkStarts.add(sk);
    assert.equal(otherStarts.has(sk), false, `${f.id} shares start with Jai or a cat`);
    assert.equal(isTownTileSolid(f.start.x, f.start.y), false, `${f.id} start is solid`);
    assert.equal(inZone(f.start, f.day), true, `${f.id} start is outside day zone`);
    assert.deepEqual(folkSprite(i), { kind: "small", sheet: f.sheet, frames: f.frames });

    for (const [mode, zone] of [["day", f.day], ["night", f.night]] as const) {
      for (const t of zoneTiles(zone)) {
        assert.equal(isTownTileSolid(t.x, t.y), false, `${f.id} ${mode} tile ${key(t)} is solid`);
        for (const b of TOWN_BUILDINGS) {
          assert.equal(doorZone(b, t), false, `${f.id} ${mode} tile ${key(t)} in doorZone of ${b.id}`);
        }
        const inFountain =
          t.x >= TOWN_FOUNTAIN.x &&
          t.x < TOWN_FOUNTAIN.x + TOWN_FOUNTAIN.w &&
          t.y >= TOWN_FOUNTAIN.y &&
          t.y < TOWN_FOUNTAIN.y + TOWN_FOUNTAIN.h;
        assert.equal(inFountain, false, `${f.id} ${mode} tile ${key(t)} in fountain`);
        const onQuestFront =
          t.y === TOWN_QUEST_BOARD.y + 1 &&
          t.x >= TOWN_QUEST_BOARD.x &&
          t.x < TOWN_QUEST_BOARD.x + TOWN_QUEST_BOARD.w;
        assert.equal(onQuestFront, false, `${f.id} ${mode} tile ${key(t)} in front of quest board`);
        const onNoticeFront = t.x === NOTICE_BOARD.x && t.y === NOTICE_BOARD.y + 1;
        assert.equal(onNoticeFront, false, `${f.id} ${mode} tile ${key(t)} in front of notice board`);
      }
    }
  }
});

test("folk: blocking all day zones or all night zones leaves every approach reachable", () => {
  for (const mode of ["day", "night"] as const) {
    const blocked = makeBlocked(FOLK.flatMap((f) => zoneTiles(f[mode])));
    for (const b of TOWN_BUILDINGS) {
      const goal = doorApproach(b);
      assert.ok(findPath(TOWN_SPAWN, goal, blocked), `${b.id} unreachable with ${mode} zones blocked`);
    }
    assert.ok(findPath(TOWN_SPAWN, TOWN_QUEST_BOARD.approach, blocked), `quest board unreachable with ${mode} zones blocked`);
    const noticeNeighbours = [
      { x: NOTICE_BOARD.x - 1, y: NOTICE_BOARD.y },
      { x: NOTICE_BOARD.x + 1, y: NOTICE_BOARD.y },
      { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y - 1 },
      { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y + 1 },
    ].filter((p) => !isTownTileSolid(p.x, p.y));
    assert.ok(noticeNeighbours.length > 0);
    for (const p of noticeNeighbours) {
      assert.ok(findPath(TOWN_SPAWN, p, blocked), `notice neighbour ${key(p)} unreachable with ${mode} zones blocked`);
    }
  }
});

test("folk: seeded stepping moves to night zone at night and back to day zone by day", () => {
  const rand = mulberry32(42);
  let folk = newFolk();
  for (let s = 0; s < 4000; s += 1) {
    folk = stepFolk(folk, 0.05, "night", [], rand, null);
  }
  for (let i = 0; i < FOLK.length; i += 1) {
    assert.equal(inZone(folk[i].walker.tile, FOLK[i].night), true, `${FOLK[i].id} did not reach night zone`);
  }
  for (let s = 0; s < 4000; s += 1) {
    folk = stepFolk(folk, 0.05, "day", [], rand, null);
  }
  for (let i = 0; i < FOLK.length; i += 1) {
    assert.equal(inZone(folk[i].walker.tile, FOLK[i].day), true, `${FOLK[i].id} did not return to day zone`);
  }
});

test("folk: 2,000 seeded steps never collide with each other or others, and paused folk stay still", () => {
  const rand = mulberry32(1337);
  const others: TilePoint[] = [TOWN_SPAWN, JAI_START, ...TOWN_CATS.map((c) => c.start)];
  const otherKeys = new Set(others.map(key));
  let folk = newFolk();
  const pausedIndex = 1;
  const pausedStart = { ...folk[pausedIndex].walker.tile };

  for (let step = 0; step < 2000; step += 1) {
    const time: TimeOfDay = step % 500 < 250 ? "day" : "night";
    folk = stepFolk(folk, 0.05, time, others, rand, pausedIndex);
    assert.deepEqual(folk[pausedIndex].walker.tile, pausedStart);
    assert.equal(folk[pausedIndex].walker.target, null);

    const claimed = new Set<string>();
    for (let i = 0; i < folk.length; i += 1) {
      for (const t of occupiedTiles(folk[i].walker)) {
        const k = key(t);
        assert.equal(otherKeys.has(k), false, `${FOLK[i].id} entered other tile ${k} at step ${step}`);
        assert.equal(claimed.has(k), false, `${FOLK[i].id} overlapped another folk at ${k} at step ${step}`);
        claimed.add(k);
      }
    }
    assert.equal(folkTiles(folk).length, claimed.size);
  }
});

test("folk: near keeps that townsperson on their tile while others walk, and they walk again when null", () => {
  const rand = mulberry32(2026);
  let folk = newFolk();
  const nearIndex = 2;
  const start = { ...folk[nearIndex].walker.tile };
  const otherStarts = folk.map((f) => ({ ...f.walker.tile }));

  for (let step = 0; step < 600; step += 1) {
    folk = stepFolk(folk, 0.05, "day", [], rand, null, [], nearIndex);
    assert.deepEqual(folk[nearIndex].walker.tile, start);
    assert.equal(folk[nearIndex].walker.target, null);
  }
  assert.ok(
    folk.some((f, i) => i !== nearIndex && (f.walker.tile.x !== otherStarts[i].x || f.walker.tile.y !== otherStarts[i].y)),
    "other folk still walk while nearIndex waits",
  );

  let moved = false;
  for (let step = 0; step < 600; step += 1) {
    folk = stepFolk(folk, 0.05, "day", [], rand, null, [], null);
    if (folk[nearIndex].walker.tile.x !== start.x || folk[nearIndex].walker.tile.y !== start.y) moved = true;
  }
  assert.equal(moved, true, "folk walks again once near is null");
});

test("folk: folkLine returns each time column and after line when lit", () => {
  const times: TimeOfDay[] = ["dawn", "day", "evening", "night"];
  for (let i = 0; i < FOLK.length; i += 1) {
    for (const t of times) {
      assert.equal(folkLine(i, t, false), FOLK[i].lines[t]);
      assert.equal(folkLine(i, t, true), FOLK[i].lines.after);
    }
  }
});

test("folk: findInteraction returns folk when faced, and Jai/cat win ties", () => {
  const player = createWalker({ x: 10, y: 10 }, "right");
  const target = [{ x: 11, y: 10 }];
  assert.deepEqual(findInteraction(player, [], [], [target]), { kind: "folk", index: 0 });
  assert.deepEqual(findInteraction(player, [], [target], [target]), { kind: "cat", index: 0 });
  assert.deepEqual(findInteraction(player, target, [target], [target]), { kind: "jai" });
});

test("folk: findNearby reaches around and two tiles ahead for people, one tile for cats", () => {
  const player = createWalker({ x: 10, y: 10 }, "right");
  const at = (x: number, y: number) => [{ x, y }];
  const folk = { kind: "folk", index: 0 };
  assert.deepEqual(findNearby(player, [], [], [at(9, 10)]), folk, "beside, back turned");
  assert.deepEqual(findNearby(player, [], [], [at(9, 9)]), folk, "diagonal");
  assert.deepEqual(findNearby(player, [], [], [at(12, 10)]), folk, "two tiles ahead");
  assert.equal(findNearby(player, [], [], [at(8, 10)]), null, "two tiles behind");
  assert.equal(findNearby(player, [], [], [at(13, 10)]), null, "three tiles ahead");
  assert.deepEqual(findNearby(player, at(9, 9)), { kind: "jai" });
  assert.deepEqual(findNearby(player, at(12, 10), [], [at(10, 11)]), folk, "nearest wins");
  assert.deepEqual(findNearby(player, [], [], [at(9, 10), at(11, 10)]), { kind: "folk", index: 1 }, "tie goes to the one ahead");
  assert.deepEqual(findNearby(player, [], [at(11, 10)], [at(12, 10)]), folk, "a person before a cat");
  assert.deepEqual(findNearby(player, [], [at(9, 11)]), { kind: "cat", index: 0 });
  assert.equal(findNearby(player, [], [at(12, 10)]), null, "cats only beside");
  assert.equal(findNearby({ ...player, target: { x: 11, y: 10 } }, at(9, 10)), null, "not while stepping");
});

test("folk: spriteFrame small covers all 4 directions, both frame counts, and ignores poseCol", () => {
  const dirCol = { down: 0, up: 1, left: 2, right: 3 } as const;
  for (const frames of [2, 4] as const) {
    for (const facing of ["down", "up", "left", "right"] as const) {
      const idle = spriteFrame({ kind: "small", sheet: "OldWoman", frames }, facing, false, 1.25, 9);
      assert.deepEqual(idle, {
        image: "small:OldWoman",
        sx: dirCol[facing] * 16,
        sy: 0,
        sw: 16,
        sh: 16,
        dx: 0,
        dy: 0,
      });
      const walk = spriteFrame({ kind: "small", sheet: "OldWoman", frames }, facing, true, 0.375, 9);
      const expectedRow = Math.floor(0.375 * 8) % frames;
      assert.deepEqual(walk, {
        image: "small:OldWoman",
        sx: dirCol[facing] * 16,
        sy: expectedRow * 16,
        sw: 16,
        sh: 16,
        dx: 0,
        dy: 0,
      });
    }
  }
});

test("folk: SMALL_SHEETS PNG files exist with width 64 and height >= frames * 16", () => {
  assert.deepEqual(SMALL_SHEETS, ["OldWoman", "Noble", "OldMan2", "Child", "OldMan3"]);
  for (const f of FOLK) {
    assert.ok(SMALL_SHEETS.includes(f.sheet), `${f.sheet} missing from SMALL_SHEETS`);
    const pngUrl: URL = new URL(`../../../public/lab/town/art/ninja/${f.sheet}.png`, import.meta.url);
    assert.equal(existsSync(pngUrl), true, `missing ${f.sheet}.png`);
    const buf = readFileSync(pngUrl);
    assert.equal(buf.readUInt32BE(16), 64, `${f.sheet}.png width`);
    assert.ok(buf.readUInt32BE(20) >= f.frames * 16, `${f.sheet}.png height < ${f.frames * 16}`);
  }
});

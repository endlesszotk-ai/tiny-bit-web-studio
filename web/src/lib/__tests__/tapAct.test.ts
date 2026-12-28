import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NOTICE_BOARD } from "../../town/bugHunt/questState.ts";
import { drawTapMarker, isTap, nearestFree, onTouchPad, standFor, tapToTile, townTap } from "../../town/tapAct.ts";
import { findPath, guideGoal, makeBlocked } from "../../town/townLogic.ts";
import {
  QUEST_BOARD_GUIDE_ID,
  TOWN_BUILDINGS,
  TOWN_FISH_TANK,
  TOWN_FOUNTAIN,
  TOWN_QUEST_BOARD,
  TOWN_SPAWN,
  TOWN_TILE,
} from "../../town/townMap.ts";

const NO_ACTORS = { jai: { x: 0, y: 0 }, folk: [], cats: [] };

test("isTap: respects 10 CSS px distance and 400 ms duration limits", () => {
  const down = { x: 100, y: 200, t: 1000 };
  assert.equal(isTap(down, { x: 100, y: 200, t: 1000 }), true);
  assert.equal(isTap(down, { x: 109.9, y: 200, t: 1399 }), true);
  assert.equal(isTap(down, { x: 110, y: 200, t: 1100 }), false, "moved exactly 10 px");
  assert.equal(isTap(down, { x: 106, y: 208, t: 1100 }), false, "3-4-5 triangle = 10 px");
  assert.equal(isTap(down, { x: 100, y: 200, t: 1400 }), false, "duration exactly 400 ms");
  assert.equal(isTap(down, { x: 100, y: 200, t: 1500 }), false, "duration > 400 ms");
});

test("tapToTile: accounts for canvas offset, dpr, scale, and camera", () => {
  const rect = { left: 10, top: 20 };
  const cam = { x: TOWN_TILE * 2, y: TOWN_TILE * 3 };
  // At rect origin with dpr=2, scale=4 -> world = cam -> tile (2, 3).
  assert.deepEqual(tapToTile(10, 20, rect, 2, 4, cam), { x: 2, y: 3 });
  // +32 CSS px * 2 dpr / 4 scale = +16 world px = +1 tile.
  assert.deepEqual(tapToTile(42, 84, rect, 2, 4, cam), { x: 3, y: 5 });
  // Half tile inside (3, 4).
  assert.deepEqual(tapToTile(10 + 24, 20 + 48, rect, 2, 4, cam), { x: 2.75, y: 4.5 });
});

test("townTap: hits every target kind and prefers people over doors; building body is ground", () => {
  const inn = TOWN_BUILDINGS.find((b) => b.id === "inn")!;
  const innDoorY = inn.y + inn.h - 1;

  // Person (Jai) over door.
  const jaiAtDoor = { jai: { x: inn.doorX, y: innDoorY }, folk: [], cats: [] };
  const overDoor = townTap({ x: inn.doorX + 0.5, y: innDoorY + 0.5 }, jaiAtDoor);
  assert.deepEqual(overDoor, { kind: "target", target: { kind: "jai" } });

  // Folk hit box: 0.6 sideways, 0.8 above, 0.4 below.
  const folkActors = { jai: { x: 0, y: 0 }, folk: [{ x: 20, y: 20 }], cats: [] };
  assert.deepEqual(townTap({ x: 19.45, y: 19.25 }, folkActors), { kind: "target", target: { kind: "folk", index: 0 } });
  assert.deepEqual(townTap({ x: 21.55, y: 21.35 }, folkActors), { kind: "target", target: { kind: "folk", index: 0 } });
  assert.equal(townTap({ x: 19.3, y: 20.5 }, folkActors).kind, "ground");

  // Cat hit box: 0.3 around.
  const catActors = { jai: { x: 0, y: 0 }, folk: [], cats: [{ x: 25, y: 25 }] };
  assert.deepEqual(townTap({ x: 24.75, y: 24.75 }, catActors), { kind: "target", target: { kind: "cat", index: 0 } });
  assert.equal(townTap({ x: 24.6, y: 25.5 }, catActors).kind, "ground");

  // Door hit.
  const doorHit = townTap({ x: inn.doorX + 0.5, y: innDoorY - 0.5 }, NO_ACTORS);
  assert.equal(doorHit.kind, "target");
  if (doorHit.kind === "target") {
    assert.equal(doorHit.target.kind, "building");
    if (doorHit.target.kind === "building") assert.equal(doorHit.target.building.id, "inn");
  }

  // Rest of building body (roof/side far from door) is ground.
  const roofHit = townTap({ x: inn.x + 0.5, y: inn.y + 0.5 }, NO_ACTORS);
  assert.deepEqual(roofHit, { kind: "ground", tile: { x: inn.x, y: inn.y } });

  // Quest board & notice board.
  assert.deepEqual(
    townTap({ x: TOWN_QUEST_BOARD.x + 0.5, y: TOWN_QUEST_BOARD.y + 0.5 }, NO_ACTORS),
    { kind: "target", target: { kind: "quest-board" } },
  );
  assert.deepEqual(
    townTap({ x: NOTICE_BOARD.x + 0.5, y: NOTICE_BOARD.y + 0.5 }, NO_ACTORS),
    { kind: "target", target: { kind: "notice-board" } },
  );

  // Fountain & fish tank.
  assert.deepEqual(
    townTap({ x: TOWN_FOUNTAIN.x + 1, y: TOWN_FOUNTAIN.y + 1 }, NO_ACTORS),
    { kind: "target", target: { kind: "fountain" } },
  );
  assert.deepEqual(
    townTap({ x: TOWN_FISH_TANK.x + 0.5, y: TOWN_FISH_TANK.y + 0.5 }, NO_ACTORS),
    { kind: "target", target: { kind: "tank" } },
  );

  // Plain ground.
  assert.deepEqual(townTap({ x: 18.2, y: 18.9 }, NO_ACTORS), { kind: "ground", tile: { x: 18, y: 18 } });
});

test("standFor: prefers 4 sides over diagonals, allows own tile, returns null when blocked", () => {
  const target = [{ x: 5, y: 5 }];
  const open = () => false;
  // Already standing beside it -> empty path.
  assert.deepEqual(standFor(target, { x: 5, y: 6 }, open), { tile: { x: 5, y: 6 }, path: [] });

  // Block all 4 orthogonal sides -> picks a diagonal.
  const onlyDiag = (x: number, y: number) =>
    (x === 5 && y === 4) || (x === 5 && y === 6) || (x === 4 && y === 5) || (x === 6 && y === 5) || (x === 5 && y === 5);
  const diag = standFor(target, { x: 5, y: 7 }, onlyDiag);
  assert.ok(diag);
  assert.equal(Math.abs(diag.tile.x - 5), 1);
  assert.equal(Math.abs(diag.tile.y - 5), 1);

  // Completely surrounded -> null.
  const walled = (x: number, y: number) => Math.max(Math.abs(x - 5), Math.abs(y - 5)) <= 1;
  assert.equal(standFor(target, { x: 0, y: 0 }, walled), null);
});

test("nearestFree: handles free, own tile, blocked fallback within 2, and unreachable", () => {
  const open = () => false;
  assert.deepEqual(nearestFree({ x: 5, y: 5 }, { x: 5, y: 5 }, open, 2), { tile: { x: 5, y: 5 }, path: [] });
  assert.deepEqual(nearestFree({ x: 6, y: 5 }, { x: 5, y: 5 }, open, 2), {
    tile: { x: 6, y: 5 },
    path: [{ x: 6, y: 5 }],
  });

  // Tapped tile blocked, adjacent free -> picks closest free tile.
  const singleBlock = (x: number, y: number) => x === 6 && y === 5;
  const near = nearestFree({ x: 6, y: 5 }, { x: 5, y: 5 }, singleBlock, 2);
  assert.deepEqual(near, { tile: { x: 5, y: 5 }, path: [] });

  // Everything within radius 2 blocked -> null.
  const bigBlock = (x: number, y: number) => Math.max(Math.abs(x - 10), Math.abs(y - 10)) <= 2;
  assert.equal(nearestFree({ x: 10, y: 10 }, { x: 0, y: 0 }, bigBlock, 2), null);
});

test("town reachability: every door, board, tank and fountain can be reached from spawn", () => {
  const blocked = makeBlocked([]);
  for (const b of TOWN_BUILDINGS) {
    const goal = guideGoal(b.id);
    assert.ok(goal && findPath(TOWN_SPAWN, goal, blocked), `door ${b.id} reachable`);
  }
  const questGoal = guideGoal(QUEST_BOARD_GUIDE_ID);
  assert.ok(questGoal && findPath(TOWN_SPAWN, questGoal, blocked), "quest-board reachable");
  const noticeGoal = guideGoal("bughunt");
  assert.ok(noticeGoal && findPath(TOWN_SPAWN, noticeGoal, blocked), "notice-board reachable");

  const fountainTiles = Array.from({ length: TOWN_FOUNTAIN.h }, (_, dy) =>
    Array.from({ length: TOWN_FOUNTAIN.w }, (_, dx) => ({ x: TOWN_FOUNTAIN.x + dx, y: TOWN_FOUNTAIN.y + dy })),
  ).flat();
  assert.ok(standFor(fountainTiles, TOWN_SPAWN, blocked), "fountain reachable");

  const tankTiles = Array.from({ length: TOWN_FISH_TANK.w }, (_, dx) => ({
    x: TOWN_FISH_TANK.x + dx,
    y: TOWN_FISH_TANK.y,
  }));
  assert.ok(standFor(tankTiles, TOWN_SPAWN, blocked), "fish tank reachable");
});

test("drawTapMarker: draws four 2x2 #f4ebd8 corner dots with #292d32 edge and no blink with reduced motion", () => {
  const drawCalls = (clock: number, reduced: boolean) => {
    const rects: { fill: string; alpha: number; x: number; y: number; w: number; h: number }[] = [];
    const ctx = {
      fillStyle: "",
      globalAlpha: 1,
      fillRect(x: number, y: number, w: number, h: number) {
        rects.push({ fill: String(this.fillStyle), alpha: this.globalAlpha, x, y, w, h });
      },
    };
    drawTapMarker(ctx, { x: 2, y: 3 }, clock, reduced);
    return rects;
  };

  const a = drawCalls(0, true);
  const b = drawCalls(0.6, true);
  assert.equal(a.length, 8);
  assert.deepEqual(a, b, "steady with reduced motion");
  assert.equal(a.filter((r) => r.fill === "#292d32" && r.w === 4 && r.h === 4).length, 4);
  assert.equal(a.filter((r) => r.fill === "#f4ebd8" && r.w === 2 && r.h === 2).length, 4);

  const c = drawCalls(0.6, false);
  assert.ok(c[0].alpha < 1, "blinks when reduced motion is off");
});

test("TownScene source: handleTap never calls pressB or startAttack", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const start = src.indexOf("const handleTap = useCallback(");
  assert.ok(start >= 0, "handleTap exists");
  const end = src.indexOf("const onCanvasPointerDown", start);
  const body = src.slice(start, end);
  assert.doesNotMatch(body, /\bpressB\b/);
  assert.doesNotMatch(body, /\bstartAttack\b/);
  assert.match(body, /never|return;/);
});

test("onTouchPad: hits stick and A/B boxes, ignores gaps, map, zero-size box and null pad", () => {
  const box = (left: number, top: number, width: number, height: number) => ({
    getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height }),
  });
  const check = (pad: object | null, x: number, y: number): boolean =>
    Reflect.apply(onTouchPad, undefined, [pad, x, y]);
  const pad = { children: [box(16, 600, 140, 180), box(210, 670, 134, 112)] };
  assert.equal(check(pad, 80, 690), true, "stick zone");
  assert.equal(check(pad, 250, 720), true, "A/B zone");
  assert.equal(check(pad, 180, 700), false, "between zones");
  assert.equal(check(pad, 180, 300), false, "on the map");
  const hidden = { children: [box(0, 0, 0, 0)] };
  assert.equal(check(hidden, 0, 0), false, "zero-size box");
  assert.equal(check(null, 80, 690), false, "null pad");
});

test("TownScene and RoomScene source: handleTap ignores taps on touch pad after closeDialog and before tapToTile", () => {
  for (const rel of ["../../components/town/TownScene.tsx", "../../components/town/RoomScene.tsx"]) {
    const src = readFileSync(new URL(rel, import.meta.url), "utf8");
    const start = src.indexOf("const handleTap = useCallback(");
    assert.ok(start >= 0, `${rel}: handleTap exists`);
    const end = src.indexOf("const onCanvasPointerDown", start);
    assert.ok(end > start, `${rel}: onCanvasPointerDown exists after handleTap`);
    const body = src.slice(start, end);
    const guard = body.indexOf("onTouchPad(padRef.current, clientX, clientY)");
    const close = body.indexOf("closeDialog()");
    const convert = body.indexOf("tapToTile(");
    assert.ok(guard >= 0, `${rel}: calls onTouchPad`);
    assert.ok(close >= 0 && guard > close, `${rel}: onTouchPad comes after closeDialog()`);
    assert.ok(convert >= 0 && guard < convert, `${rel}: onTouchPad comes before tapToTile(`);
  }
});

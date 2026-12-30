import assert from "node:assert/strict";
import test from "node:test";
import {
  JAI_START,
  JAI_WANDER_ZONE,
  TOWN_BUILDINGS,
  TOWN_COLS,
  TOWN_PROPS,
  propSpan,
  TOWN_GUIDE,
  TOWN_ROWS,
  TOWN_SIGNS,
  TOWN_SPAWN,
  cornerMask,
  doorApproach,
  doorCentres,
  groundTileFor,
  isTownTileSolid,
  reachableFrom,
  LABEL_MAX_RATIO,
  SIGN_SCALE,
  QUEST_BOARD_GUIDE_ID,
  TOWN_QUEST_BOARD,
  GALLERY_BUILDING_ID,
} from "../../town/townMap.ts";
import {
  actionTarget,
  autoWalkStep,
  CAT_WANDER,
  computePixelScale,
  padCameraBias,
  townPixelScale,
  createWalker,
  findInteraction,
  findPath,
  guideGoal,
  isIPad,
  makeBlocked,
  parseTownDebug,
  seasonForMonth,
  solidTiles,
  stepWalker,
  stepWander,
  timeOfDayForHour,
  type WanderState,
} from "../../town/townLogic.ts";
import { RESUME_PLACEHOLDER, SHOW_RESUME, JAI_RANDOM_LINES, actionPrompt, pickJaiLine, promptFor } from "../../town/townDialog.ts";
import { NOTICE_BOARD } from "../../town/bugHunt/questState.ts";
import * as townLogic from "../../town/townLogic.ts";
import * as townMap from "../../town/townMap.ts";
import { CAT_ZONE } from "../../town/townAnchors.ts";
import { AUTO_WALK_TAG, CAT_FRAME, CAT_FRAMES, CAT_SRC_FRAME, HERO_CHOICES, JAI_NAME_TAG, JAI_SPRITE, PUNY_SCALE, TOWN_CATS, figureScale, spriteFrame, suitSprite } from "../../town/townCast.ts";
import { catCoatColor, lampOffColor, makePunyJaiSheet, makePunySuitSheet, shrinkStrip, snowColor } from "../../town/townRecolor.ts";
import { CAT_PALETTE, CAT_VIEW_FRAMES, CAT_VIEW_H, CAT_VIEW_STRIPS, CAT_VIEW_W, catViewStrip } from "../../town/townCatFrames.ts";
import { BAKERY_PLAQUE, BUILDING_DECOR, CAFE_AWNING, LIBRARY_WINDOWS, cafeSprite, GUILD_DOOR, GUILD_FRAME_W, gallerySprite, guildSprite, iconArt,litWindows, paintBookWindows, signArt, stampArt } from "../../town/townDecor.ts";
import { readFileSync, existsSync } from "node:fs";
import { labelFamily, labelUnitFor, steamPuffs } from "../../town/townRenderer.ts";
import { LOADING_LINES, LOADING_MS, loadingLineIndex, loadingProgress } from "../../town/townLoading.ts";

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

test("town: spawn and Jai start are walkable", () => {
  assert.equal(isTownTileSolid(TOWN_SPAWN.x, TOWN_SPAWN.y), false);
  assert.equal(isTownTileSolid(JAI_START.x, JAI_START.y), false);
});

test("town: every door can be reached from the spawn", () => {
  const reach = reachableFrom(TOWN_SPAWN);
  for (const b of TOWN_BUILDINGS) {
    const a = doorApproach(b);
    assert.ok(reach.has(`${a.x},${a.y}`), `${b.id} door approach ${a.x},${a.y} unreachable`);
    assert.ok(b.doorX >= b.x && b.doorX < b.x + b.w, `${b.id} door outside footprint`);
  }
});

test("town: every site section has exactly one building", () => {
  const sections = TOWN_BUILDINGS.map((b) => b.section).filter(Boolean);
  assert.deepEqual([...sections].sort(), ["about", "career", "contact", "resume", "services", "works"]);
});

test("town: expanded 42x29 map, every section door within a short walk from spawn", () => {
  // Expanded layout (Owner, 2026-12-26).
  assert.ok(TOWN_COLS * TOWN_ROWS <= 42 * 29, "map grew");
  for (const b of TOWN_BUILDINGS) {
    if (!b.section) continue;
    const a = doorApproach(b);
    const steps = Math.abs(a.x - TOWN_SPAWN.x) + Math.abs(a.y - TOWN_SPAWN.y);
    assert.ok(steps <= 28, `${b.id} is ${steps} tiles away`);
  }
});

test("town: each name board belongs to one building and hangs within its height, clear of the door", () => {
  // Eight building boards (the gallery since 2026-12-24, Jai's tarot tent since 2026-12-28); no plaza sign.
  assert.equal(TOWN_SIGNS.length, 8);
  assert.ok(!TOWN_SIGNS.some((sg) => sg.titleTh === "จัตุรัส"));
  assert.equal(new Set(TOWN_SIGNS.map((sg) => sg.buildingId)).size, TOWN_SIGNS.length, "one board per building");
  for (const sg of TOWN_SIGNS) {
    const b = TOWN_BUILDINGS.find((x) => x.id === sg.buildingId);
    assert.ok(b, `${sg.titleTh} names no building`);
    // The board is 18 font px high plus its outline, at most 0.75 world px per font px, times SIGN_SCALE.
    const half = 7.5 * SIGN_SCALE;
    assert.ok(sg.up + half < b.h * 16, `${sg.titleTh} board above its building`);
    // Emblems (beer mug, letter, book plaques) reach 36 px up: the board stays off them (Owner, 2026-12-24).
    const emblem = ["inn", "post", "library"].includes(b.id) ? 36 : 28;
    assert.ok(sg.up - half > emblem, `${sg.titleTh} board over the door or an emblem`);
    assert.ok(sg.boardW * LABEL_MAX_RATIO * SIGN_SCALE <= b.w * 16, `${sg.titleTh} board wider than its building`);
    // Name only (Owner, 2026-12-17): one short line.
    assert.ok(sg.titleTh.length > 0 && sg.titleTh.length <= 16);
  }
});

test("walker: the street is clear where the sign posts used to stand", () => {
  // (6,17) replaces (6,16), which is now the shop's bottom-right corner on 42x29 (Owner, 2026-12-26).
  for (const [x, y] of [[7, 9], [14, 9], [20, 9], [26, 9], [6, 17], [21, 17], [27, 19]]) {
    assert.equal(isTownTileSolid(x, y), false, `${x},${y} is still solid`);
  }
});

test("career building: the coffee shop is open (no scaffolding), its guide entry says what it holds", () => {
  // Owner, 2026-12-17: "ร้านกาแฟมีเพื่อการนี้" (the coffee-career history).
  const career = TOWN_BUILDINGS.find((b) => b.section === "career");
  assert.ok(career && !career.underConstruction);
  assert.equal(TOWN_GUIDE.find((g) => g.buildingId === career.id)?.purposeTh, "ประวัติงานสายกาแฟ");
  assert.match(RESUME_PLACEHOLDER, /^\[ตัวอย่าง\]/);
});

test("library: resume hidden for now (Owner 2026-12-17), tech and process stay", () => {
  assert.equal(SHOW_RESUME, false);
  const library = TOWN_GUIDE.find((g) => g.buildingId === "library");
  assert.ok(library && !/เรซูเม่|ประวัติการทำงาน/.test(library.purposeTh));
  const home = readFileSync(new URL("../../components/home/PortfolioHome.tsx", import.meta.url), "utf8");
  // Every ResumePanel use sits behind the flag, in the window and in the list view.
  assert.equal((home.match(/<ResumePanel \/>/g) ?? []).length, 2);
  assert.equal((home.match(/\{SHOW_RESUME && \(/g) ?? []).length, 2);
  assert.match(home, /SHOW_RESUME \? "เทคโนโลยี ขั้นตอนงาน และเรซูเม่" : "เทคโนโลยีและวิธีทำงาน"/);
});

test("guide: one entry per section building, the tarot tent, the quest board and the gallery; auto-walk reaches each without warping", () => {
  const guideIds = [...TOWN_BUILDINGS.filter((b) => b.section).map((b) => b.id), "jai-house", QUEST_BOARD_GUIDE_ID, GALLERY_BUILDING_ID].sort();
  assert.deepEqual(TOWN_GUIDE.map((g) => g.buildingId).sort(), guideIds);
  const blocked = makeBlocked([]);
  for (const g of TOWN_GUIDE) {
    const goal = guideGoal(g.buildingId)!;
    const path = findPath(TOWN_SPAWN, goal, blocked);
    assert.ok(path && path.length > 0, `${g.buildingId} has no path`);
    // Simulate the scene's loop: hold the auto-walk direction each frame.
    let w = createWalker(TOWN_SPAWN, "up");
    let rest = path!;
    let t = 0;
    for (; t < 20; t += 1 / 60) {
      const step = autoWalkStep(w, rest);
      rest = step.path;
      if (!step.dir && !w.target) break;
      const before = w;
      w = stepWalker(w, step.dir, 1 / 60, blocked);
      for (const p of [w.tile, w.target].filter(Boolean)) assert.equal(blocked(p!.x, p!.y), false, "walked on a solid tile");
      // Moves one tile at a time (no jumps).
      assert.ok(Math.abs(w.tile.x - before.tile.x) + Math.abs(w.tile.y - before.tile.y) <= 1);
    }
    assert.deepEqual(w.tile, goal, `${g.buildingId}: stopped at ${w.tile.x},${w.tile.y}`);
    assert.ok(t < 20);
  }
  assert.equal(AUTO_WALK_TAG, "เดินอัตโนมัติ");
});

test("findPath: shortest, avoids blocked tiles, null when walled off", () => {
  const wall = (x: number, y: number) => x === 2 && y !== 4;
  const path = findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, (x, y) => wall(x, y) || x < 0 || y < 0 || x > 5 || y > 5);
  assert.ok(path);
  assert.ok(path!.every((p) => !wall(p.x, p.y)));
  assert.deepEqual(path![path!.length - 1], { x: 4, y: 0 });
  assert.equal(path!.length, 12);
  assert.deepEqual(findPath({ x: 1, y: 1 }, { x: 1, y: 1 }, () => false), []);
  assert.equal(findPath({ x: 0, y: 0 }, { x: 4, y: 0 }, (x, y) => x === 2 || x < 0 || y < 0 || x > 5 || y > 5), null);
});

test("town: outside the map is solid", () => {
  assert.equal(isTownTileSolid(-1, 5), true);
  assert.equal(isTownTileSolid(TOWN_COLS, 5), true);
  assert.equal(isTownTileSolid(5, TOWN_ROWS), true);
});

test("town: autotile picks plain tiles away from edges and corner tiles at edges", () => {
  assert.equal(cornerMask(true, false, false, true), 9);
  // Middle of the plaza: plain cobble.
  assert.ok([8, 9, 10].includes(groundTileFor(19, 19).index));
  // Grass left of the plaza's west edge touches cobble: a path_grass corner tile.
  const edge = groundTileFor(12, 14);
  assert.ok(edge.index >= 32 && edge.index < 48, `got ${edge.index}`);
  // Pond centre is open water, its corner a shore tile.
  assert.equal(groundTileFor(6, 22).set, "water");
  assert.notEqual(groundTileFor(4, 20).index, 0);
});

test("walker: walks a tile, keeps facing after bumping a wall", () => {
  const open = () => false;
  let w = createWalker({ x: 5, y: 5 }, "down");
  w = stepWalker(w, "right", 0.1, open, 5);
  assert.deepEqual(w.target, { x: 6, y: 5 });
  w = stepWalker(w, null, 1, open, 5);
  assert.deepEqual(w.tile, { x: 6, y: 5 });
  assert.equal(w.target, null);
  const wall = (x: number) => x === 7;
  w = stepWalker(w, "right", 0.1, wall, 5);
  assert.equal(w.target, null);
  assert.equal(w.facing, "right");
  w = stepWalker(w, null, 0.1, wall, 5);
  assert.equal(w.facing, "right");
});

test("interaction: standing at a door approach opens that building", () => {
  for (const b of TOWN_BUILDINGS) {
    const p = createWalker(doorApproach(b), "up");
    const hit = findInteraction(p, []);
    assert.equal(hit?.kind, "building");
    assert.equal(hit && hit.kind === "building" ? hit.building.id : null, b.id);
  }
  const p = createWalker({ x: 10, y: 10 }, "right");
  assert.equal(findInteraction(p, [{ x: 11, y: 10 }])?.kind, "jai");
  assert.equal(findInteraction(p, [], [[{ x: 3, y: 3 }], [{ x: 11, y: 10 }]])?.kind, "cat");
});

test("pier fishing: now pond on pier and (12,23) left, yields only when facing a person", () => {
  const { actionTarget, pierCameraLift } = townLogic;
  for (const x of [9, 10, 11]) {
    const onPier = createWalker({ x, y: 23 }, "down");
    assert.deepEqual(findInteraction(onPier, []), { kind: "pond", now: true });
    assert.deepEqual(actionTarget(onPier, [{ x: 12, y: 23 }]), { kind: "pond", now: true });
    assert.equal(pierCameraLift(x, 23), 64);
  }
  const shoreLeft = createWalker({ x: 12, y: 23 }, "left");
  assert.deepEqual(findInteraction(shoreLeft, []), { kind: "pond", now: true });
  assert.deepEqual(actionTarget(shoreLeft, [{ x: 12, y: 22 }]), { kind: "pond", now: true });
  assert.equal(pierCameraLift(12, 23), 64);
  assert.equal(pierCameraLift(13, 23), 24);
  assert.equal(pierCameraLift(13, 20), 0);

  const shoreUp = createWalker({ x: 12, y: 23 }, "up");
  assert.equal(findInteraction(shoreUp, []), null);
  const facingJai = createWalker({ x: 11, y: 23 }, "right");
  assert.deepEqual(actionTarget(facingJai, [{ x: 12, y: 23 }]), { kind: "jai" });
});

test("cats: start on open ground, wander slowly, stay in town and off solid tiles", () => {
  assert.ok(TOWN_CATS.length >= 2);
  const zone = CAT_ZONE;
  const blocked = makeBlocked([]);
  for (const [i, c] of TOWN_CATS.entries()) {
    assert.equal(isTownTileSolid(c.start.x, c.start.y), false);
    const rand = seeded(100 + i);
    let s: WanderState = { walker: createWalker(c.start), wait: 0, stepsLeft: 0, dir: null, paused: false };
    for (let k = 0; k < 3000; k += 1) {
      s = stepWander(s, 0.05, zone, blocked, rand, CAT_WANDER);
      for (const t of [s.walker.tile, s.walker.target].filter(Boolean)) assert.equal(blocked(t!.x, t!.y), false);
    }
  }
  assert.ok(CAT_WANDER.speed < 2.5);
  for (const coat of ["ginger", "grey", "tuxedo"] as const) {
    for (const f of ["left", "right", "up", "down"] as const) {
      for (const moving of [true, false]) {
        const fr = spriteFrame({ kind: "cat", coat }, f, moving, 3.7);
        assert.ok(fr.sx >= 0 && fr.sx + fr.sw <= CAT_FRAMES * CAT_FRAME.w && fr.sw === CAT_FRAME.w && fr.sh === CAT_FRAME.h, `${coat} ${f}`);
        assert.ok(fr.dx >= 0 && fr.dx + fr.sw <= 16 && fr.dy >= 0 && fr.dy + fr.sh <= 16, "inside its tile");
        assert.equal(fr.image, `cat:${coat}:${moving ? "walk" : "idle"}_${f}`, "faces the way it walks, like the heroes");
      }
    }
  }
  assert.deepEqual(catCoatColor("grey")([0xd0, 0x80, 0x3a]), [0x8c, 0x8c, 0x96]);
  assert.equal(catCoatColor("tuxedo")([0x1c, 0x12, 0x22]), null, "outline kept");
});

test("Jai wanders inside the zone and never onto blocked tiles", () => {
  const rand = seeded(42);
  const player = { x: JAI_START.x + 1, y: JAI_START.y };
  const blocked = makeBlocked([player]);
  let s: WanderState = { walker: createWalker(JAI_START), wait: 0, stepsLeft: 0, dir: null, paused: false };
  const z = JAI_WANDER_ZONE;
  for (let i = 0; i < 4000; i += 1) {
    s = stepWander(s, 0.05, z, blocked, rand);
    for (const t of [s.walker.tile, s.walker.target].filter(Boolean)) {
      assert.ok(t!.x >= z.x0 && t!.x <= z.x1 && t!.y >= z.y0 && t!.y <= z.y1, "left zone");
      assert.equal(blocked(t!.x, t!.y), false, "on a blocked tile");
    }
  }
});

test("time of day and season", () => {
  assert.equal(timeOfDayForHour(6), "dawn");
  assert.equal(timeOfDayForHour(12), "day");
  assert.equal(timeOfDayForHour(18), "evening");
  assert.equal(timeOfDayForHour(23), "night");
  assert.equal(timeOfDayForHour(3), "night");
  assert.equal(seasonForMonth(11), "winter");
  assert.equal(seasonForMonth(0), "winter");
  assert.equal(seasonForMonth(3), "spring");
  assert.equal(seasonForMonth(6), "summer");
  assert.equal(seasonForMonth(9), "autumn");
});

test("debug query forces time and season, ignores junk", () => {
  assert.deepEqual(parseTownDebug("?time=night&season=winter"), { time: "night", season: "winter", diag: false });
  assert.deepEqual(parseTownDebug("?time=noon&season=<b>"), { time: null, season: null, diag: false });
});

test("debug query turns the diagnostic readout on only for diag=1", () => {
  assert.equal(parseTownDebug("?diag=1").diag, true);
  for (const search of ["", "?diag", "?diag=0", "?diag=true", "?diag=11"]) {
    assert.equal(parseTownDebug(search).diag, false, search);
  }
});

test("canvas ratio: touch screens over the pixel budget drop by a whole factor", () => {
  const { canvasPixelRatio, MAX_TOUCH_CANVAS_PIXELS } = townLogic;
  assert.equal(canvasPixelRatio(1280, 800, 2, true), 1);
  assert.equal(canvasPixelRatio(1280, 800, 2, false), 2);
  assert.equal(canvasPixelRatio(412, 915, 2.625, true), 1.3125);
  assert.equal(canvasPixelRatio(1280, 800, 0, true), 1);
  assert.equal(canvasPixelRatio(1280, 800, Number.NaN, false), 1);
  const big = canvasPixelRatio(2732, 2048, 2, true);
  assert.equal(big, 2 / 3);
  assert.ok(2732 * 2048 * big * big <= MAX_TOUCH_CANVAS_PIXELS);
});

test("town renderer: the hit-flash scratch canvas is CPU-backed", () => {
  // Owner 2026-12-22: brief flickers on an Android tablet during Bug Hunt.
  const renderer = readFileSync(new URL("../../town/townRenderer.ts", import.meta.url), "utf8");
  const start = renderer.indexOf("function drawFlashed");
  const body = renderer.slice(start, renderer.indexOf("\n}\n", start));
  assert.match(body, /getContext\("2d", \{ willReadFrequently: true \}\)/);
});

test("fight buttons and town canvas keep off the tablet GPU", () => {
  // Owner 2026-12-22: the tablet lost its GPU context as a Bug Hunt fight began.
  const css = readFileSync(new URL("../../components/town/TouchControls.module.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /conic-gradient/);
  assert.doesNotMatch(css, /mask/);
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /canvas\.getContext\("2d", \{ willReadFrequently: cpu \}\)/);
});

test("stick and buttons show only where a finger can use them, a touch laptop included", () => {
  // Owner 2026-12-25. One place decides: .pad sits on the same element and must not set display.
  const read = (file: string) => readFileSync(new URL(`../../components/town/${file}`, import.meta.url), "utf8");
  const touch = read("TouchControls.module.css");
  assert.match(touch, /\n\.root \{\s*display: none;/);
  assert.match(touch, /@media \(any-pointer: coarse\) \{\s*\.root \{\s*display: flex;\s*\}/);
  const scene = read("TownScene.module.css");
  const pad = [...scene.matchAll(/\.pad \{([^}]*)\}/g)];
  assert.equal(pad.length, 1);
  assert.doesNotMatch(pad[0][1], /display:/);
  for (const css of [scene, read("RoomScene.module.css")]) assert.ok(!css.includes("(pointer: coarse)"));
});

test("pixel scale is an integer and at least 1", () => {
  for (const [w, h] of [[1080, 2340], [750, 1334], [1920, 1080], [2560, 1440], [300, 200]]) {
    const s = computePixelScale(w, h, 16);
    assert.ok(Number.isInteger(s) && s >= 1);
  }
  // A 1080 px wide phone shows at least 11 tiles across.
  assert.ok(1080 / (computePixelScale(1080, 2340, 16) * 16) >= 11);
});

test("townPixelScale: upright-iPad default zoom across screens and map-cover limit", () => {
  const cases: [number, number, number, number][] = [
    // upright tablets
    [820, 1180, 820, 3],
    [800, 1145, 800, 3],
    [744, 1040, 744, 3],
    [1536, 1860, 768, 5],
    [1024, 1290, 1024, 3],
    [1640, 2220, 820, 6],
    // sideways tablets
    [1180, 750, 750, 2],
    [1228, 715, 715, 2],
    [2048, 1400, 700, 5],
    [1366, 950, 950, 3],
    // phones upright
    [1170, 1980, 390, 5],
    [1080, 2150, 360, 5],
    [1290, 2200, 430, 6],
    [750, 1200, 375, 3],
    [640, 1000, 320, 3],
    // phone sideways
    [2532, 1020, 340, 5],
    [2340, 900, 300, 4],
    // computers
    [1920, 950, 950, 3],
    [2560, 1300, 1300, 4],
    [1920, 885, 590, 3],
    [1366, 650, 650, 2],
  ];
  for (const [w, h, cssShort, expected] of cases) {
    const s = townPixelScale(w, h, cssShort);
    assert.equal(s, expected, `${w}x${h} (cssShort ${cssShort})`);
    assert.ok(Number.isInteger(s) && s >= 1);
    assert.ok(w / (s * 16) <= 43.5, `${w}x${h}: width ${w / (s * 16)} > 43.5`);
    assert.ok(h / (s * 16) <= 30.5, `${w}x${h}: height ${h / (s * 16)} > 30.5`);
  }
  const uw = townPixelScale(3440, 1300, 1300);
  assert.ok(Number.isInteger(uw) && uw >= 1);
  assert.ok(3440 / (uw * 16) <= 43.5);
  assert.ok(1300 / (uw * 16) <= 30.5);
});

test("townPixelScale: upright iPad keeps pre-W-48 scale; isIPad detects iPad and iPadOS Safari", () => {
  const cases: [number, number, number, number][] = [
    [744, 1040, 744, 2],
    [810, 990, 810, 2],
    [1536, 1860, 768, 5],
    [820, 1180, 820, 3],
  ];
  for (const [w, h, cssShort, expected] of cases) {
    assert.equal(townPixelScale(w, h, cssShort, true), expected, `${w}x${h} (cssShort ${cssShort}, ipad)`);
  }
  assert.equal(townPixelScale(1180, 750, 750, true), 2);
  assert.equal(townPixelScale(1180, 750, 750, true), townPixelScale(1180, 750, 750));

  assert.equal(isIPad("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", 5), true);
  assert.equal(isIPad("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
  assert.equal(isIPad("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
  assert.equal(isIPad("Mozilla/5.0 (Linux; Android 14; Pixel Tablet)", 5), false);
  assert.equal(isIPad("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), false);
});

test("Jai lines: the Owner's approved lines, never the same line twice in a row", () => {
  // Approved 2026-12-17 ("ใช้ตามนี้ทุกข้อความ"); line 8 (pixel by pixel) cut ("ตัดข้อ 8 ทิ้ง").
  assert.equal(JAI_RANDOM_LINES.length, 9);
  for (const l of JAI_RANDOM_LINES) {
    assert.ok(l.length > 0 && !l.includes("[ตัวอย่าง]"));
    assert.ok(!l.includes("ทีละพิกเซล"), "cut line 8 is back");
  }
  const rand = seeded(7);
  let last: number | null = null;
  for (let i = 0; i < 50; i += 1) {
    const next = pickJaiLine(last, rand);
    assert.notEqual(next, last);
    last = next;
  }
});

test("cast: Puny heroes only; Jai is Puny with the name tag", () => {
  assert.ok(HERO_CHOICES.length >= 2 && HERO_CHOICES.length <= 4);
  for (const h of HERO_CHOICES) assert.equal(h.sprite.kind, "puny");
  assert.equal(JAI_SPRITE.kind, "puny");
  assert.equal(JAI_NAME_TAG, "จ๋าย Web Dev");
});

test("figure size: the three heroes are drawn 1.1x like Jai, the cat hero, townsfolk and cats as they are", () => {
  assert.equal(PUNY_SCALE, 1.1);
  const [warrior, mage, archer, catHero] = HERO_CHOICES.map((h) => h.sprite);
  for (const sprite of [warrior, mage, archer, JAI_SPRITE, suitSprite(JAI_SPRITE), suitSprite(mage), { kind: "puny", sheet: `${warrior.sheet}:lantern` } as const]) {
    assert.equal(figureScale(sprite), PUNY_SCALE, sprite.sheet);
  }
  assert.equal(figureScale(catHero), 1);
  assert.equal(figureScale(suitSprite(catHero)), 1);
  assert.equal(figureScale({ kind: "small", sheet: "OldWoman", frames: 4 }), 1);
  assert.equal(figureScale({ kind: "cat", coat: "ginger" }), 1);
});

test("sprite frames stay inside their sheets", () => {
  for (const h of [...HERO_CHOICES.map((c) => c.sprite), JAI_SPRITE] as const) {
    for (const f of ["down", "up", "left", "right"] as const) {
      for (const t of [0, 0.3, 1.7, 9.9]) {
        const fr = spriteFrame(h, f, true, t);
        assert.ok(fr.sx >= 0 && fr.sx + fr.sw <= 768 && fr.sy + fr.sh <= 256, `${h.sheet} ${f} ${t}`);
      }
    }
  }
  assert.equal(spriteFrame(JAI_SPRITE, "down", false, 5.5).sx, 0);
});

// Character-Base, facing down, cell (0,0), rows 10–22 (read off the sheet).
const BASE_DOWN = [
  ".............aaaaaa.............",
  "............abccccba............",
  "...........adceccccda...........",
  "...........abfccccfba...........",
  "...........abffffffba...........",
  "...........adgaccagda...........",
  "............agaccaga............",
  "...........afdffffdfa...........",
  "..........afffhhhhfffa..........",
  ".........affabffffbaffa.........",
  ".........afbabbbbbbabfa.........",
  "..........aaadbbbbdaaa..........",
  "............addaadda............",
];
const BASE_COLOURS: Record<string, number[]> = {
  a: [0x04, 0x04, 0x04],
  b: [0xd9, 0x7f, 0x40],
  c: [0xf7, 0xd0, 0x99],
  d: [0xaa, 0x5a, 0x33],
  e: [0xfa, 0xe7, 0xb5],
  f: [0xf6, 0xa9, 0x54],
  g: [0xe8, 0xe8, 0xe8],
  h: [0x84, 0x48, 0x2a],
};

test("Jai sheet: dark brown hair, glasses, black tee, red sneakers, hot coffee mug only", () => {
  const width = 768;
  const data = new Uint8Array(width * 256 * 4);
  BASE_DOWN.forEach((row, r) => {
    [...row].forEach((ch, x) => {
      const c = BASE_COLOURS[ch];
      if (!c) return;
      const i = ((10 + r) * width + x) * 4;
      data.set([...c, 255], i);
    });
  });
  const steam = makePunyJaiSheet({ data, width, height: 256 });
  const px = (x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
  assert.deepEqual(px(15, 11), [0x5b, 0x3a, 0x26], "hair");
  assert.deepEqual(px(13, 15), [0xbc, 0xd6, 0xe0], "glasses lens");
  assert.deepEqual(px(12, 18), [0x2b, 0x2b, 0x33], "black tee");
  assert.deepEqual(px(13, 22), [0xa6, 0x2c, 0x25], "red sneaker");
  // White hot-coffee mug with a handle, upright, no liquid showing
  // (Owner, 2026-12-17: "แก้วกาแฟร้อนมีหูจับสีขาว ไม่ต้องเห็นน้ำในแก้ว").
  const RIM = [0xff, 0xff, 0xff];
  const MUG = [0xf8, 0xf6, 0xf0];
  const SHADE = [0xc9, 0xcc, 0xd2];
  for (let x = 3; x <= 7; x += 1) assert.deepEqual(px(x, 16), RIM, "white rim on top");
  for (let y = 17; y <= 20; y += 1) {
    for (let x = 3; x <= 6; x += 1) assert.deepEqual(px(x, y), MUG, "white mug body, no coffee showing");
    assert.deepEqual(px(7, y), SHADE, "shaded side");
    assert.deepEqual(px(9, y), MUG, "handle, outer side, beside the hand");
  }
  // The handle is on the hand's side (Owner, 2026-12-17): the right hand
  // (screen x 10..11, rows 19..20 in the base) touches the handle's loop.
  assert.deepEqual(px(8, 17), MUG, "handle joins the mug at the top");
  assert.deepEqual(px(8, 20), MUG, "handle joins the mug at the bottom");
  assert.notDeepEqual(px(8, 18), MUG, "hole in the handle");
  assert.notDeepEqual(px(8, 19), MUG, "hole in the handle");
  assert.notDeepEqual(px(2, 18), MUG, "no handle on the far side");
  // Steam rises from just above the rim, centred on the mug.
  assert.deepEqual(steam["0,0"], { x: 5, y: 14 });
  assert.equal(steam["0,192"], undefined, "mug hidden behind the body facing left");
  // No laptop, no camera (Owner, 2026-12-17).
  assert.notDeepEqual(px(23, 18), [0xf2, 0xf2, 0xee], "no laptop");
  assert.notDeepEqual(px(15, 19), [0x8e, 0x98, 0xa2], "no camera");
});

test("gallery host sheet: Jai in the black suit, same head and mug", () => {
  const width = 768;
  const plain = new Uint8Array(width * 256 * 4);
  BASE_DOWN.forEach((row, r) => {
    [...row].forEach((ch, x) => {
      const c = BASE_COLOURS[ch];
      if (c) plain.set([...c, 255], ((10 + r) * width + x) * 4);
    });
  });
  const suited = plain.slice();
  const plainSteam = makePunyJaiSheet({ data: plain, width, height: 256 });
  const suitSteam = makePunyJaiSheet({ data: suited, width, height: 256 }, true);
  const px = (x: number, y: number) => [...suited.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
  assert.deepEqual(px(15, 19), [0x0c, 0x0c, 0x10], "bow tie");
  assert.deepEqual(px(14, 19), [0xff, 0xff, 0xff], "shirt");
  assert.deepEqual(px(13, 20), [0x1c, 0x1c, 0x23], "dark suit");
  assert.deepEqual(suited.slice(0, 17 * width * 4), plain.slice(0, 17 * width * 4), "head unchanged above r = 7");
  // The mug is drawn over the suit, not recoloured by it.
  for (let x = 3; x <= 7; x += 1) assert.deepEqual(px(x, 16), [0xff, 0xff, 0xff], "white rim");
  assert.deepEqual(px(3, 17), [0xf8, 0xf6, 0xf0], "mug body");
  assert.deepEqual(suitSteam, plainSteam);
});

test("gallery suit sheet: black suit, white shirt, bow tie and shoes; head and hands stay the hero's", () => {
  const width = 768;
  const bare = new Uint8Array(width * 256 * 4);
  BASE_DOWN.forEach((row, r) => {
    [...row].forEach((ch, x) => {
      const c = BASE_COLOURS[ch];
      if (c) bare.set([...c, 255], ((10 + r) * width + x) * 4);
    });
  });
  // A hero: the base with a coloured outfit over the torso and legs (rows 9-12).
  const data = bare.slice();
  for (let y = 19; y <= 22; y += 1) {
    for (let x = 13; x <= 18; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] > 0 && data[i] !== 4) data.set([0x62, 0x71, 0x05], i);
    }
  }
  const before = data.slice();
  makePunySuitSheet({ data, width, height: 256 }, { data: bare, width, height: 256 });
  const px = (x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
  assert.deepEqual(px(15, 19), [0x0c, 0x0c, 0x10], "bow tie");
  assert.deepEqual(px(14, 19), [0xff, 0xff, 0xff], "shirt");
  assert.deepEqual(px(13, 19), [0x2b, 0x2b, 0x34], "suit");
  assert.deepEqual(px(13, 20), [0x1c, 0x1c, 0x23], "suit, lower");
  assert.deepEqual(px(13, 22), [0x15, 0x15, 0x1a], "shoe");
  assert.deepEqual(px(10, 19), [0x2b, 0x2b, 0x34], "sleeve");
  assert.deepEqual(px(10, 20), [0xf6, 0xa9, 0x54], "hand stays skin");
  assert.deepEqual(data.slice(0, 17 * width * 4), before.slice(0, 17 * width * 4), "rows above r = 7");
  for (let i = 0; i < data.length; i += 4) {
    const wasBody = before[i + 3] > 0 && !(before[i] === 4 && before[i + 1] === 4 && before[i + 2] === 4);
    if (!wasBody) assert.deepEqual([...data.slice(i, i + 4)], [...before.slice(i, i + 4)]);
  }
});

test("gallery suit: every hero has a suit sheet, worn in the gallery only", () => {
  for (const h of HERO_CHOICES) {
    const suit = suitSprite(h.sprite);
    assert.equal(suit.sheet, `${h.sprite.sheet}:suit`);
    assert.equal(spriteFrame(suit, "down", false, 0).image, `puny:${h.sprite.sheet}:suit`);
  }
  const gallery = readFileSync(new URL("../../components/town/GalleryScene.tsx", import.meta.url), "utf8");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(gallery, /heroSprite: \(heroIndex\) => suitSprite\(/);
  assert.doesNotMatch(scene, /suitSprite/);
});

test("gallery: the chapel is now the photo gallery, its door reachable and its name board on it", () => {
  const gallery = TOWN_BUILDINGS.find((b) => b.id === GALLERY_BUILDING_ID);
  assert.ok(gallery, "gallery exists");
  assert.equal(gallery.nameTh, "แกลเลอรี่");
  assert.equal(gallery.section, null);
  assert.ok(!TOWN_BUILDINGS.some((b) => b.id === "chapel" || String(b.style) === "chapel"), "no chapel left");
  const a = doorApproach(gallery);
  assert.deepEqual(a, { x: gallery.doorX, y: gallery.y + gallery.h });
  assert.ok(reachableFrom(TOWN_SPAWN).has(`${a.x},${a.y}`));
  const sign = TOWN_SIGNS.find((sg) => sg.buildingId === "gallery");
  assert.equal(sign?.titleTh, "แกลเลอรี่");
});

test("gallery sprite: the cross is cleared, the door is left alone", () => {
  const px = { data: new Uint8ClampedArray(72 * 120 * 4).fill(255), width: 72, height: 120 };
  gallerySprite(px);
  const at = (x: number, y: number) => [...px.data.slice((y * 72 + x) * 4, (y * 72 + x) * 4 + 4)];
  for (const [x, y] of [[30, 0], [42, 0], [30, 9], [42, 9]]) assert.equal(at(x, y)[3], 0, `${x},${y}`);
  assert.deepEqual(at(30, 100), [255, 255, 255, 255]);
});

test("loading screen: about three seconds, waits only for real loading", () => {
  assert.equal(LOADING_MS, 3000);
  assert.deepEqual(LOADING_LINES.slice(0, 2), ["กำลังโหลดทรัพยากร", "กำลังโหลดสิ่งก่อสร้าง"]);
  assert.equal(loadingProgress(0, true), 0);
  assert.equal(loadingProgress(1500, true), 0.5);
  assert.equal(loadingProgress(3000, true), 1);
  assert.equal(loadingProgress(5000, false), 0.95);
  assert.equal(loadingLineIndex(0), 0);
  assert.equal(loadingLineIndex(2999), LOADING_LINES.length - 1);
});

test("snow and lamp colour maps", () => {
  assert.notEqual(snowColor([60, 140, 60]), null);
  assert.equal(snowColor([120, 80, 40]), null);
  assert.equal(snowColor([60, 90, 200]), null);
  assert.notEqual(lampOffColor([255, 230, 120]), null);
  assert.equal(lampOffColor([40, 40, 50]), null);
});

test("snow: flakes stay put in the world when the camera scrolls", async () => {
  const { snowDrawPos } = await import("../../town/townRenderer.ts");
  const f = { x: 40, y: 30, r: 1, v: 12 };
  const a = snowDrawPos(f, { x: 0, y: 0, w: 200, h: 120 });
  const b = snowDrawPos(f, { x: 10, y: 6, w: 200, h: 120 });
  assert.deepEqual(a, { x: 40, y: 30 });
  assert.deepEqual(b, { x: 40, y: 30 }, "a small scroll leaves the flake at the same world spot");
  const c = snowDrawPos(f, { x: 100, y: 50, w: 200, h: 120 });
  assert.ok(c.x >= 100 && c.x < 300 && c.y >= 50 && c.y < 170, "always drawn inside the view");
  assert.equal((c.x - 40) % 200, 0, "same world spot, one tile over");
  assert.equal((c.y - 30) % 120, 0);
});

test("cats: pack frames are 20x16 (4 per strip) and are shrunk smaller than a hero", () => {
  assert.equal(CAT_FRAMES * CAT_SRC_FRAME.w, 80, "matches the 80x16 pack strips");
  assert.ok(CAT_FRAME.w < 14 && CAT_FRAME.h < 12, "smaller than the Puny hero body (about 14x14)");
  // Two frames: left a solid red block, right transparent.
  const w = CAT_SRC_FRAME.w * 2;
  const h = CAT_SRC_FRAME.h;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < CAT_SRC_FRAME.w; x += 1) data.set([200, 10, 10, 255], (y * w + x) * 4);
  }
  const out = shrinkStrip({ data, width: w, height: h }, 2, CAT_FRAME.w, CAT_FRAME.h);
  assert.equal(out.width, CAT_FRAME.w * 2);
  assert.equal(out.height, CAT_FRAME.h);
  const at = (x: number, y: number) => Array.from(out.data.slice((y * out.width + x) * 4, (y * out.width + x) * 4 + 4));
  assert.deepEqual(at(0, 0), [200, 10, 10, 255]);
  assert.deepEqual(at(CAT_FRAME.w - 1, CAT_FRAME.h - 1), [200, 10, 10, 255]);
  assert.equal(at(CAT_FRAME.w, 0)[3], 0, "frames do not bleed into each other");
});

test("labels: the canvas family keeps the font list and always has a fallback", () => {
  assert.equal(labelFamily(""), null);
  assert.equal(labelFamily("  "), null);
  assert.equal(labelFamily(" 'taGba', 'taGba Fallback' "), "'taGba', 'taGba Fallback', sans-serif");
  assert.equal(labelFamily("'x', sans-serif"), "'x', sans-serif");
});

test("cats are solid: the hero stops in front of one and auto-walk plans around it", () => {
  const cat = createWalker({ x: 16, y: 16 });
  const blocked = makeBlocked(solidTiles([cat]));
  let hero = createWalker({ x: 16, y: 17 }, "up");
  hero = stepWalker(hero, "up", 0.5, blocked);
  assert.deepEqual(hero.tile, { x: 16, y: 17 }, "walked through a cat");
  assert.equal(hero.target, null);
  const path = findPath({ x: 16, y: 17 }, { x: 16, y: 15 }, blocked);
  assert.ok(path && path.length > 0);
  assert.ok(!path.some((t) => t.x === 16 && t.y === 16), "route goes through the cat");
});

test("coffee shop: the barista / management building is called ร้านกาแฟ everywhere", () => {
  const b = TOWN_BUILDINGS.find((x) => x.id === "career");
  assert.equal(b?.nameTh, "ร้านกาแฟ");
  assert.equal(TOWN_GUIDE.find((g) => g.buildingId === "career")?.nameTh, "ร้านกาแฟ");
  assert.ok(TOWN_SIGNS.some((sg) => sg.titleTh === "ร้านกาแฟ"));
});

test("labels: about 1.5 CSS px per font pixel, sharp, never bigger than 0.75 world px", () => {
  assert.equal(labelUnitFor(1, 4), 2);
  assert.equal(labelUnitFor(2, 6), 3);
  assert.equal(labelUnitFor(3, 6), 4);
  assert.equal(labelUnitFor(3, 9), 5);
  assert.equal(labelUnitFor(1, 1), 1);
  for (const dpr of [1, 1.5, 2, 2.625, 3]) {
    for (const scale of [2, 3, 4, 5, 6, 8, 10]) {
      const u = labelUnitFor(dpr, scale);
      assert.ok(Number.isInteger(u) && u >= 1);
      if (scale >= 2) assert.ok(u / scale <= LABEL_MAX_RATIO);
    }
  }
});

test("mug steam: a few small puffs rise from the rim and fade; still with reduced motion", () => {
  for (const t of [0, 0.3, 0.9, 1.7, 5.2]) {
    const puffs = steamPuffs(t, false);
    assert.equal(puffs.length, 3);
    for (const p of puffs) {
      assert.ok(p.dy <= 0 && p.dy >= -6, "rises at most 6 px");
      assert.ok(Math.abs(p.dx) <= 2, "stays over the mug");
      assert.ok(p.alpha > 0 && p.alpha <= 1);
    }
  }
  // Higher puffs are fainter.
  const ps = steamPuffs(0.4, false).sort((a, b) => b.dy - a.dy);
  assert.ok(ps[0].alpha >= ps[ps.length - 1].alpha);
  assert.deepEqual(steamPuffs(0, true), steamPuffs(9, true));
  assert.notDeepEqual(steamPuffs(0, false), steamPuffs(0.5, false));
});

test("cats: front and back views, 4 frames each, at the side frames' size in the pack's colours", () => {
  assert.equal(CAT_VIEW_W, CAT_FRAME.w);
  assert.equal(CAT_VIEW_H, CAT_FRAME.h);
  for (const key of CAT_VIEW_STRIPS) {
    const frames = CAT_VIEW_FRAMES[key];
    assert.equal(frames.length, CAT_FRAMES, key);
    for (const rows of frames) {
      assert.equal(rows.length, CAT_VIEW_H, key);
      for (const r of rows) {
        assert.equal(r.length, CAT_VIEW_W, `${key}: ${r}`);
        for (const ch of r) assert.ok(ch === "." || CAT_PALETTE[ch], `${key}: unknown colour ${ch}`);
      }
    }
    const strip = catViewStrip(key);
    assert.equal(strip.width, CAT_VIEW_W * CAT_FRAMES);
    assert.equal(strip.height, CAT_VIEW_H);
  }
  // Walking lifts the paws in turn; the front view shows the face, the back none.
  assert.notDeepEqual(CAT_VIEW_FRAMES.walk_down[1], CAT_VIEW_FRAMES.walk_down[3]);
  assert.notDeepEqual(CAT_VIEW_FRAMES.walk_down[0], CAT_VIEW_FRAMES.walk_down[1]);
  assert.ok(CAT_VIEW_FRAMES.walk_down[0].join("").includes("g"), "eyes");
  assert.ok(!CAT_VIEW_FRAMES.walk_up[0].join("").includes("g"), "no eyes from behind");
  // Same colours as the pack cat, so the grey and tuxedo coats recolour them.
  assert.equal(CAT_PALETTE.b, "#d0803a");
  assert.deepEqual(catCoatColor("grey")([0xd0, 0x80, 0x3a]), [0x8c, 0x8c, 0x96]);
});

test("guild sprite: a door where the hero enters, the forge beside it (Owner 2026-12-24)", () => {
  const fill = (w: number, h: number, v: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(v), width: w, height: h });
  const at = (px: { data: Uint8ClampedArray; width: number }, x: number, y: number) => px.data[(y * px.width + x) * 4];
  const shop = fill(GUILD_FRAME_W * 2, 54, 40);
  // The fire of both frames, in the middle of the pack's forge.
  for (const f of [0, GUILD_FRAME_W]) shop.data.fill(200, (42 * shop.width + f + 16) * 4, (42 * shop.width + f + 17) * 4);
  guildSprite(shop, fill(52, 62, 90));
  const D = GUILD_DOOR;
  for (const f of [0, GUILD_FRAME_W]) {
    assert.equal(at(shop, f + D.x + 4, D.y + 6), 90, "the bakery's door");
    assert.equal(at(shop, f + 47, 42), 200, "the fire stands right of it");
    assert.equal(at(shop, f + 16, 42), 40, "and no longer where one walks in");
  }
  const guild = TOWN_BUILDINGS.find((b) => b.id === "guild")!;
  assert.equal(guild.doorPx, D.x + D.w / 2 - 0.5);
  const doors = readFileSync(new URL("../../town/galleryRenderer.ts", import.meta.url), "utf8").match(/const DOORWAYS[\s\S]*?\n\};/)?.[0] ?? "";
  for (const b of TOWN_BUILDINGS.filter((x) => x.id !== "jai-house")) assert.match(doors, new RegExp(`\\n  ${b.id}: `), `${b.id} opens`);
});

const SPRITE_SIZE: Record<string, [number, number]> = { post: [68, 66], library: [68, 66], career: [52, 62] };

test("buildings: each section building has its own look and its pieces fit on its sprite", () => {
  const sprites = TOWN_BUILDINGS.filter((b) => b.section).map((b) => b.sprite);
  assert.equal(new Set(sprites).size, sprites.length, "no two section buildings share a sprite");
  const guild = TOWN_BUILDINGS.find((b) => b.id === "guild")!;
  assert.equal(guild.sprite, "guild");
  assert.equal(guild.frames, 6);
  for (const [id, pieces] of Object.entries(BUILDING_DECOR)) {
    const [w, h] = SPRITE_SIZE[id];
    for (const p of pieces) assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.art.w <= w && p.y + p.art.h <= h, `${id} piece inside the sprite`);
  }
  for (const icon of ["envelope", "book", "cup"] as const) {
    const a = signArt(icon);
    assert.equal(a.w, 16);
    assert.equal(a.h, 13);
    assert.equal(iconArt(icon).w, BAKERY_PLAQUE.w);
    assert.equal(iconArt(icon).h, BAKERY_PLAQUE.h);
  }
  assert.equal(CAFE_AWNING.w, 16);
  // Every sprite file the scene loads is in the repository.
  const loaded = readFileSync(new URL("../../town/townArt.ts", import.meta.url), "utf8");
  for (const m of loaded.matchAll(/^  "([a-z_]+)",$/gm)) {
    assert.ok(existsSync(new URL(`../../../public/lab/town/art/sv/${m[1]}.png`, import.meta.url)), `${m[1]}.png`);
  }
});

function blank(w: number, h: number) {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}

test("library windows are shelves of books; the café gets a brown roof, a cup and lit windows", () => {
  const px = blank(68, 66);
  paintBookWindows(px);
  const at = (x: number, y: number) => Array.from(px.data.slice((y * px.width + x) * 4, (y * px.width + x) * 4 + 4));
  for (const win of LIBRARY_WINDOWS) {
    const mid = win.y + Math.floor(win.h / 2);
    assert.deepEqual(at(win.x, mid), [0x6a, 0x42, 0x34, 255], "shelf");
    const colours = new Set<string>();
    for (let x = win.x; x < win.x + win.w; x += 1) colours.add(at(x, win.y + win.h - 1).join(","));
    assert.ok(colours.size >= 4, "several book colours");
  }
  const cafe = blank(52, 62);
  cafe.data.set([0xc8, 0x84, 0x3a, 255], 0);
  cafe.data.set([0x26, 0x30, 0x68, 255], 4);
  cafeSprite(cafe, false);
  assert.deepEqual(Array.from(cafe.data.slice(0, 4)), [0x8a, 0x5a, 0x3a, 255], "roof turned coffee brown");
  assert.deepEqual(Array.from(cafe.data.slice(4, 8)), [0x26, 0x30, 0x68, 255], "day windows unchanged");
  let white = 0;
  for (let y = BAKERY_PLAQUE.y; y < BAKERY_PLAQUE.y + BAKERY_PLAQUE.h; y += 1) {
    for (let x = BAKERY_PLAQUE.x; x < BAKERY_PLAQUE.x + BAKERY_PLAQUE.w; x += 1) {
      const i = (y * 52 + x) * 4;
      if (cafe.data[i] === 0xf0 && cafe.data[i + 1] === 0xf0 && cafe.data[i + 2] === 0xf6) white += 1;
    }
  }
  assert.ok(white >= 8, "a white cup on the plaque");
  const night = blank(2, 1);
  night.data.set([0x26, 0x30, 0x68, 255], 0);
  litWindows(night);
  assert.deepEqual(Array.from(night.data.slice(0, 4)), [0xf0, 0xa8, 0x48, 255]);
  const s = blank(20, 20);
  stampArt(s, signArt("envelope"), -4, 10);
  assert.equal(s.data.length, 20 * 20 * 4, "stamping off the edge is clipped");
});

test("props: the quest board, flag, parcels and café table are solid, chairs are walkable, and every door is reachable", () => {
  for (const kind of ["quest-board", "flag", "parcels", "cafe-table"] as const) {
    const p = TOWN_PROPS.find((q) => q.kind === kind);
    assert.ok(p, kind);
    for (let i = 0; i < propSpan(kind); i += 1) assert.equal(isTownTileSolid(p!.x + i, p!.y), true, `${kind} +${i}`);
  }
  for (const kind of ["chair-right", "chair-up"] as const) {
    const p = TOWN_PROPS.find((q) => q.kind === kind);
    assert.ok(p, kind);
    for (let i = 0; i < propSpan(kind); i += 1) assert.equal(isTownTileSolid(p!.x + i, p!.y), false, `${kind} +${i}`);
  }
  assert.equal(propSpan("quest-board"), 2);
  const reach = reachableFrom(TOWN_SPAWN);
  for (const b of TOWN_BUILDINGS) {
    const a = doorApproach(b);
    assert.ok(reach.has(`${a.x},${a.y}`), `${b.id} door reachable`);
  }
});

test("doors: each drawn door is centred on its door tile and you talk to it from the tile right below", () => {
  for (const b of TOWN_BUILDINGS) {
    const { door, tile } = doorCentres(b);
    assert.ok(Math.abs(door - tile) <= 0.5, `${b.id}: door centre ${door} vs tile centre ${tile}`);
    assert.ok(b.doorX >= b.x && b.doorX < b.x + b.w, `${b.id}: door inside the building`);
    const a = doorApproach(b);
    assert.deepEqual(a, { x: b.doorX, y: b.y + b.h }, `${b.id}: hotspot directly below the door`);
    assert.equal(isTownTileSolid(b.doorX, b.y + b.h - 1), true, `${b.id}: door tile is the building's front row`);
    assert.equal(isTownTileSolid(a.x, a.y), false, `${b.id}: hotspot is walkable`);
    const facing = (x: number, y: number) => ({ ...createWalker({ x, y }), facing: "up" as const });
    const hit = findInteraction(facing(a.x, a.y), []);
    assert.equal(hit && hit.kind === "building" ? hit.building.id : null, b.id);
    assert.deepEqual(guideGoal(b.id), a, `${b.id}: auto-walk stops on the hotspot`);
  }
});

test("doors: each opens from its whole zone, 3 wide and 2 deep, facing any way (Owner 2026-12-24)", () => {
  const opened = (x: number, y: number, facing: "up" | "down" | "left" | "right") => {
    const hit = findInteraction(createWalker({ x, y }, facing), []);
    return hit && hit.kind === "building" ? hit.building.id : null;
  };
  const facings = ["up", "down", "left", "right"] as const;
  for (const b of TOWN_BUILDINGS) {
    const a = doorApproach(b);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [0, 1]) {
        if (isTownTileSolid(a.x + dx, a.y + dy)) continue;
        for (const facing of facings) assert.equal(opened(a.x + dx, a.y + dy, facing), b.id, `${b.id} +${dx},${dy} ${facing}`);
      }
    }
    const outside = [
      ...[-1, 0, 1, 2].flatMap((dy) => [{ x: a.x - 2, y: a.y + dy }, { x: a.x + 2, y: a.y + dy }]),
      ...[-1, 0, 1].flatMap((dx) => [{ x: a.x + dx, y: a.y - 1 }, { x: a.x + dx, y: a.y + 2 }]),
    ];
    for (const t of outside) {
      assert.equal(townLogic.doorZone(b, t), false, `${b.id}: ${t.x},${t.y} is outside the zone`);
      for (const facing of facings) assert.notEqual(opened(t.x, t.y, facing), b.id, `${b.id} from ${t.x},${t.y}`);
    }
  }
});

test("action zones: no tile belongs to two doors or boards", () => {
  const q = TOWN_QUEST_BOARD;
  const n = NOTICE_BOARD;
  for (let y = 0; y < TOWN_ROWS; y += 1) {
    for (let x = 0; x < TOWN_COLS; x += 1) {
      const zones = [
        ...TOWN_BUILDINGS.filter((b) => townLogic.doorZone(b, { x, y })).map((b) => b.id),
        ...(Math.abs(x - n.x) <= 1 && Math.abs(y - n.y) <= 1 ? ["notice-board"] : []),
        ...(Math.abs(y - q.y) <= 1 && x >= q.x - 1 && x <= q.x + q.w ? ["quest-board"] : []),
      ];
      assert.ok(zones.length <= 1, `${x},${y}: ${zones.join(" + ")}`);
    }
  }
});

test("boards: read from any of the 8 tiles around them, not from two tiles away", () => {
  const boards = [
    { kind: "notice-board", x: NOTICE_BOARD.x, y: NOTICE_BOARD.y, w: 1 },
    { kind: "quest-board", x: TOWN_QUEST_BOARD.x, y: TOWN_QUEST_BOARD.y, w: TOWN_QUEST_BOARD.w },
  ];
  const f = townMap.TOWN_FOUNTAIN;
  for (const board of boards) {
    for (let y = board.y - 2; y <= board.y + 2; y += 1) {
      for (let x = board.x - 2; x <= board.x + board.w + 1; x += 1) {
        if (isTownTileSolid(x, y)) continue;
        const near = Math.abs(y - board.y) <= 1 && x >= board.x - 1 && x <= board.x + board.w;
        for (const facing of ["up", "down", "left", "right"] as const) {
          const fx = x + townLogic.DIR_VEC[facing].x;
          const fy = y + townLogic.DIR_VEC[facing].y;
          // A faced fountain still comes first.
          if (fx >= f.x && fx < f.x + f.w && fy >= f.y && fy < f.y + f.h) continue;
          const kind = findInteraction(createWalker({ x, y }, facing), [])?.kind;
          assert.equal(kind === board.kind, near, `${board.kind} from ${x},${y} ${facing}`);
        }
      }
    }
  }
});

test("action prompt: every interactable has one, and none at the spawn", () => {
  const building = TOWN_BUILDINGS[0];
  assert.equal(actionPrompt({ kind: "building", building }), "กด A เพื่อเปิดประตู");
  assert.equal(actionPrompt({ kind: "quest-board" }), "กด A เพื่ออ่าน");
  assert.equal(actionPrompt({ kind: "notice-board" }), "กด A เพื่ออ่าน");
  assert.equal(promptFor("กด A เพื่ออ่าน", true), "กด A เพื่ออ่าน");
  assert.equal(promptFor("กด A เพื่ออ่าน", false), "กด Enter เพื่ออ่าน");
  assert.equal(actionPrompt({ kind: "jai" }), "กด A เพื่อคุย");
  assert.equal(actionPrompt({ kind: "folk", index: 0 }), "กด A เพื่อคุย");
  assert.equal(actionPrompt({ kind: "cat", index: 0 }), "กด A เพื่อทักแมว");
  assert.equal(actionPrompt({ kind: "fountain" }), "กด A เพื่อดู");
  assert.equal(actionPrompt({ kind: "tank" }), "กด A เพื่อดู");
  assert.equal(actionPrompt({ kind: "pond" }), "กด A เพื่อตกปลา");
  assert.equal(actionPrompt(null), null);
  assert.equal(actionPrompt(findInteraction(createWalker(TOWN_SPAWN, "up"), [])), null);
});

test("action prompt: the scene shows it in promptBarRef, only while A would act", () => {
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /!questActive\(questRef\.current\);\s*const actTarget = canAct \? interactionNow\(\) : null;\s*const words = canAct \? actionPrompt\(actTarget\) : null;/);
  // A card is collected by walking over its tile, never by the town map's "open now".
  const openPart = scene.slice(scene.indexOf("const openInteraction"), scene.indexOf("const runChoice"));
  assert.doesNotMatch(openPart, /inviteAt|takeInvite/);
  assert.match(scene, /const prompt = words && promptFor\(words, playsByTouch\(\)\);/, "in the words of the hand that plays");
  assert.match(scene, /ref=\{promptBarRef\}/);
  assert.match(scene, /tag: autoRef\.current && !autoRef\.current\.byTap \? \(blinkOn \? AUTO_WALK_TAG : undefined\) : undefined,/);
});

// ------------------------------------------------- Jai's tarot tent (2026-12-28)

test("Jai's tarot tent: jai-house is ซุ้มพ่อหมอ with a board and a guide entry", () => {
  const { TOWN_BUILDINGS: B, TOWN_SIGNS: S, TOWN_GUIDE: G, isTownTileSolid: solid, doorApproach: da } = townMap;
  const h = B.find((b) => b.id === "jai-house");
  assert.ok(h, "jai-house exists");
  assert.equal(h.nameTh, "ซุ้มพ่อหมอ");
  assert.equal(h.section, null);
  assert.ok(!B.some((b) => b.nameTh === "บ้านชาวเมือง"), "the plain villager house is gone");
  const sign = S.find((x) => x.buildingId === "jai-house");
  assert.ok(sign, "sign exists for jai-house");
  assert.equal(sign.titleTh, "ซุ้มพ่อหมอ");
  const guide = G.find((g) => g.buildingId === "jai-house");
  assert.ok(guide, "guide entry exists for jai-house");
  assert.equal(guide.nameTh, "ซุ้มพ่อหมอ");
  assert.equal(guide.purposeTh, "ดูไพ่ทาโรต์กับพ่อหมอจ๋าย");
  const a = da(h);
  assert.equal(solid(a.x, a.y), false);
});

test("Jai drifts back into his zone after running off and then wanders as before", () => {
  const z = { x0: 10, y0: 12, x1: 14, y1: 16 };
  const rand = seeded(7);
  let s: WanderState = { walker: createWalker({ x: 17, y: 9 }), wait: 0, stepsLeft: 0, dir: null, paused: false };
  const blocked = townLogic.makeBlocked([]);
  const gap = (t: { x: number; y: number }) =>
    Math.max(z.x0 - t.x, 0, t.x - z.x1) + Math.max(z.y0 - t.y, 0, t.y - z.y1);
  let last = gap(s.walker.tile);
  let inside = false;
  for (let i = 0; i < 20000 && !inside; i += 1) {
    s = stepWander(s, 0.05, z, blocked, rand);
    const g = gap(s.walker.target ?? s.walker.tile);
    assert.ok(g <= last, "never wanders further away");
    last = g;
    inside = g === 0 && !s.walker.target;
  }
  assert.ok(inside, "back in the zone");
});

test("Jai's tarot tent: tent drawn in code with open curtain on the door tile, stump kept, campfire and laundry removed", async () => {
  const camp = await import("../../town/townCamp.ts");
  const h = townMap.TOWN_BUILDINGS.find((b) => b.id === "jai-house")!;
  assert.equal(h.style, "camp");
  assert.equal(h.sprite, "jai_tent");
  assert.equal(h.nightSprite, "jai_tent_night");
  assert.equal(h.doorPx, camp.TENT_DOOR_PX);
  const { door, tile } = townMap.doorCentres(h);
  assert.ok(Math.abs(door - tile) <= 0.5, "flap centred on the door tile");
  // The tent fits the footprint it stands on.
  assert.ok(h.spriteOffsetX >= 0 && h.spriteOffsetX + camp.TENT_W <= h.w * 16);
  for (const night of [false, true]) {
    const px = camp.tentSprite(night);
    assert.equal(px.width, camp.TENT_W);
    assert.equal(px.height, camp.TENT_H);
    const at = (x: number, y: number) => Array.from(px.data.slice((y * px.width + x) * 4, (y * px.width + x) * 4 + 4));
    // The opening is symmetric about TENT_DOOR_PX and dark by day, warm at night.
    const y = camp.TENT_BASE_Y - 4;
    const hw = Math.floor(camp.tentDoorHalfWidth(y));
    for (let d = 0; d < hw; d += 1) {
      assert.deepEqual(at(23 - d, y), at(24 + d, y), "flap symmetric");
    }
    const [r, g, b] = at(23, y);
    if (night) assert.ok(r > 200 && g > 150, "lit inside at night");
    else assert.ok(r < 80 && g < 60 && b < 70, "dark inside by day");
    // Canvas reaches the ground over the footprint; nothing above the poles.
    assert.equal(at(24, camp.TENT_BASE_Y)[3], 255);
    assert.equal(at(2, 2)[3], 0);
  }
  const near = (k: string) => townMap.TOWN_PROPS.find((p) => p.kind === k && p.x >= h.x - 1 && p.x <= h.x + h.w && p.y >= h.y - 1 && p.y <= h.y + h.h - 1);
  assert.ok(near("stump"), "stump kept beside the tent");
  for (const k of ["campfire", "laundry-line"]) assert.equal(near(k), undefined, `${k} removed near the tent`);
  for (const [x, y] of [[18, 7], [19, 5], [20, 5], [21, 5]]) {
    assert.equal(townMap.isTownTileSolid(x, y), false, `${x},${y} is now walkable`);
  }
  // The door approach and Jai's spots beside it stay free.
  const a = townMap.doorApproach(h);
  for (const t of [a, { x: a.x - 1, y: a.y }, { x: a.x, y: a.y + 1 }]) assert.equal(townMap.isTownTileSolid(t.x, t.y), false);
});

// ------------------------------------------------ B attack (Owner, 2026-12-17)

test("B attack: each hero's reach and pose (warrior 1 tile, archer 3, mage 2)", async () => {
  const atk = await import("../../town/townAttack.ts");
  assert.deepEqual(HERO_CHOICES.map((h) => h.attack).sort(), ["archer", "cat", "mage", "warrior"]);
  assert.equal(atk.ATTACKS.warrior.range, 1);
  assert.equal(atk.ATTACKS.archer.range, 3);
  assert.equal(atk.ATTACKS.mage.range, 2);
  assert.equal(atk.ATTACKS.warrior.projectile, null);
  assert.equal(atk.ATTACKS.archer.projectile, "arrow");
  assert.equal(atk.ATTACKS.mage.projectile, "fireball");
  for (const cls of ["warrior", "archer", "mage", "cat"] as const) {
    const a = atk.ATTACKS[cls];
    // The pose walks the 4 sheet cells of its row block and stays inside it.
    const cols = [0, a.pose * 0.3, a.pose * 0.6, a.pose * 0.99, a.pose * 5].map((t) => atk.attackPoseCol(cls, t));
    assert.deepEqual(cols, [a.col, a.col + 1, a.col + 2, a.col + 3, a.col + 3]);
    assert.ok(a.col + 3 < 24, "inside the 24-column Puny sheet");
    assert.ok(a.release < a.pose);
  }
  const fr = spriteFrame({ kind: "puny", sheet: "Warrior-Blue" }, "right", false, 0, 6);
  assert.equal(fr.sx, 6 * 32);
  assert.equal(fr.sy, 2 * 32);
});

test("B attack: tiles stop at walls; Jai in reach says เอ๊อะ, out of reach nothing happens", async () => {
  const atk = await import("../../town/townAttack.ts");
  const open = () => false;
  const hero = { x: 10, y: 10 };
  // Archer: 3 tiles to the right.
  assert.deepEqual(atk.attackTiles(hero, "right", 3, open), [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }]);
  // A wall on the 2nd tile stops the arrow before it.
  const wall = (x: number, y: number) => x === 12 && y === 10;
  assert.deepEqual(atk.attackTiles(hero, "right", 3, wall), [{ x: 11, y: 10 }]);
  const jaiAt = (x: number) => [{ x, y: 10 }];
  const hit = atk.planAttack(hero, "right", "archer", jaiAt(13), [], open);
  assert.deepEqual(hit, { kind: "attack", tiles: [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }], hitsJai: true });
  const far = atk.planAttack(hero, "right", "archer", jaiAt(14), [], open);
  assert.ok(far.kind === "attack" && !far.hitsJai, "4 tiles is out of the archer's reach");
  const behindWall = atk.planAttack(hero, "right", "archer", jaiAt(13), [], wall);
  assert.ok(behindWall.kind === "attack" && !behindWall.hitsJai, "the wall shields Jai");
  const mage = atk.planAttack(hero, "right", "mage", jaiAt(12), [], open);
  assert.ok(mage.kind === "attack" && mage.hitsJai && mage.tiles.length === 2);
  assert.ok(atk.planAttack(hero, "right", "mage", jaiAt(13), [], open).kind === "attack" && !(atk.planAttack(hero, "right", "mage", jaiAt(13), [], open) as { hitsJai: boolean }).hitsJai);
  const sword = atk.planAttack(hero, "left", "warrior", [{ x: 9, y: 10 }], [], open);
  assert.ok(sword.kind === "attack" && sword.hitsJai);
  assert.ok(!(atk.planAttack(hero, "right", "warrior", [{ x: 9, y: 10 }], [], open) as { hitsJai: boolean }).hitsJai, "behind the hero");
  // Jai mid-step counts on both tiles he holds.
  assert.ok((atk.planAttack(hero, "down", "warrior", [{ x: 10, y: 12 }, { x: 10, y: 11 }], [], open) as { hitsJai: boolean }).hitsJai);
  assert.equal(atk.JAI_OUCH, "เอ๊อะ!");
});

test("B attack: a cat in the way cancels it (Jai: ห้ามตีแมว!!!); a cat behind Jai is safe", async () => {
  const atk = await import("../../town/townAttack.ts");
  const open = () => false;
  const hero = { x: 10, y: 10 };
  const cats = [[{ x: 20, y: 20 }], [{ x: 12, y: 10 }]];
  assert.deepEqual(atk.planAttack(hero, "right", "archer", [], cats, open), { kind: "cat", cat: 1 });
  assert.deepEqual(atk.planAttack(hero, "right", "mage", [], cats, open), { kind: "cat", cat: 1 });
  assert.equal(atk.planAttack(hero, "right", "warrior", [], cats, open).kind, "attack", "the sword only reaches 1 tile");
  // Jai stands between: the arrow stops on him.
  const between = atk.planAttack(hero, "right", "archer", [{ x: 11, y: 10 }], cats, open);
  assert.ok(between.kind === "attack" && between.hitsJai && between.tiles.length === 1);
  // A cat behind a wall is not in the way.
  assert.equal(atk.planAttack(hero, "right", "archer", [], cats, (x, y) => x === 11 && y === 10).kind, "attack");
  assert.equal(atk.JAI_NO_CAT, "ห้ามตีแมว!!!");
});

test("B attack: cooldown, shot timing and flight distance", async () => {
  const atk = await import("../../town/townAttack.ts");
  assert.equal(atk.canAttack(5, null), true);
  assert.equal(atk.canAttack(5, 5 - atk.ATTACK_COOLDOWN / 2), false);
  assert.equal(atk.canAttack(5, 5 - atk.ATTACK_COOLDOWN), true);
  // The sword lands at its release; shots fly at their speed.
  assert.equal(atk.attackArrival("warrior", 1), atk.ATTACKS.warrior.release);
  assert.ok(Math.abs(atk.attackArrival("archer", 3) - (atk.ATTACKS.archer.release + 3 / atk.ATTACKS.archer.speed)) < 1e-9);
  assert.equal(atk.projectileDistance("warrior", 0.3, 1), null);
  assert.equal(atk.projectileDistance("archer", atk.ATTACKS.archer.release / 2, 3), null, "not yet released");
  const mid = atk.projectileDistance("archer", atk.ATTACKS.archer.release + 0.05, 3)!;
  assert.ok(mid > 0.5 && mid < 3);
  assert.equal(atk.projectileDistance("archer", 5, 3), null, "landed");
  // Never further than its last tile, even right after release.
  for (let t = 0; t < 1; t += 0.01) {
    const d = atk.projectileDistance("mage", t, 2);
    if (d !== null) assert.ok(d <= 2);
  }
  // On the real map: facing a door from its approach, nothing is in reach.
  const inn = TOWN_BUILDINGS.find((b) => b.id === "inn")!;
  assert.deepEqual(atk.attackTiles(doorApproach(inn), "up", 3), []);
});

test("Menu: one button holds music, effects, character and town map; switching keeps the hero where they stand", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  // Owner, 2026-12-17: "รวมปุ่มทั้งหมดเข้าไปเป็นปุ่มเมนู ... เพลง on/off เสียงเอฟเฟค on/off เปลี่ยนตัวละคร ผังเมือง".
  const menu = src.slice(src.indexOf("styles.edgeTabs"), src.indexOf("{loading && <TownLoading"));
  assert.match(menu, />\s*เมนู\s*</);
  assert.match(menu, /aria-expanded=\{menuOpen\}/);
  for (const label of ["<span>เพลง</span>", "<span>เสียงเอฟเฟค</span>", "เปลี่ยนตัวละคร", "ผังเมือง"]) assert.ok(menu.includes(label), label);
  // The on/off items show their state and keep the menu open.
  assert.match(menu, /onClick=\{menuToggle\(toggleMusic\)\}[\s\S]*?<OnOff on=\{musicOn\} \/>/);
  assert.match(menu, /onClick=\{menuToggle\(toggleSound\)\}[\s\S]*?<OnOff on=\{soundOn\} \/>/);
  assert.ok(!/["']แนะนำ["']|>\s*แนะนำ\s*</.test(menu), "the old side tabs are gone");
  assert.match(src, /id="town-guide-title"[^>]*>\s*ผังเมือง/);
  // Picking a hero only changes the index (sprite and attack); the walker is untouched.
  const pick = src.slice(src.indexOf("const pickHero"), src.indexOf("const navigateTo"));
  assert.ok(pick.includes("setHeroIndex(i)"));
  assert.ok(!pick.includes("playerRef"), "does not move or turn the hero");
  // B closes the menu before it attacks.
  const b = src.slice(src.indexOf("const pressB"), src.indexOf("const interact"));
  assert.ok(b.indexOf("heroMenuOpenRef") < b.indexOf("startAttack()"));
  // Every hero has its own attack, so B follows the new class.
  assert.deepEqual(new Set(HERO_CHOICES.map((h) => h.attack)), new Set(["warrior", "mage", "archer", "cat"]));
});

test("Sound: on by default, the saved choice wins; typing goes letter by letter with Thai marks", async () => {
  const snd = await import("../../town/townSound.ts");
  // Owner: "ค่าเริ่มต้นเป็นเปิดเสียง".
  assert.equal(snd.soundOnFromStorage(null), true);
  assert.equal(snd.soundOnFromStorage(snd.soundStorageValue(false)), false);
  assert.equal(snd.soundOnFromStorage(snd.soundStorageValue(true)), true);
  assert.equal(snd.soundOnFromStorage("garbage"), true);
  // Every effect the town plays exists, is short and quiet.
  for (const [name, notes] of Object.entries(snd.SFX)) {
    assert.ok(notes.length > 0, name);
    for (const n of notes) {
      assert.ok(n.d > 0 && (n.at ?? 0) + n.d <= 0.4, `${name} too long`);
      assert.ok(n.g > 0 && n.g <= 0.1, `${name} too loud`);
      assert.ok(n.f > 20 && (n.f2 ?? n.f) > 20, `${name} pitch`);
    }
  }
  // Tarot tent SFX: soft paper shuffle and card flip, each <= 0.4 s with peak gain 0.035..0.06.
  for (const name of ["cardShuffle", "cardFlip"] as const) {
    const notes = snd.SFX[name];
    assert.ok(notes.length > 0, name);
    const peak = Math.max(...notes.map((n) => n.g));
    assert.ok(peak >= 0.035 && peak <= 0.06, `${name} peak ${peak}`);
    for (const n of notes) {
      assert.ok((n.at ?? 0) + n.d <= 0.4, `${name} too long`);
    }
  }
  // Thai marks ride on their letter: "นี่บ้านผม" types as น+ี+่ together, etc.
  const text = "นี่บ้านผม ห้ามเข้า!!!";
  const stops = snd.typeStops(text);
  assert.equal(stops[stops.length - 1], text.length);
  const units = stops.map((end, i) => text.slice(i === 0 ? 0 : stops[i - 1], end));
  assert.equal(units[0], "นี่");
  assert.equal(units[1], "บ้");
  for (const u of units) assert.ok(!/^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(u), `mark alone: ${u}`);
  // Blips for letters only, not for the space or "!".
  assert.equal(snd.isBlipUnit(" "), false);
  assert.equal(snd.isBlipUnit("!"), false);
  assert.equal(snd.isBlipUnit("นี่"), true);
  assert.equal(snd.isBlipUnit("7"), true);
  // About 30 letters a second, a pause after "!", never slower than 1/4 s.
  assert.ok(snd.TYPE_UNIT_MS >= 25 && snd.TYPE_UNIT_MS <= 40);
  assert.ok(snd.unitDelay("!") > snd.unitDelay("น"));
  for (const u of units) assert.ok(snd.unitDelay(u) <= 250);
  // Jai's voice is lower and buzzier than the neutral beep.
  const jai = snd.blipNote("jai", "น");
  const other = snd.blipNote("neutral", "น");
  assert.equal(jai.wave, "square");
  assert.ok(jai.f < other.f);
});

test("Sound: the loading screen offers on/off and the town has a sound tab", () => {
  const loading = readFileSync(new URL("../../components/town/TownLoading.tsx", import.meta.url), "utf8");
  assert.ok(loading.includes("เปิดเสียง") && loading.includes("ปิดเสียง"));
  assert.ok(loading.includes("stopPropagation"), "picking does not skip the loading screen");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const tabs = scene.slice(scene.indexOf("styles.edgeTabs"), scene.indexOf("</div>", scene.indexOf("styles.edgeTabs")));
  assert.ok(tabs.includes("toggleSound") && tabs.includes("aria-pressed={soundOn}"));
  assert.ok(scene.includes("soundOn={soundOn || musicOn}") && scene.includes("onSound={chooseSound}"), "loading choice sets effects and music");
});

test("loading screen title is the Owner's name with a Portfolio label, not a resume (Owner 2026-12-17 18:39)", () => {
  const loading = readFileSync(new URL("../../components/town/TownLoading.tsx", import.meta.url), "utf8");
  const title = loading.slice(loading.indexOf('id="town-loading-title"'), loading.indexOf("</h2>"));
  assert.ok(title.includes("Sirichok Ponsuwan"));
  assert.match(title, /<span className=\{styles\.studio\}>Portfolio<\/span>/);
  assert.doesNotMatch(loading, /Resume/);
});

test("tablet keeps the same map zoom upright and sideways; phones keep their view", () => {
  // Android tablet, 2456x1600 device px at dpr 2 (about 1228x800 CSS), minus browser bars.
  for (const [w, h] of [[2456, 1430], [2456, 1600], [2048, 1536], [2732, 2048]]) {
    const cssShort = Math.min(w, h) / 2;
    const sideways = computePixelScale(w, h, 16, undefined, cssShort);
    const upright = computePixelScale(h, w, 16, undefined, cssShort);
    assert.equal(upright, sideways, `${w}x${h}`);
  }
  // Upright tablet now shows more than 11 tiles across.
  assert.ok(1600 / (computePixelScale(1600, 2290, 16, undefined, 800) * 16) > 14);
  // A phone held upright (390 CSS px wide at dpr 3) keeps the old rule.
  assert.equal(computePixelScale(1170, 1980, 16, undefined, 390), computePixelScale(1170, 1980, 16));
  assert.equal(computePixelScale(1170, 1980, 16, undefined, 390), Math.floor(1170 / (11 * 16)));
});

test("camera moves up by half of what the touch pad covers", () => {
  assert.equal(padCameraBias(0, 3, 6), 0);
  assert.equal(padCameraBias(240, 3, 6), 60);
  assert.equal(padCameraBias(240, 0, 4), 30);
  assert.equal(padCameraBias(-5, 2, 4), 0);
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /padCameraBias\(padCoverRef\.current, dpr, scale\)/);
});

test("phone layout: smaller controls, tabs in a row, nothing under 44px to tap", () => {
  const css = readFileSync(new URL("../../components/town/TownScene.module.css", import.meta.url), "utf8");
  // Controls shrink on phones; a 360px phone still fits the stick zone (200u) and the fight buttons (258u) side by side.
  assert.match(css, /--u: min\(0\.72px, calc\(\(100vw - 40px\) \/ 458\)\)/);
  const u = Math.min(0.72, (360 - 40) / 458);
  const u320 = Math.min(0.72, (320 - 40) / 458);
  assert.ok(200 * u + 258 * u + 32 <= 360);
  assert.ok(200 * u320 + 258 * u320 + 32 <= 320);
  const touch = readFileSync(new URL("../../components/town/TouchControls.module.css", import.meta.url), "utf8");
  assert.match(touch, /width: calc\(200 \* var\(--u\)\)/);
  assert.match(touch, /width: calc\(157 \* var\(--u\)\)/);
  assert.match(touch, /width: calc\(92 \* var\(--u\)\)/);
  assert.match(touch, /width: calc\(258 \* var\(--u\)\)/);
  // Smallest buttons (dash/dodge 92u) stay 44px even on a 320px phone.
  assert.ok(92 * u320 >= 44 && 157 * u320 >= 44);
  // Text box and guide stay clear of the pad at any size.
  assert.match(css, /\+ 260 \* var\(--u\) \+ 14px\)/);
  assert.match(css, /max-height: calc\(100% - 108px - 260 \* var\(--u\)\)/);
  const phone = css.slice(css.indexOf("@media (max-width: 480px) {"));
  assert.ok(phone.length > 30);
  assert.match(css, /\.guideTab \{[^}]*writing-mode: horizontal-tb/);
  assert.match(css, /\.guideTab \{[^}]*height: 44px/);
  assert.match(phone, /\.guideClose \{[^}]*width: 44px;[^}]*height: 44px/);
});

test("music: every loop lines up, stays in range and under the effects", async () => {
  const { MUSIC, MUSIC_BUS_GAIN, lineSteps, loopEvents } = await import("../../town/townMusic.ts");
  const { SFX } = await import("../../town/townSound.ts");
  const quietestEffect = Math.min(...Object.values(SFX).map((notes) => Math.max(...notes.map((n) => n.g))));
  for (const [id, t] of Object.entries(MUSIC)) {
    assert.equal(t.id, id);
    const lead = lineSteps(t.lead);
    assert.equal(lineSteps(t.bass), lead, `${id}: bass and lead loop together`);
    assert.equal(lead % t.barSteps, 0, `${id}: whole bars`);
    for (const line of t.comp ?? []) assert.equal(lineSteps(line), lead, `${id}: comp loops with the lead`);
    for (const n of [...t.lead, ...t.bass, ...(t.comp ?? []).flat()]) {
      if (n.midi !== null) assert.ok(n.midi >= 36 && n.midi <= 96, `${id}: note ${n.midi}`);
    }
    const loudest = Math.max(t.leadGain, t.bassGain, t.hatGain, t.compGain ?? 0) * MUSIC_BUS_GAIN;
    assert.ok(loudest < quietestEffect, `${id}: music under the quietest effect`);
    assert.ok(t.stepSec >= 0.2 && t.stepSec <= 0.6);
    const events = loopEvents(t);
    assert.equal(events.length, lead);
    assert.ok(events[0].some((e) => e.voice === "lead") && events[0].some((e) => e.voice === "bass"));
  }
});

test("music follows season and time of day; Christmas at year end", async () => {
  const { musicFor, MUSIC, midiOf } = await import("../../town/townMusic.ts");
  assert.equal(musicFor("winter", "day", 11), "christmas-day");
  assert.equal(musicFor("winter", "evening", 11), "christmas-day");
  assert.equal(musicFor("winter", "night", 11), "christmas-night");
  assert.equal(musicFor("winter", "day", 0), "winter-day");
  assert.equal(musicFor("winter", "night", 0), "winter-night");
  assert.equal(musicFor("summer", "dawn", 5), "summer-day");
  assert.equal(musicFor("spring", "night", 2), "spring-night");
  assert.equal(musicFor("autumn", "day", 9), "autumn-day");
  // Jingle Bells (public domain) opens E E E; Silent Night (public domain) G A G E in 6/8.
  assert.deepEqual(MUSIC["christmas-day"].lead.slice(0, 3).map((n) => n.midi), [76, 76, 76]);
  assert.equal(MUSIC["christmas-night"].barSteps, 6);
  assert.deepEqual(
    MUSIC["christmas-night"].lead.slice(0, 4).map((n) => n.midi),
    [midiOf("G4"), midiOf("A4"), midiOf("G4"), midiOf("E4")],
  );
  // Night versions are slower and drop the hi-hat.
  for (const s of ["winter", "spring", "summer", "autumn"] as const) {
    assert.ok(MUSIC[`${s}-night`].stepSec > MUSIC[`${s}-day`].stepSec);
    assert.equal(MUSIC[`${s}-night`].hatEvery, 0);
  }
});

test("music: Bug Hunt fights play the battle theme (Owner 2026-12-19)", async () => {
  const { MUSIC, lineSteps, midiOf } = await import("../../town/townMusic.ts");
  const battle = MUSIC["bug-battle"];
  for (const [id, t] of Object.entries(MUSIC)) {
    if (id.endsWith("-day")) assert.ok(battle.stepSec < t.stepSec, `faster than ${id}`);
  }
  assert.equal(battle.hatEvery, 1);
  assert.equal(battle.leadWave, "square");
  assert.equal(lineSteps(battle.lead), 128);
  assert.equal(battle.lead[0].midi, midiOf("A4"));
  assert.deepEqual(battle.bass.slice(0, 2).map((n) => n.midi), [midiOf("A2"), midiOf("A2") + 12]);
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /questFighting\(questPhase\)/);
  assert.match(scene, /townAudio\.setMusic\("bug-battle"\)/);
  assert.match(scene, /townAudio\.setMusic\(active \|\| inside \? musicFor\(env\.season, env\.time, new Date\(\)\.getMonth\(\)\) : null\)/);
});

test("music: beating the Bug Hunt boss plays the victory tune (Owner 2026-12-24)", async () => {
  const { MUSIC, lineSteps, midiOf } = await import("../../town/townMusic.ts");
  const victory = MUSIC["bug-victory"];
  assert.equal(lineSteps(victory.lead), 128);
  assert.equal(victory.leadWave, "square");
  assert.equal(victory.bass[0].midi, midiOf("C3"));
  const cMajor = [0, 2, 4, 5, 7, 9, 11];
  for (const n of victory.lead) {
    if (n.midi !== null) assert.ok(cMajor.includes(n.midi % 12), `note ${n.midi}`);
  }
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /const celebrating = questPhase === "victory"/);
  assert.match(scene, /if \(active && celebrating\) \{\s*townAudio\.setMusic\("bug-victory"\);/);
});

test("music: the gallery has its own slow ballad (Owner 2026-12-24)", async () => {
  const { MUSIC, lineSteps, loopEvents, musicFor } = await import("../../town/townMusic.ts");
  const gallery = MUSIC.gallery;
  assert.equal(gallery.barSteps, 12);
  assert.equal(lineSteps(gallery.lead), 192);
  assert.equal(gallery.comp?.length, 2);
  const events = loopEvents(gallery);
  assert.ok(events[0].filter((e) => e.voice === "comp").length === 2);
  const hats = events.flatMap((step, i) => (step.some((e) => e.voice === "hat") ? [i] : []));
  assert.deepEqual(
    hats,
    Array.from({ length: 16 }, (_, bar) => [3, 5, 9, 11].map((s) => bar * 12 + s)).flat(),
  );
  // Only the gallery door picks it: the map's season and time never do.
  for (const season of ["winter", "spring", "summer", "autumn"] as const) {
    for (const time of ["dawn", "day", "evening", "night"] as const) {
      for (let month = 0; month < 12; month++) assert.notEqual(musicFor(season, time, month), "gallery");
    }
  }
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /if \(inside === GALLERY_BUILDING_ID\) \{\s*townAudio\.setMusic\("gallery"\);/);
});

test("music: every walk-in room has its own tune (Owner 2026-12-24)", async () => {
  const { MUSIC, musicFor } = await import("../../town/townMusic.ts");
  const { INTERIORS } = await import("../../town/interiors.ts");
  const leads = Object.keys(INTERIORS).map((id) => {
    const track = MUSIC[`room-${id as keyof typeof INTERIORS}`];
    assert.ok(track, id);
    return JSON.stringify(track.lead);
  });
  assert.equal(leads.length, 6);
  assert.equal(new Set(leads).size, 6);
  // Only a room's door picks them: the map's season and time never do.
  for (const season of ["winter", "spring", "summer", "autumn"] as const) {
    for (const time of ["dawn", "day", "evening", "night"] as const) {
      for (let month = 0; month < 12; month++) assert.ok(!musicFor(season, time, month).startsWith("room-"));
    }
  }
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /if \(inside !== null && isInteriorId\(inside\)\) \{\s*townAudio\.setMusic\(`room-\$\{inside\}`\);/);
});

test("music is made in code, obeys the sound choice and stops in a hidden tab", () => {
  const music = readFileSync(new URL("../../town/townMusic.ts", import.meta.url), "utf8");
  assert.doesNotMatch(music, /https?:|\.(mp3|ogg|wav|m4a)\b/);
  const sound = readFileSync(new URL("../../town/townSound.ts", import.meta.url), "utf8");
  assert.match(sound, /this\.musicOn && this\.musicId !== null && !this\.hidden/);
  assert.match(sound, /visibilitychange/);
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /townAudio\.setMusic\(active \|\| inside \? musicFor\(env\.season, env\.time, new Date\(\)\.getMonth\(\)\) : null\)/);
});

test("music has its own tab, saved apart from the effects; the loading choice sets both", async () => {
  const { MUSIC_STORAGE_KEY, SOUND_STORAGE_KEY, TownAudio } = await import("../../town/townSound.ts");
  assert.notEqual(MUSIC_STORAGE_KEY, SOUND_STORAGE_KEY);
  // Effects and music switch independently (no browser: no audio context is made).
  const audio = new TownAudio();
  audio.setEnabled(true);
  audio.setMusicEnabled(false);
  assert.equal(audio.isEnabled(), true);
  assert.equal(audio.isMusicEnabled(), false);
  audio.setEnabled(false);
  audio.setMusicEnabled(true);
  assert.equal(audio.isEnabled(), false);
  assert.equal(audio.isMusicEnabled(), true);
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /onClick=\{menuToggle\(toggleMusic\)\}/);
  assert.match(scene, /aria-pressed=\{musicOn\}/);
  assert.match(scene, /window\.localStorage\.setItem\(MUSIC_STORAGE_KEY, soundStorageValue\(on\)\)/);
  assert.match(scene, /window\.localStorage\.getItem\(MUSIC_STORAGE_KEY\)/);
  // The sound tab changes effects only; the loading screen sets both.
  assert.match(scene, /toggleSound = useCallback\(\(\) => chooseEffects\(/);
  assert.match(scene, /chooseMusic\(on\);\s*chooseEffects\(on\);/);
  assert.match(scene, /onSound=\{chooseSound\}/);
  // Menu items and the top-row menu button are at least 44px to tap.
  const css = readFileSync(new URL("../../components/town/TownScene.module.css", import.meta.url), "utf8");
  assert.match(css, /\.menuItem \{[^}]*min-height: 44px;/);
  assert.match(css, /\.guideTab \{[^}]*height: 44px;/);
  assert.match(css, /@media \(max-height: 600px\) \{\s*\.menuList \{\s*max-height:/);
});

test("home page is the town: doors open windows, the list view has the old copy, /lab/town redirects", () => {
  const page = readFileSync(new URL("../../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /<PortfolioHome \/>/);
  const home = readFileSync(new URL("../../components/home/PortfolioHome.tsx", import.meta.url), "utf8");
  // Both views are in the server HTML; the list view shows without JavaScript.
  assert.match(home, /id="town-view" hidden=\{view !== "game"\}/);
  assert.match(home, /id="list-view" className="home-list" hidden=\{view !== "list"\}/);
  assert.match(home, /#town-view\{display:none!important\}#list-view\{display:block!important\}/);
  assert.match(home, /v === "list" \|\| v === "resume"/);
  // Every section building has a window, the coffee shop included.
  for (const id of ["about", "works", "services", "contact", "resume", "career"]) assert.match(home, new RegExp(`openWindow === "${id}"`));
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /if \(b\.section && onOpenSectionRef\.current\) \{/);
  // The town ignores keys behind a window and in the list view (page scroll keeps working).
  assert.match(scene, /if \(!activeRef\.current \|\| pausedRef\.current \|\| badgeRef\.current \|\| isFormTarget/);
  assert.doesNotMatch(scene, /from "next\/link"|LAB<|ฉากทดลอง/);
  // Old copy and prices word for word; the Fastwork button reads the env link only.
  const panels = readFileSync(new URL("../../components/home/SitePanels.tsx", import.meta.url), "utf8");
  assert.match(panels, /พัฒนาเว็บแอปและระบบ AI ที่ใช้งานได้จริงจากโจทย์หน้างาน/);
  assert.match(panels, /One-page Website \(อ้างอิงเริ่มต้น 2,500 บาท\)/);
  assert.match(panels, /Business Website \(อ้างอิงเริ่มต้น 5,500 บาท\)/);
  assert.match(panels, /resolveFastworkCta\(process\.env\.NEXT_PUBLIC_FASTWORK_URL\)/);
  assert.doesNotMatch(panels, /fastwork\.co\//);
  const config = readFileSync(new URL("../../../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /source: "\/lab\/town", destination: "\/"/);
});

test("quest board: its own object beside the shop, in place of the fruit stall, with its own window", () => {
  // Owner, 2026-12-17: "ทำบอร์ดเควสแยกออกมาให้อยู่ที่ข้างร้านค้า เอามาแทนที่แผงขายผลไม้".
  const shop = TOWN_BUILDINGS.find((b) => b.id === "shop")!;
  const q = TOWN_QUEST_BOARD;
  assert.equal(q.x, shop.x + shop.w, "right beside the shop");
  assert.ok(TOWN_PROPS.some((p) => p.kind === "quest-board" && p.x === q.x && p.y === q.y));
  assert.ok(!TOWN_PROPS.some((p) => (p.kind as string) === "fruit-stall"), "the fruit stall is gone");
  for (let i = 0; i < q.w; i += 1) assert.equal(isTownTileSolid(q.x + i, q.y), true);
  // Its hotspot is the ring of tiles around it, the one below (where the guide stops) and the sides included.
  assert.ok(reachableFrom(TOWN_SPAWN).has(`${q.approach.x},${q.approach.y}`));
  assert.deepEqual(guideGoal(QUEST_BOARD_GUIDE_ID), q.approach);
  assert.deepEqual(findInteraction(createWalker(q.approach, "up"), []), { kind: "quest-board" });
  assert.deepEqual(findInteraction(createWalker({ x: q.x + q.w, y: q.y }, "left"), []), { kind: "quest-board" });
  assert.equal(findInteraction(createWalker({ x: q.approach.x, y: q.approach.y + 1 }, "down"), []), null);
  // The shop's sign still marks the shop, not the board.
  const sign = TOWN_SIGNS.find((sg) => sg.titleTh === "ร้านค้า")!;
  assert.equal(sign.buildingId, "shop", "on the shop");
  // The scene opens the "quest" window; the shop window keeps packages and services only.
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /target\.kind === "quest-board"[\s\S]{0,200}onOpenSectionRef\.current\?\.\("quest"\)/);
  const home = readFileSync(new URL("../../components/home/PortfolioHome.tsx", import.meta.url), "utf8");
  assert.match(home, /openWindow === "quest" && <GuildQuestBoard onStartBrief=\{startBrief\} embedded \/>/);
  assert.ok(!home.includes('["quest", "บอร์ดเควสต์"]'), "no quest tab in the shop");
  assert.match(home, /\["pricing", "เทียบแพ็กเกจเริ่มต้น \(3\)"\],\s*\["services", "รายละเอียดบริการ \(4\)"\],\s*\]/);
  assert.match(home, /quest: \{ kicker: "บอร์ดเควสต์", title: "เลือก Quest สำหรับโปรเจกต์ของคุณ"/);
  // The list view keeps the board as its own section.
  assert.match(home, /<GuildQuestBoard onStartBrief=\{startBrief\} \/>/);
  // Licensed pack art, and the unused fruit stall file is gone.
  assert.ok(existsSync(new URL("../../../public/lab/town/art/sv/notice_board.png", import.meta.url)));
  assert.ok(!existsSync(new URL("../../../public/lab/town/art/sv/market_stall_fruit.png", import.meta.url)));
});

test("Enter talks again after a tap on a menu button: focus goes back to the game", () => {
  // Owner, 2026-12-17: "กด enter แล้วมันชอบไปค้างกรอบเหลืองที่ปุ่มล่าสุดอยู่ทุกครั้ง".
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(src, /const focusGame = useCallback\(\(\) => \{\s*window\.setTimeout\(\(\) => canvasRef\.current\?\.focus/);
  // Closing a panel or the menu never puts focus back on a tab button.
  assert.ok(!src.includes("guideTabRef") && !src.includes("heroTabRef"));
  for (const fn of ["closeGuide", "closeHeroMenu", "closeMenu", "pickHero", "startGame"]) {
    const body = src.slice(src.indexOf(`const ${fn} = useCallback`), src.indexOf("}, [", src.indexOf(`const ${fn} = useCallback`)));
    assert.ok(body.includes("focusGame()"), `${fn} gives focus back to the game`);
  }
  // A mouse or touch press (click detail > 0) on an on/off item gives focus back; the keyboard keeps it.
  assert.match(src, /act\(\);\s*if \(e\.detail > 0\) focusGame\(\);/);
  // Panels take focus only when opened from the keyboard.
  assert.match(src, /if \(guideOpen && focusPanelRef\.current\)/);
  assert.match(src, /if \(heroMenuOpen && focusPanelRef\.current\)/);
  // Esc closes the menu; Enter on the game itself still interacts.
  assert.match(src, /menuOpenRef\.current && k === "escape"/);
  assert.match(src, /\(k === "enter" \|\| k === " " \|\| k === "z" \|\| k === "e"\)/);
});

test("hero select: how to play, with the real keys", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const sel = src.slice(src.indexOf('id="hero-select-title"'), src.indexOf("{playing && guideOpen"));
  const selText = sel.replace(/<span className=\{styles\.keys\}>([^<]*)<\/span>/g, "$1");
  assert.ok(selText.includes("ลูกศร หรือ WASD"));
  assert.ok(selText.includes("ปุ่ม A · Enter หรือ Z"));
  assert.ok(selText.includes("แตะค้างแล้วลากจอยบนจอ"));
  assert.ok(selText.includes("ปุ่มโจมตี กดค้างเพื่อชาร์จ (X) · แดช (Shift) · หลบ (C)"));
  assert.match(src, /arrowup: "up",\s*w: "up"/);
  // X / B go through bPress, which is pressB outside a Bug Hunt fight.
  assert.match(src, /k === "x" \|\| k === "b"[\s\S]{0,80}bPress\(\)/);
  assert.match(src, /const bPress = useCallback\(\(\) => \{[\s\S]{0,540}pressB\(\);/);
});

test("list view: back to town sits beside the CV link, with CV most prominent", () => {
  const home = readFileSync(new URL("../../components/home/PortfolioHome.tsx", import.meta.url), "utf8");
  const nav = home.slice(home.indexOf('className="nav-link-group"'), home.indexOf("</nav>"));
  const group = nav.slice(0, nav.indexOf('className="nav-actions"'));
  assert.ok(!group.includes("กลับไปที่เมือง"), "not among the section links");
  assert.deepEqual(
    [...group.matchAll(/href="(#[^"]+)"/g)].map((m) => m[1]),
    ["#work", "#engineering-qa", "#about", "#career"],
  );
  const actions = nav.slice(nav.indexOf('className="nav-actions"'));
  assert.ok(actions.indexOf("กลับไปที่เมือง") < actions.indexOf("Tech &amp; AI Product CV (PDF)"));
  assert.match(actions, /className="nav-cta nav-cta-town" onClick=\{showTown\}/);
  assert.match(actions, /className="nav-cta nav-cta-cv"\s+href=\{techCv\.src\}\s+target="_blank"\s+rel="noopener noreferrer"/);
  const css = readFileSync(new URL("../../app/pixel-theme.css", import.meta.url), "utf8");
  assert.match(css, /\.nav-cta-town \{\s*box-shadow: 3px 3px 0 var\(--amber\);/);
  assert.match(css, /\.nav-cta-cv \{\s*background: var\(--accent\);/);
  assert.match(css, /\.nav-actions \.nav-cta \{[^}]*min-height: 44px;/);
});

test("town HUD: quick-read HR list button and Tech CV link sit together", () => {
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /ดูพอร์ตแบบอ่านไว \(HR\)/);
  assert.match(scene, /href=\{techCv\.src\}\s+target="_blank"\s+rel="noopener noreferrer"/);
  assert.match(scene, /Tech CV \(PDF\)/);
});

test("text box: on a sideways phone it stands beside the pad, not above it", () => {
  // Measured 2026-12-24: lifted above the pad it ran 11-81px off the top of a sideways phone.
  const css = readFileSync(new URL("../../components/town/TownScene.module.css", import.meta.url), "utf8");
  const sideways = css.slice(css.lastIndexOf("@media (any-pointer: coarse) and (orientation: landscape) and (max-height: 480px)"));
  const rule = sideways.match(/\.dialog:not\(\.dialogInSelect\) \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /bottom: max\(12px, env\(safe-area-inset-bottom\)\);/);
  assert.match(rule, /width: min\(720px, calc\(100% - 320px\)\);/);
  assert.match(rule, /max-height: /);
  assert.match(rule, /overflow-y: auto;/);
});

test("town art: canvases drawn once are CPU-backed so a GPU context loss cannot blank them", () => {
  // Owner bug 2026-12-18: the ground vanished after a flicker (GPU context loss on Android).
  const art = readFileSync(new URL("../../town/townArt.ts", import.meta.url), "utf8");
  const calls = art.match(/getContext\("2d"[^)]*\)/g) ?? [];
  assert.ok(calls.length >= 4);
  for (const call of calls) assert.ok(call.includes("willReadFrequently: true"), `${call} is CPU-backed`);
  const renderer = readFileSync(new URL("../../town/townRenderer.ts", import.meta.url), "utf8");
  const start = renderer.indexOf("export function prerenderGround");
  const body = renderer.slice(start, renderer.indexOf("\n}\n", start));
  assert.match(body, /getContext\("2d", \{ willReadFrequently: true \}\)/);
});

test("leaving a room: a first frame whose time runs backwards leaves the camera on the map", () => {
  // Live bug 2026-12-24: the frame after a room carried a time from before the loop restarted,
  // the eased camera reach went far below zero and the town showed blank for seconds.
  const { frameSeconds, cameraFor } = townLogic;
  const { TOWN_TILE } = townMap;
  assert.equal(frameSeconds(1000, 3000), 0, "2 s backwards");
  assert.equal(frameSeconds(1000, 1000.4), 0, "a hair backwards");
  assert.equal(frameSeconds(1016, 1000), 0.016);
  assert.equal(frameSeconds(9000, 1000), 0.05, "a long gap still counts as one short step");

  // The scene's own easing of that reach, first frame 2 s back, then normal frames; no fight.
  const worldH = TOWN_ROWS * TOWN_TILE;
  let last = 3000;
  let reach = 0;
  for (const now of [1000, 1016, 1033, 1050]) {
    const step = frameSeconds(now, last) * 160;
    last = now;
    reach += Math.min(step, Math.max(-step, 0 - reach));
    assert.equal(reach, 0, `reach at ${now}`);
    const cam = cameraFor(80, 80, 250, 300, TOWN_COLS * TOWN_TILE, worldH + reach);
    assert.ok(cam.y >= 0 && cam.y + 300 <= worldH, `the view stays on the map at ${now}`);
  }

  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const frame = scene.slice(scene.indexOf("const frame = (now: number) => {"));
  assert.match(frame.slice(0, 200), /const dt = frameSeconds\(now, last\);/);
  assert.match(frame, /const extraStep = reduced \? Infinity : dt \* 160;/);
});

test("canvasOnCpu: touch tablets and scaled touch screens use CPU, phones and non-touch do not", () => {
  const { canvasOnCpu } = townLogic;
  assert.equal(canvasOnCpu(1228, 717, 2, true), true);
  assert.equal(canvasOnCpu(800, 1280, 1, true), true, "below pixel budget, short side >= 600");
  assert.equal(canvasOnCpu(412, 915, 2.625, true), false);
  assert.equal(canvasOnCpu(915, 412, 2.625, true), false);
  assert.equal(canvasOnCpu(1280, 800, 2, false), false);
  assert.equal(canvasOnCpu(1280, 800, 0, true), true);
});

test("canvasPixelRatio caps touch DPR at 2 by integer divisor without flipping phones to CPU", () => {
  const { canvasPixelRatio, canvasOnCpu } = townLogic;
  assert.equal(canvasPixelRatio(412, 915, 3, true), 1.5);
  assert.equal(canvasPixelRatio(412, 915, 2.625, true), 2.625 / 2);
  assert.equal(canvasPixelRatio(412, 915, 3, false), 3);
  assert.equal(canvasOnCpu(412, 915, 2.625, true), false);
});

test("canvases redrawn every frame all use drawsOnCpu and have no bare getContext(\"2d\")", () => {
  const files = [
    "../../components/town/TownScene.tsx",
    "../../components/town/RoomScene.tsx",
    "../../components/town/FestivalScene.tsx",
    "../../components/town/LanternScene.tsx",
    "../../components/town/RewardReveal.tsx",
    "../../components/town/games/GameShell.tsx",
  ];
  // Portraits and previews too: Jai's redraws every frame while he talks (Owner 2026-12-27: flicker again).
  for (const rel of files) {
    const src = readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.match(src, /\bdrawsOnCpu\b/, `${rel} uses drawsOnCpu`);
    assert.doesNotMatch(src, /getContext\("2d"\)/, `${rel} has no bare getContext("2d")`);
  }
});

test("actionTarget: people close by beat the fountain; cats and other faced targets stay unchanged", () => {
  const { TOWN_FOUNTAIN } = townMap;
  const facingFountain = createWalker({ x: TOWN_FOUNTAIN.x, y: TOWN_FOUNTAIN.y + TOWN_FOUNTAIN.h }, "up");
  const diag = [{ x: facingFountain.tile.x + 1, y: facingFountain.tile.y - 1 }];
  assert.deepEqual(actionTarget(facingFountain, [], [], [diag]), { kind: "folk", index: 0 });
  assert.deepEqual(actionTarget(facingFountain, [], [], []), { kind: "fountain" });
  assert.deepEqual(actionTarget(facingFountain, [], [diag], []), { kind: "fountain" });

  const inn = TOWN_BUILDINGS.find((b) => b.id === "inn")!;
  const atDoor = createWalker(doorApproach(inn), "up");
  assert.deepEqual(actionTarget(atDoor, [], [], [[{ x: atDoor.tile.x + 1, y: atDoor.tile.y }]]), {
    kind: "building",
    building: inn,
  });
  const atBoard = createWalker({ x: NOTICE_BOARD.x, y: NOTICE_BOARD.y + 1 }, "up");
  assert.deepEqual(actionTarget(atBoard, [], [], [[{ x: atBoard.tile.x + 1, y: atBoard.tile.y }]]), {
    kind: "notice-board",
  });
  const facingJai = createWalker({ x: 10, y: 10 }, "right");
  assert.deepEqual(actionTarget(facingJai, [{ x: 11, y: 10 }], [], [[{ x: 10, y: 11 }]]), { kind: "jai" });
});

test("pond: facing water from the edge gives pond; facing away does not; townsperson in reach wins", () => {
  const atShore = (facing: "up" | "down" | "left" | "right") => createWalker({ x: 12, y: 22 }, facing);
  assert.deepEqual(findInteraction(atShore("left"), []), { kind: "pond" });
  assert.deepEqual(actionTarget(atShore("left"), []), { kind: "pond" });
  for (const dir of ["right", "up", "down"] as const) {
    assert.notEqual(findInteraction(atShore(dir), [])?.kind, "pond", `facing ${dir}`);
  }
  const nearFolk = [[{ x: 12, y: 21 }]];
  assert.deepEqual(actionTarget(atShore("left"), [], [], nearFolk), { kind: "folk", index: 0 });
  const nearJai = [{ x: 13, y: 22 }];
  assert.deepEqual(actionTarget(atShore("left"), nearJai, [], []), { kind: "jai" });

  // Pier (9..11,23) any facing and (12,23) facing left give { kind: "pond", now: true }.
  for (const dir of ["left", "up", "down", "right"] as const) {
    assert.deepEqual(findInteraction(createWalker({ x: 9, y: 23 }, dir), []), { kind: "pond", now: true });
  }
  assert.deepEqual(findInteraction(createWalker({ x: 12, y: 23 }, "left"), []), { kind: "pond", now: true });
  assert.deepEqual(findInteraction(createWalker({ x: 11, y: 23 }, "left"), []), { kind: "pond", now: true });
});

test("pier: tiles are walkable and reachable, other pond tiles solid, and freeMove stops at the end", async () => {
  const { TOWN_PIER, TOWN_POND, isPierTile } = townMap;
  const { createFreeHero, stepFreeHero } = await import("../../town/freeMove.ts");
  const reach = reachableFrom(TOWN_SPAWN);
  for (let y = TOWN_POND.y; y < TOWN_POND.y + TOWN_POND.h; y += 1) {
    for (let x = TOWN_POND.x; x < TOWN_POND.x + TOWN_POND.w; x += 1) {
      if (isPierTile(x, y)) {
        assert.equal(isTownTileSolid(x, y), false, `pier tile ${x},${y} must be walkable`);
        assert.equal(reach.has(`${x},${y}`), true, `pier tile ${x},${y} must be reachable`);
      } else {
        assert.equal(isTownTileSolid(x, y), true, `pond tile ${x},${y} must be solid`);
      }
    }
  }
  assert.equal(TOWN_PIER.x, 9);
  assert.equal(TOWN_PIER.y, 23);
  assert.equal(TOWN_PIER.w, 3);
  assert.equal(TOWN_PIER.h, 1);

  const blocked = makeBlocked([]);
  let hero = createFreeHero({ x: 12, y: 23 }, "left");
  for (let i = 0; i < 180; i += 1) {
    hero = stepFreeHero(hero, { x: -1, y: 0 }, 1 / 60, blocked);
  }
  assert.equal(Math.round(hero.x), 9, "stops on pier end x=9");
  assert.equal(Math.round(hero.y), 23, "stays on pier y=23");
  assert.ok(hero.x >= 8.79, `hero walked off pier end: ${hero.x}`);
});

test("a press just after the text finished by itself picks no choice (QA re-test, 2026-12-27)", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  // Typed out, or shown at once with reduced motion: both start the guard. A new text clears it.
  assert.equal(src.split("textDoneAtRef.current = performance.now();").length - 1, 2);
  assert.match(src, /if \(!dialog\) return;\s*textDoneAtRef\.current = 0;/);
  assert.match(src, /textDoneAtRef\.current < TEXT_DONE_GUARD_MS\) return;\s*const c = d\.choices\[choiceIndex\];/);
});

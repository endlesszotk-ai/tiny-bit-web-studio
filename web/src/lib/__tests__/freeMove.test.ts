import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  ATTACK_MOVE_FACTOR,
  DIR8_VEC,
  PUNY_ROW8,
  boxBlocked,
  createFreeHero,
  dir8FromVector,
  heroTile,
  heroTiles,
  heroWalker,
  inputFromKeys,
  moveWithCollision,
  steerToward,
  stepFreeHero,
  toDir4,
  type Dir8,
  type FreeHero,
} from "../../town/freeMove.ts";
import { STICK_DEAD, STICK_RADIUS, stickVector } from "../../town/joystick.ts";

const OPEN = () => false;
const FPS = 1 / 60;
const SQ = Math.SQRT1_2;

function run(
  start: FreeHero,
  input: { x: number; y: number },
  seconds: number,
  blocked: (x: number, y: number) => boolean = OPEN,
  opts?: { speed?: number; speedFactor?: number },
): FreeHero {
  let h = start;
  const steps = Math.round(seconds / FPS);
  for (let i = 0; i < steps; i++) h = stepFreeHero(h, input, FPS, blocked, opts);
  return h;
}

test("dir8FromVector picks the nearest of 8 directions", () => {
  const cases: [number, number, Dir8][] = [
    [1, 0, "right"],
    [1, 1, "down-right"],
    [0, 1, "down"],
    [-1, 1, "down-left"],
    [-1, 0, "left"],
    [-1, -1, "up-left"],
    [0, -1, "up"],
    [1, -1, "up-right"],
  ];
  for (const [x, y, want] of cases) assert.equal(dir8FromVector(x, y), want);
  assert.equal(dir8FromVector(0, 0), null);
  assert.equal(dir8FromVector(0.9, 0.2), "right");
  for (const d of Object.keys(DIR8_VEC) as Dir8[]) {
    assert.equal(dir8FromVector(DIR8_VEC[d].x, DIR8_VEC[d].y), d);
  }
});

test("toDir4 keeps cardinals and maps diagonals to their vertical part", () => {
  assert.equal(toDir4("left"), "left");
  assert.equal(toDir4("up-left"), "up");
  assert.equal(toDir4("up-right"), "up");
  assert.equal(toDir4("down-right"), "down");
  assert.equal(toDir4("down-left"), "down");
});

test("PUNY_ROW8 uses rows 0 to 7 once each", () => {
  const rows = Object.values(PUNY_ROW8).sort((a, b) => a - b);
  assert.deepEqual(rows, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(PUNY_ROW8.down, 0);
  assert.equal(PUNY_ROW8.right, 2);
  assert.equal(PUNY_ROW8.up, 4);
  assert.equal(PUNY_ROW8.left, 6);
});

test("inputFromKeys normalises diagonals and cancels opposites", () => {
  const diag = inputFromKeys(["up", "right"]);
  assert.ok(diag.x > 0 && diag.y < 0);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-9);
  assert.deepEqual(inputFromKeys(["left", "right"]), { x: 0, y: 0 });
  assert.deepEqual(inputFromKeys([]), { x: 0, y: 0 });
  assert.deepEqual(inputFromKeys(["right", "right"]), { x: 1, y: 0 });
});

test("heroTile rounds and heroTiles counts the overlapped tiles", () => {
  assert.deepEqual(heroTile({ x: 3.4, y: 5.6 }), { x: 3, y: 6 });
  assert.equal(heroTiles({ x: 3, y: 3 }).length, 1);
  assert.equal(heroTiles({ x: 3.5, y: 3 }).length, 2);
  assert.equal(heroTiles({ x: 3.5, y: 3.5 }).length, 4);
  // Flush to an edge (box right edge exactly at 5) does not count tile 5.
  assert.equal(heroTiles({ x: 4.2, y: 3 }).length, 1);
});

test("heroWalker is a standing grid view with a cardinal facing", () => {
  const free = { ...createFreeHero({ x: 3.4, y: 5.6 }, "down-left"), walkClock: 1.5 };
  assert.deepEqual(heroWalker(free), {
    tile: { x: 3, y: 6 },
    target: null,
    progress: 0,
    facing: "down",
    walkClock: 1.5,
  });
  assert.equal(heroWalker(createFreeHero({ x: 2, y: 2 }, "up-right")).facing, "up");
  assert.equal(heroWalker(createFreeHero({ x: 2, y: 2 }, "left")).facing, "left");
});

test("open field: one second of full input covers about 6 tiles", () => {
  const h = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1);
  assert.ok(Math.abs(h.x - 6) < 0.6, `x=${h.x}`);
  assert.equal(h.y, 0);
});

test("diagonal input moves as far as straight input", () => {
  const straight = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1);
  const diag = run(createFreeHero({ x: 0, y: 0 }), { x: SQ, y: SQ }, 1);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - straight.x) < 0.1);
  assert.equal(diag.facing, "down-right");
});

test("half input is half speed and speedFactor scales the speed", () => {
  const full = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1).x;
  const half = run(createFreeHero({ x: 0, y: 0 }), { x: 0.5, y: 0 }, 1).x;
  const attack = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1, OPEN, {
    speedFactor: ATTACK_MOVE_FACTOR,
  }).x;
  assert.ok(Math.abs(half / full - 0.5) < 0.05, `half ${half / full}`);
  assert.ok(Math.abs(attack / full - 0.7) < 0.05, `attack ${attack / full}`);
});

test("input longer than 1 is clamped", () => {
  const full = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1).x;
  const over = run(createFreeHero({ x: 0, y: 0 }), { x: 3, y: 0 }, 1).x;
  assert.ok(Math.abs(over - full) < 1e-9);
});

test("releasing input stops quickly, resets walkClock and keeps facing", () => {
  const moving = run(createFreeHero({ x: 0, y: 0 }), { x: 0, y: -1 }, 0.5);
  assert.ok(moving.walkClock > 0);
  assert.equal(moving.facing, "up");
  const soon = run(moving, { x: 0, y: 0 }, 0.2);
  assert.ok(Math.hypot(soon.vx, soon.vy) < 0.5);
  const stopped = run(moving, { x: 0, y: 0 }, 0.6);
  assert.equal(stopped.vx, 0);
  assert.equal(stopped.vy, 0);
  assert.equal(stopped.walkClock, 0);
  assert.equal(stopped.facing, "up");
});

test("weight (Owner 2026-12-19): a short stop and a 2-tile stride", () => {
  const moving = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1);
  const stopped = run(moving, { x: 0, y: 0 }, 0.6);
  assert.ok(stopped.x - moving.x < 0.35, `coast ${stopped.x - moving.x}`);
  // walkClock 0.5 = one 4-cell cycle (townCast: floor(walkClock * 8) % 4).
  const start = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1);
  assert.ok(Math.abs(start.walkClock * 2 - start.x / 2) < 0.05, `cycles ${start.walkClock * 2} vs ${start.x / 2}`);
});

test("town and gallery walk at the same default pace (Owner 2026-12-24)", () => {
  const h = run(createFreeHero({ x: 0, y: 0 }), { x: 1, y: 0 }, 1);
  assert.ok(Math.abs(h.x - 6) < 0.6, `x=${h.x}`);
  for (const name of ["TownScene", "RoomScene", "GalleryScene"]) {
    const scene = readFileSync(new URL(`../../components/town/${name}.tsx`, import.meta.url), "utf8");
    assert.doesNotMatch(scene, /STROLL/, name);
    assert.doesNotMatch(scene, /stepFreeHero\([^;]*speed:/, name);
  }
});

test("stepFreeHero does not mutate its input", () => {
  const h = createFreeHero({ x: 2, y: 2 });
  const copy = { ...h };
  stepFreeHero(h, { x: 1, y: 0 }, FPS, OPEN);
  assert.deepEqual(h, copy);
});

test("tiny input leaves facing alone", () => {
  const h = stepFreeHero(createFreeHero({ x: 2, y: 2 }, "left"), { x: 0, y: 0.1 }, FPS, OPEN);
  assert.equal(h.facing, "left");
});

test("wall: walking right stops flush, a diagonal slides along it", () => {
  const wall = (x: number) => x >= 5;
  const stopped = run(createFreeHero({ x: 1, y: 3 }), { x: 1, y: 0 }, 2, wall);
  assert.ok(stopped.x + 0.8 <= 5, `x=${stopped.x}`);
  assert.ok(Math.abs(stopped.x - (5 - 0.5 - 0.3)) < 0.01);
  assert.equal(stopped.vx, 0);

  const slide = run(createFreeHero({ x: 3, y: 3 }), { x: SQ, y: SQ }, 2, wall);
  assert.ok(slide.x + 0.8 <= 5);
  assert.ok(slide.y > 6, `y=${slide.y}`);
});

test("no tunnelling through a one tile wall on a long step", () => {
  const wall = (x: number) => x === 3;
  const h = stepFreeHero(createFreeHero({ x: 1, y: 0 }), { x: 1, y: 0 }, 0.5, wall);
  assert.ok(h.x + 0.8 <= 3, `x=${h.x}`);
  const direct = moveWithCollision(1, 0, 6, 0, wall);
  assert.ok(direct.hitX && direct.x + 0.8 <= 3);
});

test("moveWithCollision moves freely when the start box is already blocked", () => {
  const r = moveWithCollision(2, 2, 1, -1, () => true);
  assert.deepEqual(r, { x: 3, y: 1, hitX: false, hitY: false });
});

test("corner nudge: a hero slightly off a lane slides around a lone tile", () => {
  const lone = (x: number, y: number) => x === 3 && y === 2;
  const h = run(createFreeHero({ x: 3.7, y: 4 }), { x: 0, y: -1 }, 1.5, lone);
  assert.ok(h.x > 3.79 && h.x <= 4, `x=${h.x}`); // nudged just far enough to clear the tile
  assert.ok(h.y < 1.8, `y=${h.y}`);
});

test("corner nudge: no open lane in reach means the hero stays blocked", () => {
  const lone = (x: number, y: number) => x === 3 && y === 2;
  const exact = run(createFreeHero({ x: 3, y: 4 }), { x: 0, y: -1 }, 1.5, lone);
  assert.equal(exact.x, 3);
  assert.ok(exact.y > 2.8);
  const far = run(createFreeHero({ x: 3.35, y: 4 }), { x: 0, y: -1 }, 1.5, lone);
  assert.equal(far.x, 3.35);
  assert.ok(far.y > 2.8);
});

test("fuzz: a free hero never ends a step inside a blocked tile", () => {
  const size = 12;
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const scatter = new Set<string>();
  for (let i = 0; i < 25; i++) {
    const x = 1 + Math.floor(rand() * (size - 2));
    const y = 1 + Math.floor(rand() * (size - 2));
    if (x !== 1 || y !== 1) scatter.add(`${x},${y}`);
  }
  const blocked = (x: number, y: number) =>
    x < 0 || y < 0 || x >= size || y >= size || scatter.has(`${x},${y}`);
  let h = createFreeHero({ x: 1, y: 1 });
  let input = { x: 0, y: 0 };
  for (let i = 0; i < 600; i++) {
    if (i % 10 === 0) {
      const a = rand() * Math.PI * 2;
      const m = rand() < 0.15 ? 0 : 0.3 + rand() * 0.7;
      input = { x: Math.cos(a) * m, y: Math.sin(a) * m };
    }
    const dt = rand() < 0.1 ? 0.1 : FPS;
    h = stepFreeHero(h, input, dt, blocked);
    assert.ok(!boxBlocked(h.x, h.y, blocked), `blocked at step ${i}: ${h.x},${h.y}`);
  }
});

test("steerToward gives a unit vector, zero when close", () => {
  const h = createFreeHero({ x: 1, y: 1 });
  const v = steerToward(h, 4, 5);
  assert.ok(Math.abs(v.x - 0.6) < 1e-9 && Math.abs(v.y - 0.8) < 1e-9);
  assert.deepEqual(steerToward(h, 1.02, 1.02), { x: 0, y: 0 });
});

test("stickVector: dead zone, full radius, halfway and direction", () => {
  assert.deepEqual(stickVector(STICK_DEAD - 1, 0), { x: 0, y: 0 });
  const full = stickVector(STICK_RADIUS * 2, 0);
  assert.ok(Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-9);
  const mid = (STICK_DEAD + STICK_RADIUS) / 2;
  const half = stickVector(0, -mid);
  assert.ok(Math.abs(Math.hypot(half.x, half.y) - 0.5) < 1e-9);
  assert.ok(half.y < 0 && Math.abs(half.x) < 1e-9);
  const diag = stickVector(30, 30);
  assert.ok(Math.abs(diag.x - diag.y) < 1e-9 && diag.x > 0);
});

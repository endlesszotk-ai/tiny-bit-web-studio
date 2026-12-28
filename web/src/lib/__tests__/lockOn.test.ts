import assert from "node:assert/strict";
import test from "node:test";
import type { Enemy } from "../../town/bugHunt/enemies.ts";
import {
  aimVector,
  dir8Toward,
  FIREBALL_SPLASH,
  fireballBlast,
  fireballStop,
  lockTarget,
  swordPoints,
  unitDir,
} from "../../town/bugHunt/lockOn.ts";
import { ATTACKS } from "../../town/townAttack.ts";

const enemy = (kind: "404" | "boss", x: number, y: number): Enemy => ({ kind, x, y }) as Enemy;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("lockTarget picks the nearest enemy in range", () => {
  const far = { x: 5, y: 0 };
  const nearer = { x: 2, y: 1 };
  assert.equal(lockTarget({ x: 0, y: 0 }, [far, nearer]), nearer);
});

test("lockTarget returns null when empty or out of range", () => {
  assert.equal(lockTarget({ x: 0, y: 0 }, []), null);
  assert.equal(lockTarget({ x: 0, y: 0 }, [{ x: 7, y: 0 }]), null);
});

test("lockTarget keeps the first of equally near enemies", () => {
  const a = { x: 3, y: 0 };
  const b = { x: -3, y: 0 };
  assert.equal(lockTarget({ x: 0, y: 0 }, [a, b]), a);
});

test("dir8Toward snaps to the nearest of eight directions", () => {
  const o = { x: 0, y: 0 };
  assert.equal(dir8Toward(o, { x: 1, y: 0 }), "right");
  assert.equal(dir8Toward(o, { x: 1, y: 1 }), "down-right");
  assert.equal(dir8Toward(o, { x: 0, y: -1 }), "up");
  assert.equal(dir8Toward(o, { x: -1, y: -0.3 }), "left");
  assert.equal(dir8Toward(o, { x: -1, y: -0.6 }), "up-left");
  assert.equal(dir8Toward(o, { x: 0, y: 0 }), "down");
});

test("aimVector and unitDir are unit length", () => {
  const v = aimVector({ x: 1, y: 1 }, { x: 4, y: 5 });
  close(Math.hypot(v.x, v.y), 1);
  assert.deepEqual(aimVector({ x: 2, y: 2 }, { x: 2, y: 2 }), { x: 0, y: 1 });
  const d = unitDir("down-right");
  close(Math.hypot(d.x, d.y), 1);
});

test("swordPoints reaches along the aim from the real position", () => {
  const pts = swordPoints({ x: 10, y: 10 }, { x: 1, y: 0 }, () => false);
  assert.equal(pts.length, 2);
  close(pts[0].x, 10.6);
  close(pts[0].y, 10);
  close(pts[1].x, 11.3);
});

test("swordPoints stops at a wall but ignores the hero's own tile", () => {
  assert.deepEqual(swordPoints({ x: 10, y: 10 }, { x: 1, y: 0 }, (x) => x === 11), []);
  assert.equal(swordPoints({ x: 10, y: 10 }, { x: 1, y: 0 }, (x) => x === 12).length, 2);
  assert.equal(swordPoints({ x: 10, y: 10 }, { x: 1, y: 0 }, (x) => x === 10).length, 2);
});

test("fireballBlast is the centre plus four offsets", () => {
  const c = { x: 4, y: 7 };
  const blast = fireballBlast(c);
  assert.equal(blast.length, 5);
  assert.deepEqual(blast[0], c);
  close(blast[1].x, 4 + FIREBALL_SPLASH);
  close(blast[4].y, 7 - FIREBALL_SPLASH);
});

test("fireballStop counts tiles up to the first enemy", () => {
  const tiles = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  assert.equal(fireballStop(tiles, [enemy("404", 1, 0.2)]), 2);
  assert.equal(fireballStop(tiles, [enemy("404", 9, 9)]), 3);
  assert.equal(fireballStop([], [enemy("404", 0, 0)]), 0);
});

test("fireballStop uses the wider reach for the boss", () => {
  const tiles = [
    { x: 5, y: 3.9 },
    { x: 5, y: 6.1 },
  ];
  assert.equal(fireballStop(tiles, [enemy("boss", 5, 5)]), 1);
  assert.equal(fireballStop(tiles, [enemy("404", 5, 5)]), 2);
});

test("warrior swings sooner", () => {
  assert.ok(ATTACKS.warrior.release < 0.1);
  assert.equal(ATTACKS.warrior.pose, 0.3);
});

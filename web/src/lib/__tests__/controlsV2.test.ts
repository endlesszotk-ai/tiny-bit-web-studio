import assert from "node:assert/strict";
import test from "node:test";
import { clampKnob, stickDir, STICK_RADIUS } from "../../town/joystick.ts";
import {
  absorbHit,
  canAttackAs,
  canDodge,
  CLASS_STATS,
  chargeRatioAs,
  dodgeEnd,
  isPerfectDodge,
  newGuard,
  regenGuard,
  releaseKindAs,
  rollAngle,
  shieldsLabel,
  timeScale,
  type Threat,
} from "../../town/bugHunt/classKit.ts";

const open = () => false;
const bug = (x: number, y: number, extra: Partial<Threat> = {}): Threat => ({ x, y, boss: false, charging: false, harmful: true, ...extra });

// -------------------------------------------------------------- joystick
test("stickDir: dead zone gives no direction", () => {
  assert.equal(stickDir(0, 0, null), null);
  assert.equal(stickDir(8, 8, "left"), null);
});

test("stickDir: four directions, dy > 0 is down", () => {
  assert.equal(stickDir(30, 2, null), "right");
  assert.equal(stickDir(-30, 2, null), "left");
  assert.equal(stickDir(2, 30, null), "down");
  assert.equal(stickDir(2, -30, null), "up");
  assert.equal(stickDir(20, 20, null), "right");
});

test("stickDir: hysteresis keeps the axis near the diagonal and switches when clearly past", () => {
  assert.equal(stickDir(20, 24, "right"), "right");
  assert.equal(stickDir(20, 26, "right"), "down");
  assert.equal(stickDir(24, 20, "down"), "down");
  assert.equal(stickDir(26, 20, "down"), "right");
  assert.equal(stickDir(-20, -24, "left"), "left");
});

test("clampKnob: long is scaled, short unchanged, zero stays zero", () => {
  const long = clampKnob(300, 400);
  assert.ok(Math.abs(Math.hypot(long.x, long.y) - STICK_RADIUS) < 1e-9);
  assert.ok(Math.abs(long.x / long.y - 0.75) < 1e-9);
  assert.deepEqual(clampKnob(10, -5), { x: 10, y: -5 });
  assert.deepEqual(clampKnob(0, 0), { x: 0, y: 0 });
  assert.deepEqual(clampKnob(0, 100, 10), { x: 0, y: 10 });
});

// ----------------------------------------------------------- class stats
test("CLASS_STATS: mage hits twice as hard, archer is fast and pierces", () => {
  assert.equal(CLASS_STATS.mage.damageMul, 2);
  assert.equal(CLASS_STATS.warrior.damageMul, 1);
  assert.equal(CLASS_STATS.archer.damageMul, 1);
  assert.equal(CLASS_STATS.archer.cooldown, 0.25);
  assert.equal(CLASS_STATS.archer.chargeSeconds, 1.2);
  assert.equal(CLASS_STATS.warrior.cooldown, 0.45);
  assert.equal(CLASS_STATS.mage.chargeSeconds, 2);
  assert.equal(CLASS_STATS.archer.pierce, true);
  assert.equal(CLASS_STATS.warrior.pierce, false);
  assert.equal(CLASS_STATS.mage.pierce, false);
});

test("canAttackAs: class cooldowns", () => {
  assert.equal(canAttackAs("archer", 5, null), true);
  assert.equal(canAttackAs("archer", 5.25, 5), true);
  assert.equal(canAttackAs("archer", 5.2, 5), false);
  assert.equal(canAttackAs("warrior", 5.25, 5), false);
  assert.equal(canAttackAs("warrior", 5.55, 5), true);
});

test("charge by class: archer charges at 1.2 s, warrior does not", () => {
  assert.equal(releaseKindAs("archer", 1.2), "charge");
  assert.equal(releaseKindAs("archer", 1.1), "attack");
  assert.equal(releaseKindAs("warrior", 1.2), "attack");
  assert.equal(releaseKindAs("warrior", 2), "charge");
  assert.equal(chargeRatioAs("archer", 0.6), 0.5);
  assert.equal(chargeRatioAs("archer", 5), 1);
  assert.equal(chargeRatioAs("mage", -1), 0);
});

// ----------------------------------------------------------------- dodge
test("dodgeEnd: one tile on open ground, in place when blocked, from the target mid-step", () => {
  assert.deepEqual(dodgeEnd({ x: 5, y: 5 }, null, "right", open), { x: 6, y: 5 });
  assert.deepEqual(dodgeEnd({ x: 5, y: 5 }, null, "up", open), { x: 5, y: 4 });
  assert.deepEqual(dodgeEnd({ x: 5, y: 5 }, null, "right", (x) => x === 6), { x: 5, y: 5 });
  assert.deepEqual(dodgeEnd({ x: 5, y: 5 }, { x: 6, y: 5 }, "right", open), { x: 7, y: 5 });
  assert.deepEqual(dodgeEnd({ x: 5, y: 5 }, { x: 6, y: 5 }, "right", (x) => x === 7), { x: 6, y: 5 });
});

test("canDodge: cooldown", () => {
  assert.equal(canDodge(1, null), true);
  assert.equal(canDodge(1.5, 1), false);
  assert.equal(canDodge(1.6, 1), true);
});

test("rollAngle: quarter-turn steps, zero when reduced or outside the roll", () => {
  assert.equal(rollAngle(0, false), 0);
  assert.equal(rollAngle(0.08, false), Math.PI / 2);
  assert.equal(rollAngle(0.16, false), Math.PI);
  assert.equal(rollAngle(0.25, false), (Math.PI * 3) / 2);
  assert.equal(rollAngle(0.3, false), 0);
  assert.equal(rollAngle(-0.1, false), 0);
  assert.equal(rollAngle(0.16, true), 0);
});

// ----------------------------------------------------------- perfect dodge
test("isPerfectDodge: radius, harmful, boss charging, cooldown", () => {
  const hero = { x: 10, y: 10 };
  assert.equal(isPerfectDodge(hero, [bug(11, 10)], 10, null), true);
  assert.equal(isPerfectDodge(hero, [bug(12, 10)], 10, null), false);
  assert.equal(isPerfectDodge(hero, [bug(11, 10, { harmful: false })], 10, null), false);
  assert.equal(isPerfectDodge(hero, [bug(12.5, 10, { boss: true, charging: true })], 10, null), true);
  assert.equal(isPerfectDodge(hero, [bug(12.5, 10, { boss: true, charging: false })], 10, null), false);
  assert.equal(isPerfectDodge(hero, [bug(11.5, 10, { boss: true, charging: false })], 10, null), true);
  assert.equal(isPerfectDodge(hero, [bug(11, 10)], 12, 10), false);
  assert.equal(isPerfectDodge(hero, [bug(11, 10)], 13, 10), true);
});

test("timeScale: slow while the slow-motion lasts", () => {
  assert.equal(timeScale(1, 1.5), 0.35);
  assert.equal(timeScale(1.5, 1.5), 1);
  assert.equal(timeScale(2, 1.5), 1);
});

// ---------------------------------------------------------------- shields
test("absorbHit: bug costs 1, boss costs 3, no overflow, none left is not absorbed", () => {
  const bugHit = absorbHit(newGuard(), "bug", 4);
  assert.equal(bugHit.absorbed, true);
  assert.deepEqual(bugHit.guard, { left: 2, lastHit: 4 });
  assert.deepEqual(absorbHit(newGuard(), "boss", 4).guard, { left: 0, lastHit: 4 });
  const low = absorbHit({ left: 1, lastHit: 0 }, "boss", 4);
  assert.equal(low.absorbed, true);
  assert.equal(low.guard.left, 0);
  const empty = absorbHit({ left: 0, lastHit: 0 }, "bug", 6);
  assert.equal(empty.absorbed, false);
  assert.deepEqual(empty.guard, { left: 0, lastHit: 6 });
});

test("regenGuard: +1 after 8 s, not before, capped, a hit resets the wait", () => {
  const g = { left: 1, lastHit: 2 };
  assert.equal(regenGuard(g, 9.9), g);
  assert.deepEqual(regenGuard(g, 10), { left: 2, lastHit: 10 });
  assert.deepEqual(regenGuard({ left: 2, lastHit: 10 }, 17.9), { left: 2, lastHit: 10 });
  const full = newGuard();
  assert.equal(regenGuard(full, 100), full);
  const hit = absorbHit({ left: 2, lastHit: 0 }, "bug", 7).guard;
  assert.equal(regenGuard(hit, 10), hit);
  assert.equal(regenGuard(hit, 15).left, 2);
});

test("guard functions do not mutate their input", () => {
  const g = Object.freeze({ left: 2, lastHit: 0 });
  absorbHit(g, "boss", 5);
  regenGuard(g, 50);
  assert.deepEqual(g, { left: 2, lastHit: 0 });
});

test("shieldsLabel: screen reader text", () => {
  assert.equal(shieldsLabel({ left: 2, lastHit: 0 }), "โล่ 2 จาก 3");
});

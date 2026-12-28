import assert from "node:assert/strict";
import test from "node:test";
import {
  BEAT_COOLDOWN,
  BEAT_DAMAGE,
  COMBO_WINDOW,
  NINE_PUSH_RADIUS,
  NINE_PUSH_TILES,
  NINE_SAFE,
  NINE_TEXT,
  SHAKE_SECONDS,
  STAMPEDE,
  STAMPEDE_SECONDS,
  catPoseCol,
  nextBeat,
  nineLives,
  stampedeAt,
} from "../../town/bugHunt/catKit.ts";
import { KNOCK_DECAY, POPUP_SECONDS, addPopup, pushBugs, startBossAgain, startWave1, stepWorld } from "../../town/bugHunt/enemies.ts";
import { newFx, nineLivesRings } from "../../town/bugHunt/fx.ts";

test("nextBeat: handles null, exact COMBO_WINDOW edge, cycling and timeout", () => {
  assert.equal(nextBeat(null, 0), 0);
  assert.equal(nextBeat(null, 5), 0);
  assert.equal(nextBeat(0, COMBO_WINDOW), 1);
  assert.equal(nextBeat(1, COMBO_WINDOW), 2);
  assert.equal(nextBeat(2, COMBO_WINDOW), 0);
  assert.equal(nextBeat(0, COMBO_WINDOW + 0.01), 0);
  assert.equal(nextBeat(1, COMBO_WINDOW + 0.01), 0);
  assert.equal(nextBeat(2, COMBO_WINDOW + 0.01), 0);
});

test("cat combo DPS does not exceed 3.34 per second", () => {
  const totalDmg = BEAT_DAMAGE.reduce((a, b) => a + b, 0);
  const totalTime = BEAT_COOLDOWN.reduce((a, b) => a + b, 0);
  assert.ok(totalDmg / totalTime <= 3.34, `DPS ${totalDmg / totalTime} > 3.34`);
});

test("catPoseCol: always clamped to 4-19 for beats and shake", () => {
  for (const act of [0, 1, 2, "shake"] as const) {
    for (const t of [-1, -0.01, 0, 0.05, 0.1, 0.2, 0.22, 0.35, SHAKE_SECONDS, 10]) {
      const col = catPoseCol(t, act);
      assert.ok(col >= 4 && col <= 19, `col=${col} out of range for act=${act} t=${t}`);
      if (act === "shake") assert.ok(col >= 16 && col <= 19);
      else assert.ok(col >= 4 + act * 4 && col <= 7 + act * 4);
    }
  }
});

test("STAMPEDE config has 7 cats, >= 2 per lane, all coats, lag in 0-1.6", () => {
  assert.equal(STAMPEDE.length, 7);
  for (const lane of [-1, 0, 1] as const) {
    assert.ok(STAMPEDE.filter((c) => c.lane === lane).length >= 2, `lane ${lane} needs >= 2 cats`);
  }
  const coats = new Set(STAMPEDE.map((c) => c.coat));
  assert.deepEqual([...coats].sort(), ["ginger", "grey", "tuxedo"]);
  for (const c of STAMPEDE) assert.ok(c.lag >= 0 && c.lag <= 1.6);
});

test("stampedeAt: respects reaches, skips blocked lanes, holds still when reduced, empty outside duration", () => {
  assert.deepEqual(stampedeAt(-0.1, [4, 4, 4], false), []);
  assert.deepEqual(stampedeAt(STAMPEDE_SECONDS, [4, 4, 4], false), []);
  assert.deepEqual(stampedeAt(STAMPEDE_SECONDS + 0.5, [4, 4, 4], true), []);

  const blockedMiddle = stampedeAt(0.3, [4, 0, 2], false);
  assert.ok(blockedMiddle.every((c) => c.lane !== 0));
  for (const c of blockedMiddle) {
    const reach = [4, 0, 2][c.lane + 1];
    assert.ok(c.along >= -1.5 && c.along <= reach + 0.5);
    assert.ok(c.alpha >= 0 && c.alpha <= 1);
  }

  const r1 = stampedeAt(0.1, [4, 0, 4], true);
  const r2 = stampedeAt(0.5, [4, 0, 4], true);
  assert.equal(r1.length, r2.length);
  assert.ok(r1.every((c) => c.lane !== 0));
  r1.forEach((c, i) => {
    assert.equal(c.along, r2[i].along, "reduced stampede cats must not move");
    assert.ok(c.alpha > r2[i].alpha, "reduced alpha decreases linearly");
  });
});

test("nineLives: revives once with 1 heart and NINE_SAFE s safety", () => {
  assert.equal(NINE_TEXT, "เก้าชีวิต! +1 ♥");
  assert.equal(nineLives({ left: 1, safeUntil: 0 }, 5, false), null);
  assert.equal(nineLives({ left: 0, safeUntil: 0 }, 5, true), null);
  assert.deepEqual(nineLives({ left: 0, safeUntil: 0 }, 5, false), { left: 1, safeUntil: 5 + NINE_SAFE });
});

test("popup lifetime respects custom seconds and defaults to POPUP_SECONDS", () => {
  const w = startWave1(0, { x: 16, y: 18 }, () => 0.5);
  addPopup(w, { text: "SHORT", x: 16, y: 18, born: 0 });
  addPopup(w, { text: NINE_TEXT, x: 16, y: 18, born: 0, seconds: 1.2, gold: true });
  stepWorld(w, { x: 16, y: 18 }, POPUP_SECONDS, 0.01);
  assert.deepEqual(w.popups.map((p) => p.text), [NINE_TEXT]);
  stepWorld(w, { x: 16, y: 18 }, 1.2, 0.01);
  assert.equal(w.popups.length, 0);
});

test("nineLivesRings: adds gold shockwave rings unless reduced motion is on", () => {
  const fx = newFx();
  nineLivesRings(fx, 100, 120, 1.5, NINE_PUSH_RADIUS * 16, false);
  assert.equal(fx.rings.length, 2);
  assert.equal(fx.rings[0].color, "#F2C14E");
  assert.equal(fx.rings[0].r1, NINE_PUSH_RADIUS * 16);
  assert.ok(fx.rings[0].width > 1);
  assert.equal(fx.rings[0].life, 0.5);

  const fxReduced = newFx();
  nineLivesRings(fxReduced, 100, 120, 1.5, NINE_PUSH_RADIUS * 16, true);
  assert.equal(fxReduced.rings.length, 0);
});

test("pushBugs: pushes nearby small bugs outward without hurting hp, leaves boss still", () => {
  const w = startWave1(0, { x: 16, y: 18 }, () => 0.5);
  const b0 = w.bugs[0];
  const b1 = w.bugs[1];
  const b2 = w.bugs[2];
  b0.x = 18; b0.y = 18; b0.hp = 1; b0.path = { heroKey: "16,18", steps: [{ x: 17, y: 18 }], i: 0 };
  b1.x = 16; b1.y = 18; b1.hp = 1;
  b2.x = 25; b2.y = 18; b2.hp = 1; b2.kx = 0; b2.ky = 0;

  pushBugs(w, { x: 16, y: 18 }, NINE_PUSH_RADIUS, NINE_PUSH_TILES);
  assert.equal(b0.hp, 1);
  assert.equal(b0.path, undefined);
  assert.ok(Math.abs(b0.kx - NINE_PUSH_TILES * KNOCK_DECAY) < 1e-6);
  assert.ok(Math.abs(b0.ky) < 1e-6);

  assert.equal(b1.hp, 1);
  assert.ok(Math.abs(b1.kx) < 1e-6);
  assert.ok(Math.abs(b1.ky - -NINE_PUSH_TILES * KNOCK_DECAY) < 1e-6, "bug on hero pushed up");

  assert.equal(b2.kx, 0);
  assert.equal(b2.ky, 0);

  const wb = startBossAgain(0, { x: 16, y: 18 }, () => 0.5, [], 51);
  assert.ok(wb.boss);
  wb.boss.x = 17; wb.boss.y = 18; wb.boss.kx = 0; wb.boss.ky = 0;
  const hpBefore = wb.boss.hp;
  pushBugs(wb, { x: 16, y: 18 }, NINE_PUSH_RADIUS, NINE_PUSH_TILES);
  assert.equal(wb.boss.kx, 0);
  assert.equal(wb.boss.ky, 0);
  assert.equal(wb.boss.hp, hpBefore);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  BOSS_HP_FOR,
  DAMAGE,
  INTRO_AGAIN_SECONDS,
  STUN_DAMAGE_FACTOR,
  damageTiles,
  jaiBossTip,
  phaseForHp,
  phaseLines,
  startBossAgain,
  stepWorld,
} from "../../town/bugHunt/enemies.ts";
import { CLASS_STATS } from "../../town/bugHunt/classKit.ts";
import {
  DEFEAT_TIPS,
  FAST_SECONDS,
  bossLeftPercent,
  hitCause,
  parseRecords,
  starCount,
  starRow,
  starsOf,
  withRun,
} from "../../town/bugHunt/questRun.ts";
import { FIGHT_TEXT } from "../../town/bugHunt/questCopy.ts";

const HERO = { x: 18, y: 16 };
const KNOCK = { x: 0, y: 0 };

test("a retry after the boss was reached starts at its entrance, with no small bugs", () => {
  const w = startBossAgain(0, HERO, () => 0.5, [], BOSS_HP_FOR.mage);
  assert.equal(w.phase, "intro");
  assert.deepEqual(w.bugs, []);
  assert.equal(w.boss?.hp, BOSS_HP_FOR.mage);
  let t = 0;
  const seen: string[] = [];
  while (w.phase === "intro" && t < 5) {
    t += 1 / 60;
    seen.push(...stepWorld(w, HERO, t, 1 / 60));
  }
  assert.ok(Math.abs(t - INTRO_AGAIN_SECONDS) < 0.05);
  assert.deepEqual(seen, ["toWave2"]);
});

test("every hero's boss changes phase at two thirds and one third, and no hit skips a phase", () => {
  for (const hp of Object.values(BOSS_HP_FOR)) {
    const [first, second] = phaseLines(hp);
    assert.ok(Number.isInteger(first) && Number.isInteger(second), `${hp} divides into whole phases`);
    assert.deepEqual([hp, first + 1, first, second + 1, second, 1].map((n) => phaseForHp(n, hp)), [1, 1, 2, 2, 3, 3]);
    const w = startBossAgain(0, HERO, () => 0.5, [], hp);
    const boss = w.boss!;
    boss.mode = "stun";
    damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], 999, 1, { firstOnly: false, knock: KNOCK });
    assert.equal(boss.hp, first);
    assert.equal(boss.phase, 2);
  }
});

test("a charge held for the opening beats tapping through it, for every hero", () => {
  const stun = 1.5;
  for (const { cooldown } of Object.values(CLASS_STATS)) {
    const taps = Math.floor(stun / cooldown) + 1;
    const charge = DAMAGE.charge + (Math.floor((stun - 0.5) / cooldown) + 1) * DAMAGE.normal;
    if (cooldown >= 0.4) assert.ok(charge * STUN_DAMAGE_FACTOR > taps * DAMAGE.normal * STUN_DAMAGE_FACTOR);
    assert.ok(charge >= taps, `cooldown ${cooldown}`);
  }
});

test("Jai names keys only on a keyboard, and each hero's own hold", () => {
  const touch = jaiBossTip(1.2, true);
  assert.ok(!/Shift|\(C\)|\(X\)/.test(touch) && touch.includes("1.2 วิ"));
  const keys = jaiBossTip(2, false);
  for (const key of ["(Shift)", "(C)", "(X)", "2 วิ"]) assert.ok(keys.includes(key), key);
});

test("the defeat tip follows the last hit", () => {
  assert.equal(hitCause("bug", "charge"), "bug");
  assert.equal(hitCause("boss", "charge"), "charge");
  assert.equal(hitCause("boss", "idle"), "touch");
  assert.equal(new Set(Object.values(DEFEAT_TIPS)).size, 3);
  assert.equal(bossLeftPercent(1, 300), 1);
  assert.equal(bossLeftPercent(15, 45), 33);
  assert.ok(FIGHT_TEXT.bossLeft(33).startsWith("เกือบแล้ว"));
  assert.ok(!FIGHT_TEXT.bossLeft(80).startsWith("เกือบแล้ว"));
});

test("stars: one for the win, one for speed, one for no hit", () => {
  const count = (seconds: number, hits: number) => starCount(starsOf({ seconds, hits }));
  assert.equal(count(FAST_SECONDS + 1, 1), 1);
  assert.equal(count(FAST_SECONDS, 1), 2);
  assert.equal(count(FAST_SECONDS + 1, 0), 2);
  assert.equal(count(FAST_SECONDS, 0), 3);
  assert.deepEqual([1, 2, 3].map(starRow), ["★☆☆", "★★☆", "★★★"]);
});

test("records keep each hero's shortest time and most stars, and survive broken storage", () => {
  let r = withRun({}, "mage", { seconds: 50, hits: 0 });
  assert.deepEqual(r, { mage: { seconds: 50, stars: 2 } });
  r = withRun(r, "mage", { seconds: 30, hits: 4 });
  assert.deepEqual(r.mage, { seconds: 30, stars: 2 });
  r = withRun(r, "archer", { seconds: 60, hits: 1 });
  assert.deepEqual(parseRecords(JSON.stringify(r)), r);
  for (const raw of [null, "", "{", "[]", "null", "3", '{"mage":null}', '{"mage":{"seconds":"9","stars":2}}', '{"mage":{"seconds":9,"stars":7}}', '{"dog":{"seconds":9,"stars":1}}']) {
    assert.deepEqual(parseRecords(raw), {}, String(raw));
  }
});

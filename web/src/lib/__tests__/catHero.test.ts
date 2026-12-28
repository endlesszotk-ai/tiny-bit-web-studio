import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BEAT_COOLDOWN, BEAT_DAMAGE, nextBeat, type Beat } from "../../town/bugHunt/catKit.ts";
import { CLASS_STATS } from "../../town/bugHunt/classKit.ts";
import { STAMPEDE_REACH, chargeMove } from "../../town/bugHunt/combat.ts";
import { BOSS_HP_FOR, DAMAGE, damageTiles, startBossAgain, stepWorld } from "../../town/bugHunt/enemies.ts";
import { CLASS_FX } from "../../town/bugHunt/fx.ts";
import { parseRecords, withRun } from "../../town/bugHunt/questRun.ts";
import { ATTACKS, type HeroClass } from "../../town/townAttack.ts";
import {
  CAT_HERO_SPRITE,
  FILE_HEROES,
  HERO_CHOICES,
  PUNY_SHEETS,
  heroOpen,
  stepHero,
} from "../../town/townCast.ts";
import { heroIndexOf, parseTownSave } from "../../town/townSave.ts";
import { ATTACK_SFX, SFX } from "../../town/townSound.ts";

const ALL_CLASSES: readonly HeroClass[] = ["warrior", "mage", "archer", "cat"];
const DT = 1 / 60;
const KNOCK = { x: 0, y: -1 };

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("cat hero: ATTACKS, CLASS_STATS, BOSS_HP_FOR and every Record<HeroClass, ...> include all four classes", () => {
  assert.deepEqual(ATTACKS.cat, { range: 1, col: 4, pose: 0.22, release: 0.07, projectile: null, speed: 0 });
  assert.deepEqual(CLASS_STATS.cat, { damageMul: 1, cooldown: 0.3, chargeSeconds: 1.2, pierce: false });
  assert.equal(BOSS_HP_FOR.cat, 51);
  assert.deepEqual(CLASS_FX.cat, { main: "#e89a9a", hi: "#fbefdc" });
  assert.equal(ATTACK_SFX.cat, "scratch");
  assert.ok(SFX.scratch.length > 0);
  for (const cls of ALL_CLASSES) {
    assert.ok(ATTACKS[cls], `ATTACKS.${cls}`);
    assert.ok(CLASS_STATS[cls], `CLASS_STATS.${cls}`);
    assert.ok(Number.isFinite(BOSS_HP_FOR[cls]), `BOSS_HP_FOR.${cls}`);
    assert.ok(CLASS_FX[cls], `CLASS_FX.${cls}`);
    assert.ok(SFX[ATTACK_SFX[cls]].length > 0, `ATTACK_SFX.${cls}`);
  }
});

test("cat hero: HERO_CHOICES order, FILE_HEROES and PUNY_SHEETS exclude code-drawn Cat-Hero", () => {
  assert.equal(HERO_CHOICES.length, 4);
  assert.equal(HERO_CHOICES[3].id, "cat-hero");
  assert.equal(HERO_CHOICES[3].attack, "cat");
  assert.equal(HERO_CHOICES[3].sprite, CAT_HERO_SPRITE);
  assert.equal(HERO_CHOICES[3].lockedUntilLit, true);
  assert.equal(FILE_HEROES.length, 3);
  assert.ok(!FILE_HEROES.some((h) => h.sprite === CAT_HERO_SPRITE));
  assert.ok(!PUNY_SHEETS.includes("Cat-Hero"));
});

test("cat hero: both hero pickers leave locked heroes out and hint at none", () => {
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.equal(scene.match(/HERO_CHOICES\.map\(\(h, i\) =>\s*heroOpen\(i, lanternQuest\.lit\) \? \(/g)?.length, 2);
  assert.doesNotMatch(scene, /heroLock|hero-lock|hero-menu-lock|CAT_HERO_LOCKED/);
});

test("cat hero: heroOpen and stepHero gate the fourth hero on lit and skip locked entries", () => {
  assert.equal(heroOpen(-1, true), false);
  assert.equal(heroOpen(4, true), false);
  assert.equal(heroOpen(0, false), true);
  assert.equal(heroOpen(1, false), true);
  assert.equal(heroOpen(2, false), true);
  assert.equal(heroOpen(3, false), false);
  assert.equal(heroOpen(3, true), true);

  // Locked: 0 -> 1 -> 2 -> 0, and backwards 0 -> 2.
  assert.equal(stepHero(0, 1, false), 1);
  assert.equal(stepHero(1, 1, false), 2);
  assert.equal(stepHero(2, 1, false), 0);
  assert.equal(stepHero(0, -1, false), 2);

  // Unlocked: cycles through all four.
  assert.equal(stepHero(0, 1, true), 1);
  assert.equal(stepHero(1, 1, true), 2);
  assert.equal(stepHero(2, 1, true), 3);
  assert.equal(stepHero(3, 1, true), 0);
  assert.equal(stepHero(0, -1, true), 3);
});

test("cat hero: chargeMove returns a 3-lane stampede (12 tiles) that stops at walls, keeping original three classes unchanged", () => {
  const open = () => false;
  const catOpen = chargeMove("cat", { x: 10, y: 10 }, "right", open);
  assert.equal(catOpen.kind, "stampede");
  assert.equal(catOpen.tiles.length, STAMPEDE_REACH * 3);
  assert.deepEqual(catOpen.lanes, [
    { offset: -1, reach: STAMPEDE_REACH },
    { offset: 0, reach: STAMPEDE_REACH },
    { offset: 1, reach: STAMPEDE_REACH },
  ]);

  const wallAt13 = (x: number, y: number) => x === 13 && y === 10;
  const catWall = chargeMove("cat", { x: 10, y: 10 }, "right", wallAt13);
  assert.equal(catWall.kind, "stampede");
  assert.deepEqual(catWall.lanes, [
    { offset: -1, reach: STAMPEDE_REACH },
    { offset: 0, reach: 2 },
    { offset: 1, reach: STAMPEDE_REACH },
  ]);
  assert.equal(catWall.tiles.length, STAMPEDE_REACH * 2 + 2);

  assert.equal(chargeMove("warrior", { x: 10, y: 10 }, "right", open).kind, "wave");
  assert.equal(chargeMove("archer", { x: 10, y: 10 }, "right", open).kind, "volley");
  assert.equal(chargeMove("mage", { x: 10, y: 10 }, "right", open).kind, "blast");
});

test("cat hero: parseRecords reads legacy three-class records and persists cat via withRun", () => {
  const legacy = JSON.stringify({
    warrior: { seconds: 25, stars: 3 },
    mage: { seconds: 30, stars: 2 },
    archer: { seconds: 22, stars: 3 },
  });
  const parsed = parseRecords(legacy);
  assert.deepEqual(parsed, {
    warrior: { seconds: 25, stars: 3 },
    mage: { seconds: 30, stars: 2 },
    archer: { seconds: 22, stars: 3 },
  });

  const next = withRun(parsed, "cat", { seconds: 20, hits: 0 });
  const roundTrip = parseRecords(JSON.stringify(next));
  assert.deepEqual(roundTrip.cat, { seconds: 20, stars: 3 });
  assert.deepEqual(roundTrip.warrior, parsed.warrior);
  assert.deepEqual(roundTrip.mage, parsed.mage);
  assert.deepEqual(roundTrip.archer, parsed.archer);
});

test("cat hero: parseTownSave accepts hero 'cat-hero' and heroIndexOf returns 3", () => {
  const save = parseTownSave(
    JSON.stringify({ v: 1, hero: "cat-hero", tile: { x: 16, y: 18 }, facing: "down", greeted: true }),
  );
  assert.ok(save);
  assert.equal(save.hero, "cat-hero");
  assert.equal(heroIndexOf("cat-hero"), 3);
});

test("cat hero: an ideal fighter beats the 3-phase boss in 15-35 s on seeds 1, 2 and 3", () => {
  for (const seed of [1, 2, 3]) {
    const w = startBossAgain(0, { x: 16, y: 18 }, seeded(seed), [], BOSS_HP_FOR.cat);
    let t = 0;
    while (w.phase !== "wave2" && t < 10) {
      t += DT;
      stepWorld(w, { x: 16, y: 18 }, t, DT);
    }
    assert.equal(w.phase, "wave2", `seed ${seed} reached wave2`);
    const start = t;
    let lastHit = -1;
    let beat: Beat | null = null;
    while (w.phase === "wave2" && t < start + 120) {
      t += DT;
      const b = w.boss;
      if (!b) break;
      const hero = b.mode === "charge" || b.mode === "telegraph" || b.mode === "reaim" ? { x: 11, y: 19 } : { x: b.x + 1, y: b.y };
      stepWorld(w, hero, t, DT);
      const wait = beat === null ? CLASS_STATS.cat.cooldown : BEAT_COOLDOWN[beat];
      if ((b.mode === "idle" || b.mode === "stun" || b.mode === "shift") && t - lastHit >= wait) {
        beat = nextBeat(beat, lastHit < 0 ? Infinity : t - lastHit);
        lastHit = t;
        damageTiles(w, [{ x: Math.round(b.x), y: Math.round(b.y) }], DAMAGE.normal * BEAT_DAMAGE[beat], t, { firstOnly: true, knock: KNOCK });
      }
    }
    assert.equal(w.phase, "won", `seed ${seed} won`);
    const seconds = t - start;
    assert.ok(seconds >= 15 && seconds <= 35, `seed ${seed} boss fight took ${seconds.toFixed(1)} s`);
  }
});

test("cat hero: TownScene uses ATTACK_SFX, stampedeAt, nineLives, catPoseCol, stepHero and heroOpen", () => {
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  for (const name of ["ATTACK_SFX", "stampedeAt", "nineLives", "catPoseCol", "stepHero", "heroOpen"]) {
    assert.ok(scene.includes(name), `TownScene.tsx should use ${name}`);
  }
});

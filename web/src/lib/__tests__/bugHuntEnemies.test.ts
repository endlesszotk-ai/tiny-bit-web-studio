import assert from "node:assert/strict";
import test from "node:test";
import { TOWN_SPAWN, isTownTileSolid } from "../../town/townMap.ts";
import { spawnAround, stepsFrom } from "../../town/bugHunt/arena.ts";
import { ATTACK_COOLDOWN } from "../../town/townAttack.ts";
import {
  BOSS_CHARGE_SPEED,
  BOSS_HP,
  BOSS_PHASES, BOSS_REAIM_SECONDS, BOSS_SHIFT_SECONDS, BUG_HP, LEAK_HP,
  MAX_SMALL_ALIVE, STOMP_MIN_GAP, phaseForHp,
  BOSS_IDLE_SECONDS,
  BOSS_RULES,
  BOSS_STUN_SECONDS,
  BOSS_TELEGRAPH_SECONDS,
  BUG_SPEED,
  DAMAGE,
  HITSTOP_SECONDS,
  INTRO_SECONDS,
  LEAK_RULES,
  MAX_POPUPS,
  PATH_CALLS_PER_FRAME,
  POPUP_SECONDS,
  POPUP_TEXT,
  STUN_DAMAGE_FACTOR,
  SPAWN_IN_SECONDS,
  WAVE1_RULES,
  bossHarmful,
  chargeLane,
  damageTiles,
  enemiesLeft,
  enemyBlocked,
  pathStats,
  resetPathStats,
  startWave1,
  stepWorld,
  touches,
  type Boss,
  type QuestWorld,
  type QuestWorldEvent,
} from "../../town/bugHunt/enemies.ts";

const FAR = { x: 19, y: 19 };
const HERO_START = TOWN_SPAWN;

/** Deterministic random numbers (mulberry32), so spawn spots repeat in tests. */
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

/** A wave 1 around the town's spawn, with its bugs already risen out of the ground. */
function wave1(seed = 1, now = 0): QuestWorld {
  const w = startWave1(now, HERO_START, seeded(seed));
  for (const b of w.bugs) b.bornAt = now - SPAWN_IN_SECONDS;
  return w;
}
const DT = 1 / 60;
const KNOCK = { x: 0, y: -1 };

/** Runs the world for `seconds` with a hero standing at `hero()`; returns the clock and all events. */
function run(w: QuestWorld, now: number, seconds: number, hero: () => { x: number; y: number }, until?: (e: QuestWorldEvent[]) => boolean) {
  const all: QuestWorldEvent[] = [];
  const end = now + seconds;
  while (now < end) {
    now += DT;
    const ev = stepWorld(w, hero(), now, DT);
    all.push(...ev);
    if (until?.(ev)) break;
  }
  return { now, events: all };
}

/** A world already in wave 2, the boss in the plaza. */
function wave2(): { w: QuestWorld; now: number } {
  const w = wave1();
  w.bugs = [];
  let now = 0;
  now = run(w, now, 0.1, () => FAR).now; // wave clear -> intro
  now = run(w, now, 3, () => FAR).now; // intro -> wave 2
  assert.equal(w.phase, "wave2");
  return { w, now };
}

test("bug hunt overhaul: enemies appear around the hero on free, reachable town tiles, never on the hero", () => {
  for (const hero of [HERO_START, { x: 4, y: 10 }, { x: 28, y: 20 }, { x: 10, y: 2 }]) {
    assert.ok(!isTownTileSolid(hero.x, hero.y), `${hero.x},${hero.y} is a street`);
    const reach = stepsFrom(hero, isTownTileSolid);
    for (let seed = 1; seed <= 25; seed += 1) {
      const w = startWave1(0, hero, seeded(seed));
      assert.equal(w.bugs.length, 4);
      const keys = new Set<string>();
      for (const b of w.bugs) {
        const k = `${b.x},${b.y}`;
        assert.ok(!isTownTileSolid(b.x, b.y), `${k} not inside a building or on water`);
        assert.ok(!enemyBlocked(b.x, b.y));
        assert.ok(reach.has(k), `${k} can walk to the hero`);
        assert.notEqual(k, `${hero.x},${hero.y}`, "not on the hero");
        assert.ok((reach.get(k) ?? 0) >= 1);
        keys.add(k);
      }
      assert.equal(keys.size, 4, "four different tiles");
    }
  }
  // Around the spawn there is room for the full rules: 5-10 steps away, 3 tiles apart.
  const reach = stepsFrom(HERO_START, isTownTileSolid);
  for (let seed = 1; seed <= 25; seed += 1) {
    const w = startWave1(0, HERO_START, seeded(seed));
    for (const b of w.bugs) {
      const d = reach.get(`${b.x},${b.y}`) ?? -1;
      assert.ok(d >= WAVE1_RULES.min && d <= WAVE1_RULES.max, `steps ${d}`);
    }
    for (let i = 0; i < w.bugs.length; i += 1) {
      for (let j = i + 1; j < w.bugs.length; j += 1) {
        assert.ok(Math.hypot(w.bugs[i].x - w.bugs[j].x, w.bugs[i].y - w.bugs[j].y) >= WAVE1_RULES.spacing);
      }
    }
  }
});

test("bug hunt overhaul: spawnAround never picks an avoided tile and relaxes its rules instead of spawning nothing", () => {
  const avoid = [{ x: 17, y: 17 }, { x: 15, y: 17 }];
  const got = spawnAround(HERO_START, 6, seeded(3), isTownTileSolid, { min: 1, max: 2, spacing: 5 }, avoid);
  assert.equal(got.length, 6, "too strict at first, still six");
  for (const t of got) {
    assert.ok(!avoid.some((a) => a.x === t.x && a.y === t.y));
    assert.ok(!isTownTileSolid(t.x, t.y));
    assert.ok(!(t.x === HERO_START.x && t.y === HERO_START.y));
  }
  // A walled-in start has nowhere to go.
  assert.deepEqual(spawnAround({ x: 0, y: 0 }, 3, seeded(1), isTownTileSolid, WAVE1_RULES), []);
  // Boss and leak rules are sane.
  assert.ok(BOSS_RULES.min >= 3 && LEAK_RULES.min >= 1);
});

test("bug hunt overhaul: a new enemy rises for SPAWN_IN_SECONDS, harmless and still", () => {
  const w = startWave1(0, HERO_START, seeded(2));
  const b = w.bugs[0];
  const x0 = b.x;
  const y0 = b.y;
  assert.deepEqual(stepWorld(w, { x: b.x, y: b.y }, SPAWN_IN_SECONDS / 2, DT), [], "no hurt while rising");
  assert.deepEqual([b.x, b.y], [x0, y0]);
  assert.ok(stepWorld(w, { x: b.x, y: b.y }, SPAWN_IN_SECONDS + DT, DT).includes("hurt"));
});

test("bug hunt BH-3: wave 1 has 4 bugs, slow, that walk toward the hero on free ground", () => {
  const w = wave1();
  assert.equal(w.bugs.length, 4);
  assert.deepEqual(new Set(w.bugs.map((b) => b.kind)), new Set(["404", "undefined"]));
  const d0 = Math.hypot(w.bugs[0].x - FAR.x, w.bugs[0].y - FAR.y);
  const { now } = run(w, 0, 2, () => FAR);
  const d1 = Math.hypot(w.bugs[0].x - FAR.x, w.bugs[0].y - FAR.y);
  assert.ok(d1 < d0, "closer");
  assert.ok(d0 - d1 <= BUG_SPEED * now + 0.01, "no faster than BUG_SPEED");
  for (const b of w.bugs) assert.ok(!isTownTileSolid(Math.round(b.x), Math.round(b.y)));
});

test("bug hunt BH-3: a bug touching the hero hurts; a far bug does not", () => {
  const w = wave1();
  const b = w.bugs[0];
  assert.ok(!touches(b, FAR));
  assert.ok(touches(b, { x: b.x + 0.2, y: b.y }));
  const ev = stepWorld(w, { x: b.x, y: b.y }, DT, DT);
  assert.ok(ev.includes("hurt"));
});

test("bug hunt BH-3: killing every wave 1 bug starts the boss intro, then wave 2 after INTRO_SECONDS", () => {
  const w = wave1();
  const ev = damageTiles(w, w.bugs.map((b) => ({ x: b.x, y: b.y })), DAMAGE.charge, 1, { firstOnly: false, knock: KNOCK });
  assert.equal(ev.kills, 4);
  assert.equal(w.bugs.length, 0);
  const r = run(w, 1, 0.1, () => FAR);
  assert.deepEqual(r.events.filter((e) => e === "toIntro"), ["toIntro"]);
  assert.equal(w.phase, "intro");
  assert.ok(w.boss);
  assert.ok(!isTownTileSolid(Math.round(w.boss.x), Math.round(w.boss.y)), "the boss lands on a street");
  // The boss does nothing harmful during the intro.
  assert.equal(r.events.includes("hurt"), false);
  const r2 = run(w, r.now, INTRO_SECONDS + 0.2, () => FAR);
  assert.equal(r2.events.filter((e) => e === "toWave2").length, 1);
  assert.equal(w.phase, "wave2");
});

test("bug hunt (repair): new enemies never appear on Jai's tile, in wave 1 or mid-fight", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rand = seeded(seed);
    const hero = HERO_START;
    // Pick Jai's tile as the first tile wave 1 would otherwise use, so avoiding it matters.
    const free = startWave1(0, hero, seeded(seed));
    const jai = { x: Math.round(free.bugs[0].x), y: Math.round(free.bugs[0].y) };
    const w = startWave1(0, hero, rand, [jai]);
    for (const b of w.bugs) assert.ok(!(Math.round(b.x) === jai.x && Math.round(b.y) === jai.y), `wave 1 seed ${seed}`);
    // The boss: Jai stands where it would land.
    const w2 = startWave1(0, hero, seeded(seed));
    w2.bugs = [];
    stepWorld(w2, hero, 1, DT);
    const bossAt = { x: Math.round(w2.boss!.x), y: Math.round(w2.boss!.y) };
    const w3 = startWave1(0, hero, seeded(seed));
    w3.bugs = [];
    w3.keepClear = [bossAt];
    stepWorld(w3, hero, 1, DT);
    assert.ok(!(Math.round(w3.boss!.x) === bossAt.x && Math.round(w3.boss!.y) === bossAt.y), `boss seed ${seed}`);
  }
});

test("bug hunt BH-3: the boss runs IDLE -> TELEGRAPH -> CHARGE -> STUN -> IDLE with the spec timings", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  assert.equal(boss.mode, "idle");
  const began = boss.since;
  const modes: string[] = [boss.mode];
  const since: number[] = [];
  let t = now;
  // A hero far to the left side of the boss, out of reach of contact.
  const hero = { x: 12, y: 18 };
  for (let i = 0; i < 60 * 14 && modes.length < 6; i += 1) {
    t += DT;
    stepWorld(w, hero, t, DT);
    if (boss.mode !== modes[modes.length - 1]) {
      modes.push(boss.mode);
      since.push(t);
    }
  }
  assert.deepEqual(modes.slice(0, 5), ["idle", "telegraph", "charge", "stun", "idle"]);
  // idle -> telegraph at BOSS_IDLE_SECONDS, telegraph lasts 1 s, stun lasts 1.5 s.
  assert.ok(Math.abs(since[0] - began - BOSS_IDLE_SECONDS) < 0.05);
  assert.ok(Math.abs(since[1] - since[0] - BOSS_TELEGRAPH_SECONDS) < 0.05);
  assert.ok(Math.abs(since[3] - since[2] - BOSS_STUN_SECONDS) < 0.05);
});

test("bug hunt overhaul: a charge locks the direction, hits a hero in the line, and crashes into the next wall (stun + crash)", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  boss.x = 15;
  boss.y = 16;
  Object.assign(boss, { mode: "telegraph", since: now });
  const hero = { x: 23, y: 16 };
  let t = now;
  let hurt = false;
  let crashed = 0;
  while (t < now + 3 && boss.mode !== "stun") {
    t += DT;
    const ev = stepWorld(w, hero, t, DT);
    if (ev.includes("hurt")) hurt = true;
    crashed += ev.filter((e) => e === "crash").length;
  }
  assert.ok(hurt, "the hero in the line is hit");
  assert.equal(boss.mode, "stun");
  assert.equal(crashed, 1, "one crash event for the shake");
  assert.ok(Number.isFinite(boss.crashAt));
  // Row 16 is open east to x 27; x 28 is the coffee shop.
  assert.ok(boss.x > 23 && boss.x <= 27.5, "stopped against the building, past the hero");
  assert.ok(!isTownTileSolid(Math.round(boss.x), Math.round(boss.y)), "never inside the wall");
  assert.ok(Math.abs(boss.y - 16) < 0.01);
});

test("bug hunt BH-3: a hero who dashes out of the line is not hit, the boss still stuns", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  boss.x = 15;
  boss.y = 16;
  Object.assign(boss, { mode: "telegraph", since: now });
  let t = now;
  let dodged = false;
  let hurt = false;
  while (t < now + 3 && boss.mode !== "stun") {
    t += DT;
    // Locked target is (23,16); the hero steps away to y 18 the moment the charge starts.
    const hero = boss.mode === "charge" ? { x: 23, y: 18 } : { x: 23, y: 16 };
    if (boss.mode === "charge") dodged = true;
    if (stepWorld(w, hero, t, DT).includes("hurt")) hurt = true;
  }
  assert.ok(dodged);
  assert.equal(hurt, false);
  assert.equal(boss.mode, "stun");
});

test("bug hunt BH-3: a stunned or telegraphing boss does not hurt; idle and charging do", () => {
  assert.equal(bossHarmful("stun"), false);
  assert.equal(bossHarmful("telegraph"), false);
  assert.equal(bossHarmful("idle"), true);
  assert.equal(bossHarmful("charge"), true);
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  Object.assign(boss, { mode: "stun", since: now });
  assert.equal(stepWorld(w, { x: boss.x, y: boss.y }, now + DT, DT).includes("hurt"), false);
});

test("bug hunt BH-3: the charge speed crosses the plaza fast but under the max run", () => {
  assert.ok(BOSS_CHARGE_SPEED > 8);
});

test("bug hunt BH-3: a stunned boss takes double damage; popups say PATCHED!", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  const tile = { x: Math.round(boss.x), y: Math.round(boss.y) };
  damageTiles(w, [tile], DAMAGE.normal, now, { firstOnly: true, knock: KNOCK });
  assert.equal(boss.hp, BOSS_HP - DAMAGE.normal);
  assert.equal(w.popups.at(-1)?.text, POPUP_TEXT.boss);
  Object.assign(boss, { mode: "stun" });
  damageTiles(w, [tile], DAMAGE.normal, now + 1, { firstOnly: true, knock: KNOCK });
  assert.equal(boss.hp, BOSS_HP - DAMAGE.normal - DAMAGE.normal * STUN_DAMAGE_FACTOR);
});

/** A phase `phase - 1` boss hit down to the line of `phase` (hp 20 or 10): it begins its shift at `now`. */
function shiftBoss(w: QuestWorld, now: number, phase: 2 | 3) {
  const boss = w.boss as Boss;
  boss.phase = phase === 2 ? 1 : 2;
  boss.hp = phase === 2 ? 22 : 12;
  const res = damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], 6, now, { firstOnly: true, knock: KNOCK });
  return { boss, res };
}

test("bug hunt BH-R2-5: phaseForHp splits the boss's HP into three phases", () => {
  for (const hp of [30, 21]) assert.equal(phaseForHp(hp), 1, `hp ${hp}`);
  for (const hp of [20, 11]) assert.equal(phaseForHp(hp), 2, `hp ${hp}`);
  for (const hp of [10, 1]) assert.equal(phaseForHp(hp), 3, `hp ${hp}`);
  assert.equal(BOSS_PHASES[0].chargeSpeed, BOSS_CHARGE_SPEED, "the old constants are phase 1");
});

test("bug hunt BH-R2-5: a hit stops on the phase line and starts the shift", () => {
  const a = wave2();
  const first = shiftBoss(a.w, a.now, 2);
  assert.equal(first.boss.hp, 20, "22 - 6 stops at 20");
  assert.equal(first.boss.mode, "shift");
  assert.equal(first.boss.phase, 2);
  assert.equal(first.res.shiftedTo, 2);
  const b = wave2();
  const second = shiftBoss(b.w, b.now, 3);
  assert.equal(second.boss.hp, 10, "12 - 6 stops at 10");
  assert.equal(second.boss.mode, "shift");
  assert.equal(second.res.shiftedTo, 3);
  const c = wave2();
  const plain = damageTiles(c.w, [{ x: Math.round(c.w.boss!.x), y: Math.round(c.w.boss!.y) }], DAMAGE.normal, c.now, { firstOnly: true, knock: KNOCK });
  assert.equal(plain.shiftedTo, null);
  assert.deepEqual(plain.blocked, []);
});

test("bug hunt BH-R2-5: a shifting boss ignores hits (blocked), is harmless, and is idle after BOSS_SHIFT_SECONDS", () => {
  const { w, now } = wave2();
  const { boss } = shiftBoss(w, now, 2);
  const { hp, flashUntil, hurtAt } = boss;
  const popups = w.popups.length;
  const stopUntil = w.stopUntil;
  const res = damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], DAMAGE.charge, now + 0.1, { firstOnly: true, knock: KNOCK });
  assert.equal(res.hits, 0);
  assert.equal(res.kills, 0);
  assert.equal(res.blocked.length, 1);
  assert.equal(boss.hp, hp);
  assert.equal(boss.flashUntil, flashUntil);
  assert.equal(boss.hurtAt, hurtAt);
  assert.equal(w.popups.length, popups);
  assert.equal(w.stopUntil, stopUntil, "no hit stop for a blocked swing");
  const r = run(w, now, BOSS_SHIFT_SECONDS - 0.05, () => ({ x: boss.x, y: boss.y }));
  assert.equal(r.events.includes("hurt"), false, "harmless while shifting");
  assert.equal(boss.mode, "shift");
  run(w, r.now, 0.1, () => FAR);
  assert.equal(boss.mode, "idle");
});

test("bug hunt BH-R2-5: phase 2 uses the phase 2 timings and charge speed", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  boss.phase = 2;
  Object.assign(boss, { x: 12, y: 16, mode: "idle", since: now });
  const hero = { x: 20, y: 16 };
  const changes: { mode: string; t: number }[] = [];
  let t = now;
  let last: string = boss.mode;
  for (let i = 0; i < 60 * 5 && changes.length < 2; i += 1) {
    t += DT;
    stepWorld(w, hero, t, DT);
    if (boss.mode !== last) {
      last = boss.mode;
      changes.push({ mode: boss.mode, t });
    }
  }
  assert.deepEqual(changes.map((c) => c.mode), ["telegraph", "charge"]);
  assert.ok(Math.abs(changes[0].t - now - BOSS_PHASES[1].idleSeconds) < 2 * DT);
  assert.ok(Math.abs(changes[1].t - changes[0].t - BOSS_PHASES[1].telegraphSeconds) < 2 * DT);
  const x0 = boss.x;
  const frames = 20;
  for (let i = 0; i < frames; i += 1) {
    t += DT;
    stepWorld(w, hero, t, DT);
  }
  assert.equal(boss.mode, "charge");
  assert.ok(Math.abs((boss.x - x0) / (frames * DT) - BOSS_PHASES[1].chargeSpeed) < 0.01);
});

test("bug hunt BH-R2-5: phase 3 charges twice with a harmless reaim between, then stuns for 1.8 s", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  boss.phase = 3;
  Object.assign(boss, { x: 8, y: 16, mode: "idle", since: now });
  const changes: { mode: string; t: number }[] = [];
  let t = now;
  let last: string = boss.mode;
  let hurtInReaim = false;
  for (let i = 0; i < 60 * 12 && !(changes.length && changes[changes.length - 1].mode === "idle"); i += 1) {
    const before = boss.mode;
    // While it stands re-aiming the hero is right next to it.
    const hero = before === "reaim" ? { x: boss.x - 0.5, y: boss.y } : { x: 20, y: 16 };
    t += DT;
    const ev = stepWorld(w, hero, t, DT);
    if (before === "reaim" && boss.mode === "reaim" && ev.includes("hurt")) hurtInReaim = true;
    if (boss.mode !== last) {
      last = boss.mode;
      changes.push({ mode: boss.mode, t });
    }
  }
  assert.deepEqual(changes.map((c) => c.mode), ["telegraph", "charge", "reaim", "charge", "stun", "idle"]);
  assert.equal(hurtInReaim, false);
  assert.ok(Math.abs(changes[3].t - changes[2].t - BOSS_REAIM_SECONDS) < 2 * DT);
  assert.ok(Math.abs(changes[5].t - changes[4].t - BOSS_PHASES[2].stunSeconds) < 2 * DT);
  assert.equal(boss.charges, 0, "a new round starts clean");
});

test("bug hunt BH-R2-5: entering phase 2 brings 2 leaks once, free tiles near the boss, not on the hero", () => {
  const { w, now } = wave2();
  const { boss } = shiftBoss(w, now, 2);
  const early = run(w, now, 0.55, () => FAR);
  assert.equal(w.bugs.length, 0, "not before the boss points");
  const later = run(w, early.now, 0.1, () => FAR);
  assert.equal(w.bugs.length, 2);
  for (const l of w.bugs) {
    assert.equal(l.kind, "leak");
    assert.equal(l.hp, LEAK_HP);
    assert.ok(!isTownTileSolid(Math.round(l.x), Math.round(l.y)));
    assert.ok(Math.hypot(l.x - boss.x, l.y - boss.y) <= LEAK_RULES.max + 0.5);
    assert.ok(!(Math.round(l.x) === FAR.x && Math.round(l.y) === FAR.y), "not on the hero");
  }
  const rest = run(w, later.now, 3, () => FAR);
  assert.equal(w.bugs.filter((b) => b.kind === "leak").length, 2, "once only");
  assert.equal([...early.events, ...later.events, ...rest.events].filter((e) => e === "shiftPoint").length, 1);
});

test("bug hunt BH-R2-5: entering phase 3 brings 2 '404' once; the cap keeps at most MAX_SMALL_ALIVE small enemies", () => {
  const a = wave2();
  shiftBoss(a.w, a.now, 3);
  const r = run(a.w, a.now, 0.65, () => FAR);
  assert.equal(a.w.bugs.length, 2);
  for (const b of a.w.bugs) {
    assert.equal(b.kind, "404");
    assert.equal(b.hp, BUG_HP);
  }
  run(a.w, r.now, 3, () => FAR);
  assert.equal(a.w.bugs.length, 2, "once only");

  const c = wave2();
  const boss = c.w.boss as Boss;
  c.w.bugs = [0, 1, 2].map((i) => ({ ...boss, kind: "404" as const, id: 100 + i, hp: BUG_HP, maxHp: BUG_HP, x: 3, y: 10 + i }));
  shiftBoss(c.w, c.now, 2);
  run(c.w, c.now, 0.65, () => FAR);
  assert.equal(c.w.bugs.length, MAX_SMALL_ALIVE, "3 alive, only 1 added");
});

test("bug hunt BH-R2-5: defeating the boss pops the remaining small bugs from their spots", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  w.bugs = [
    { ...boss, kind: "leak", id: 98, hp: 2, maxHp: 2, x: 2, y: 2 },
    { ...boss, kind: "404", id: 99, hp: 1, maxHp: 1, x: 3, y: 2 },
  ];
  boss.hp = 1;
  const res = damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], DAMAGE.normal, now, { firstOnly: true, knock: KNOCK });
  assert.equal(res.won, true);
  assert.equal(w.phase, "won");
  assert.equal(w.bugs.length, 0);
  assert.equal(res.hits, 1);
  assert.equal(res.kills, 1);
  const popped = res.points.filter((p) => p.kind !== "boss");
  assert.deepEqual(popped, [
    { kind: "leak", x: 2, y: 2, killed: true },
    { kind: "404", x: 3, y: 2, killed: true },
  ]);
});

test("bug hunt BH-R2-5: a full charge stomps 4 times, never closer than STOMP_MIN_GAP", () => {
  for (const phase of [1, 3] as const) {
    const { w, now } = wave2();
    const boss = w.boss as Boss;
    boss.phase = phase;
    Object.assign(boss, { x: 8, y: 16, mode: "charge", since: now, dx: 1, dy: 0, run: 0 });
    const stomps: number[] = [];
    let t = now;
    for (let i = 0; i < 60 * 3 && boss.mode === "charge"; i += 1) {
      t += DT;
      for (const e of stepWorld(w, FAR, t, DT)) if (e === "stomp") stomps.push(t);
    }
    assert.equal(stomps.length, 4, `phase ${phase}`);
    for (let i = 1; i < stomps.length; i += 1) assert.ok(stomps[i] - stomps[i - 1] >= STOMP_MIN_GAP, `gap ${i}`);
    for (const s of stomps) assert.ok(stomps.filter((o) => o >= s && o < s + 1).length <= 5);
  }
});

test("bug hunt BH-3: a normal attack hits only the first tile with an enemy; a charge hits all", () => {
  const w = wave1();
  w.bugs.forEach((b, i) => Object.assign(b, { x: 19, y: 16 + i * 2 }));
  // Four bugs in a column at y 16, 18, 20, 22 (x 19); tiles run downward from y 15.
  const line = [16, 17, 18, 19, 20, 21, 22].map((y) => ({ x: 19, y }));
  const one = damageTiles(w, line, DAMAGE.normal, 1, { firstOnly: true, knock: KNOCK });
  assert.equal(one.hits, 1);
  assert.equal(w.bugs.length, 3);
  const all = damageTiles(w, line, DAMAGE.charge, 2, { firstOnly: false, knock: KNOCK });
  assert.equal(all.hits, 3);
  assert.equal(w.bugs.length, 0);
});

test("bug hunt overhaul: killing a bug says FIXED!; a leak that survives slides back about a tile, easing out (no teleport)", () => {
  const w = wave1();
  const bug = w.bugs[0];
  Object.assign(bug, { x: 16, y: 18 });
  damageTiles(w, [{ x: 16, y: 18 }], DAMAGE.normal, 1, { firstOnly: true, knock: KNOCK });
  assert.equal(w.popups.at(-1)?.text, POPUP_TEXT.bug);
  assert.ok(!w.bugs.includes(bug));
  const leak = { ...w.bugs[0], kind: "leak" as const, hp: 2, maxHp: 2, x: 16, y: 18 };
  w.bugs = [leak];
  damageTiles(w, [{ x: 16, y: 18 }], DAMAGE.normal, 2, { firstOnly: true, knock: KNOCK });
  assert.equal(leak.hp, 1);
  assert.deepEqual([leak.x, leak.y], [16, 18], "not moved at once");
  assert.ok(leak.ky < 0, "sliding up");
  let t = 2;
  let lastY = leak.y;
  let slid = 0;
  while (Math.hypot(leak.kx, leak.ky) > 1 && t < 3) {
    t += DT;
    w.stopUntil = 0;
    stepWorld(w, { x: 16, y: 23 }, t, DT);
    assert.ok(lastY - leak.y < 0.25, "small steps, no jump");
    assert.ok(!isTownTileSolid(Math.round(leak.x), Math.round(leak.y)));
    slid += lastY - leak.y;
    lastY = leak.y;
  }
  assert.ok(slid > 0.75 && slid <= 1.0, `slid ${slid.toFixed(2)} tiles`);
});

test("bug hunt overhaul: knockback never pushes a bug into a wall or the fountain", () => {
  const w = wave1();
  const leak = { ...w.bugs[0], kind: "leak" as const, hp: 2, maxHp: 2, x: 18, y: 16 };
  w.bugs = [leak];
  // Tile (18,15) is the fountain.
  damageTiles(w, [{ x: 18, y: 16 }], DAMAGE.normal, 1, { firstOnly: true, knock: KNOCK });
  let t = 1;
  for (let i = 0; i < 30; i += 1) {
    t += DT;
    w.stopUntil = 0;
    stepWorld(w, { x: 18, y: 23 }, t, DT);
    assert.ok(!isTownTileSolid(Math.round(leak.x), Math.round(leak.y)), `at ${leak.x.toFixed(2)},${leak.y.toFixed(2)}`);
  }
  assert.equal(leak.ky <= 0.05 && leak.ky >= -0.05, true, "the push stopped at the wall");
});

test("bug hunt overhaul: bugs on the same spot step apart", () => {
  const w = wave1();
  w.bugs = w.bugs.slice(0, 2);
  for (const b of w.bugs) Object.assign(b, { x: 12, y: 18 });
  stepWorld(w, { x: 12, y: 23 }, 1, DT);
  const [a, b] = w.bugs;
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.3, "no longer stacked");
});

test("bug hunt overhaul: the danger lane points at the hero and stops before a wall", () => {
  const lane = chargeLane({ x: 15, y: 16 }, { x: 23, y: 16 });
  assert.ok(Math.abs(lane.dx - 1) < 1e-9 && Math.abs(lane.dy) < 1e-9);
  // From x 15 the lane reaches x 27.x (x 28 is the coffee shop).
  assert.ok(lane.len >= 12 && lane.len < 13, `len ${lane.len}`);
  const open = chargeLane({ x: 5, y: 18 }, { x: 25, y: 18 });
  assert.ok(open.len <= 14, "never longer than the max run");
});

test("bug hunt BH-3: a hit freezes the enemies for the hit stop, unless reduced motion", () => {
  const w = wave1();
  const b = w.bugs[0];
  const target = { x: Math.round(b.x), y: Math.round(b.y) };
  damageTiles(w, [target], DAMAGE.normal, 1, { firstOnly: true, knock: KNOCK });
  assert.ok(Math.abs(w.stopUntil - (1 + HITSTOP_SECONDS)) < 1e-9);
  const other = w.bugs[0];
  const x0 = other.x;
  stepWorld(w, FAR, 1 + HITSTOP_SECONDS / 2, DT);
  assert.equal(other.x, x0, "frozen");
  const w2 = wave1(2);
  const t2 = { x: Math.round(w2.bugs[0].x), y: Math.round(w2.bugs[0].y) };
  damageTiles(w2, [t2], DAMAGE.normal, 1, { firstOnly: true, knock: KNOCK, reduced: true });
  assert.equal(w2.stopUntil, 0);
});

test("bug hunt BH-3: defeating the boss wins, says DEPLOYED!, and clears the sub-bugs", () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  w.bugs = [{ ...boss, kind: "leak", id: 99, hp: 2, maxHp: 2 }];
  boss.hp = 1;
  const res = damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], DAMAGE.normal, now, { firstOnly: false, knock: KNOCK });
  assert.equal(res.won, true);
  assert.equal(w.phase, "won");
  assert.equal(enemiesLeft(w), 0);
  assert.equal(w.popups.at(-1)?.text, POPUP_TEXT.bossDown);
  assert.deepEqual(stepWorld(w, FAR, now + 1, DT), []);
});

test("bug hunt BH-3: popups expire", () => {
  const w = wave1();
  w.popups.push({ text: "FIXED!", x: 1, y: 1, born: 0 });
  stepWorld(w, FAR, 5, DT);
  assert.equal(w.popups.length, 0);
});

test("bug hunt BH-R2-5: balance, an ideal fighter finishes the 3-phase boss in 15-35 s", () => {
  // Model of a very good player: stays out of reach, steps in during idle,
  // stun and shift (a shift swing is only blocked) to swing every
  // ATTACK_COOLDOWN; dodges every charge and re-aim.
  const { w, now: start } = wave2();
  const boss = w.boss as Boss;
  let t = start;
  let lastHit = -1;
  while (w.phase === "wave2" && t < start + 120) {
    t += DT;
    const b = w.boss;
    if (!b) break;
    const hero = b.mode === "charge" || b.mode === "telegraph" || b.mode === "reaim" ? { x: 11, y: 19 } : { x: b.x + 1, y: b.y };
    stepWorld(w, hero, t, DT);
    if ((b.mode === "idle" || b.mode === "stun" || b.mode === "shift") && t - lastHit >= ATTACK_COOLDOWN) {
      lastHit = t;
      damageTiles(w, [{ x: Math.round(b.x), y: Math.round(b.y) }], DAMAGE.normal, t, { firstOnly: true, knock: KNOCK });
    }
  }
  assert.equal(w.phase, "won");
  const seconds = t - start;
  assert.ok(seconds >= 15 && seconds <= 35, `boss fight took ${seconds.toFixed(1)} s`);
  assert.ok(boss.hp <= 0);
});

test("bug hunt BH-4: the win leaves a burst where the boss fell, and the new sounds exist, short and quiet", async () => {
  const { w, now } = wave2();
  const boss = w.boss as Boss;
  boss.hp = 1;
  const at = { x: boss.x, y: boss.y };
  damageTiles(w, [{ x: Math.round(boss.x), y: Math.round(boss.y) }], DAMAGE.normal, now, { firstOnly: true, knock: KNOCK });
  assert.deepEqual(w.burst && { x: w.burst.x, y: w.burst.y, born: w.burst.born }, { ...at, born: now });
  const { BURST_PIXELS } = await import("../../town/bugHunt/enemies.ts");
  assert.ok(BURST_PIXELS.reduced < BURST_PIXELS.full, "fewer pixels with reduced motion");
  const snd = await import("../../town/townSound.ts");
  for (const name of ["chargeDing", "release", "bugPop", "fanfare"] as const) assert.ok(snd.SFX[name].length > 0, name);
});

test("bug hunt BH-4: the charge tick rises in pitch with the hold and stays quiet", async () => {
  const { chargeTickNote } = await import("../../town/townSound.ts");
  assert.ok(chargeTickNote(0).f < chargeTickNote(0.5).f && chargeTickNote(0.5).f < chargeTickNote(1).f);
  assert.equal(chargeTickNote(5).f, chargeTickNote(1).f);
  assert.equal(chargeTickNote(-1).f, chargeTickNote(0).f);
  assert.ok(chargeTickNote(1).g <= 0.1 && chargeTickNote(1).d <= 0.1);
});

test("bug hunt BH-4: the ending copy is a game badge, not a certificate, and names no discount or code", async () => {
  const { BADGE, WIN_BANNER, JAI_WIN_TAG, soundButtonLabel } = await import("../../town/bugHunt/questCopy.ts");
  assert.ok(BADGE.note.includes("ตราในเกม") && BADGE.note.includes("ไม่ใช่ใบรับรองจริง"));
  const all = JSON.stringify([BADGE, WIN_BANNER, JAI_WIN_TAG]);
  assert.ok(!/ส่วนลด|BUGFREE|โค้ด|discount|%/i.test(all), "no discount or code (O-12)");
  assert.notEqual(soundButtonLabel(true), soundButtonLabel(false));
});

test("bug hunt BH-4: the badge window uses ModalShell and the contact section; the quest bar has a 44px sound button", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.ok(scene.includes("<ModalShell isOpen={badgeOpen}"));
  assert.ok(scene.includes('onOpenSectionRef.current?.("contact")'));
  assert.ok(!/BUGFREE/i.test(scene));
  const bar = readFileSync(new URL("../../components/town/QuestBar.tsx", import.meta.url), "utf8");
  assert.ok(bar.includes("aria-pressed={soundOn}"));
  const css = readFileSync(new URL("../../components/town/QuestBar.module.css", import.meta.url), "utf8");
  assert.ok(/\.exit\s*\{[^}]*min-height:\s*44px/.test(css));
});

test("bug hunt BH-4: an enemy straight behind the fountain finds its way around it", () => {
  const w = wave1();
  w.bugs = [{ ...w.bugs[0], x: 19, y: 12 }];
  const hero = { x: 19, y: 18 };
  let t = 0;
  while (t < 15 && w.bugs[0].y < 16) {
    t += DT;
    w.stopUntil = 0;
    stepWorld(w, hero, t, DT);
  }
  assert.ok(w.bugs[0].y >= 16, `got past the fountain, y ${w.bugs[0].y.toFixed(1)}`);
});

// Review #57 (b), BH-R2-1: the enemy at (19,12) with the hero at (19,18) is the fountain case above,
// so its straight line is blocked and the first frame needs a path.
test("bug hunt BH-R2-1: a blocked enemy computes its path once and reuses it while the hero stands still", () => {
  const w = wave1();
  w.bugs = [{ ...w.bugs[0], x: 19, y: 12 }];
  const hero = { x: 19, y: 18 };
  resetPathStats();
  stepWorld(w, hero, DT, DT);
  assert.equal(pathStats.calls, 1, "the first frame needs a path");
  for (let i = 2; i <= 60; i += 1) stepWorld(w, hero, i * DT, DT);
  assert.equal(pathStats.calls, 1, "one second later the cached path was reused");
});

test("bug hunt BH-R2-1: when the hero moves to another tile the next frame recomputes", () => {
  const w = wave1();
  w.bugs = [{ ...w.bugs[0], x: 19, y: 12 }];
  resetPathStats();
  stepWorld(w, { x: 19, y: 18 }, DT, DT);
  stepWorld(w, { x: 19, y: 18 }, 2 * DT, DT);
  assert.equal(pathStats.calls, 1);
  stepWorld(w, { x: 19, y: 19 }, 3 * DT, DT);
  assert.equal(pathStats.calls, 2);
});

test("bug hunt BH-R2-1: six blocked enemies share PATH_CALLS_PER_FRAME path searches in one frame", () => {
  const w = wave1();
  w.bugs = Array.from({ length: 6 }, (_, i) => ({ ...w.bugs[0], id: 100 + i, x: 19, y: 12 }));
  resetPathStats();
  stepWorld(w, { x: 19, y: 18 }, DT, DT);
  assert.ok(pathStats.calls >= 1 && pathStats.calls <= PATH_CALLS_PER_FRAME, `calls ${pathStats.calls}`);
});

test("bug hunt BH-R2-1: popups expire in place and at most MAX_POPUPS stay, the newest", () => {
  const w = wave1();
  const list = w.popups;
  list.push({ text: "FIXED!", x: 1, y: 1, born: 0 });
  stepWorld(w, FAR, POPUP_SECONDS - 0.01, DT);
  assert.equal(w.popups.length, 1, "still there just before");
  stepWorld(w, FAR, POPUP_SECONDS, DT);
  assert.equal(w.popups.length, 0, "gone at POPUP_SECONDS");
  assert.equal(w.popups, list, "same array");

  w.bugs = Array.from({ length: 12 }, (_, i) => ({ ...w.bugs[0], id: 200 + i, hp: 2, maxHp: 2, x: 3 + i * 2, y: 10 }));
  for (let i = 0; i < 12; i += 1) {
    damageTiles(w, [{ x: 3 + i * 2, y: 10 }], DAMAGE.normal, i, { firstOnly: true, knock: KNOCK });
  }
  assert.equal(w.popups.length, MAX_POPUPS);
  assert.deepEqual(w.popups.map((p) => p.born).sort((a, b) => a - b), [4, 5, 6, 7, 8, 9, 10, 11]);
});

test("bug hunt BH-R2-5: health bar ticks sit at HP 20 and 10", async () => {
  const { bossBarTickX } = await import("../../town/bugHunt/enemyArt.ts");
  assert.equal(bossBarTickX(20, 30), 17);
  assert.equal(bossBarTickX(10, 30), 9);
  assert.equal(bossBarTickX(30, 30), 26);
});

import assert from "node:assert/strict";
import test from "node:test";
import { TOWN_SPAWN, isTownTileSolid } from "../../town/townMap.ts";
import { findPath } from "../../town/townLogic.ts";
import {
  BOSS_DEATH_EXPLODE_AT,
  BOSS_DEATH_SECONDS,
  DASH_SQUASH_MAX,
  HITSTOP,
  SHIFT_RING_DELAY,
  blockedSparks,
  bossDeathPose,
  shiftFlashOn,
  shiftRings,
  smallExplosion,
  startBossDeath,
  stepBossDeath,
  MAX_GHOSTS,
  MAX_PARTICLES,
  MAX_RINGS,
  MAX_SCORCHES,
  SHAKE,
  addGhost,
  addRing,
  addShake,
  addSparks,
  deathPop,
  explosion,
  hitStop,
  newFx,
  shakeAmplitude,
  shakeOffset,
  squash,
  stepFx,
  stopped,
  type SquashKind,
} from "../../town/bugHunt/fx.ts";
import { TELEGRAPH_FLASHES_PER_SECOND } from "../../town/bugHunt/enemyArt.ts";
import {
  JAI_MAX_STEPS,
  JAI_NEAR,
  JAI_REACTION_SECONDS,
  dashLane,
  jaiNeedsMove,
  jaiReactionPose,
  jaiSafeDistance,
  pickJaiSpot,
} from "../../town/bugHunt/jaiQuest.ts";

const rand = () => 0.5;

test("bug hunt fx: every squash settles back to normal size; reduced motion never squashes", () => {
  const kinds: SquashKind[] = ["land", "hurt", "hit", "spawn", "dash"];
  for (const k of kinds) {
    const end = squash(k, 2, false);
    assert.ok(Math.abs(end.sx - 1) < 1e-9 && Math.abs(end.sy - 1) < 1e-9, k);
    assert.deepEqual(squash(k, 0.05, true), { sx: 1, sy: 1 });
  }
  // A hit squashes at once (not a slow start), and stays within a sane range.
  const hit = squash("hurt", 0, false);
  assert.ok(hit.sx > 1.1 && hit.sy < 0.9);
  for (let t = 0; t < 1; t += 0.01) {
    for (const k of kinds) {
      const s = squash(k, t, false);
      assert.ok(s.sx > 0 && s.sx < 1.5 && s.sy > 0 && s.sy < 1.5, `${k} at ${t}`);
    }
  }
});

test("bug hunt fx: hit stop and shake do nothing with reduced motion", () => {
  const fx = newFx();
  hitStop(fx, 1, HITSTOP.bossDown, true);
  assert.equal(stopped(fx, 1.01), false);
  addShake(fx, 1, SHAKE.crash.mag, SHAKE.crash.seconds, true);
  assert.deepEqual(shakeOffset(fx, 1.01), { x: 0, y: 0 });
  addGhost(fx, { x: 0, y: 0, facing: "down", walkClock: 0 }, 1, true);
  assert.equal(fx.ghosts.length, 0);
  // With motion: the stop holds, then lets go; the shake fades to nothing.
  hitStop(fx, 1, HITSTOP.hit, false);
  assert.equal(stopped(fx, 1 + HITSTOP.hit / 2), true);
  assert.equal(stopped(fx, 1 + HITSTOP.hit + 0.01), false);
  addShake(fx, 1, SHAKE.crash.mag, SHAKE.crash.seconds, false);
  assert.ok(shakeAmplitude(fx, 1) <= SHAKE.crash.mag);
  assert.ok(shakeAmplitude(fx, 1 + SHAKE.crash.seconds / 2) < shakeAmplitude(fx, 1.01));
  assert.equal(shakeAmplitude(fx, 1 + SHAKE.crash.seconds), 0);
  // Every shake stays small (world px), so the town stays readable.
  for (const s of Object.values(SHAKE)) assert.ok(s.mag <= 4 && s.seconds <= 0.6);
  for (const s of Object.values(HITSTOP)) assert.ok(s <= 0.3);

  // Nine lives hit stop is 0.25 s, and does nothing with reduced motion.
  assert.equal(HITSTOP.nine, 0.25);
  const nineFx = newFx();
  hitStop(nineFx, 2, HITSTOP.nine, true);
  assert.equal(stopped(nineFx, 2.01), false);
  hitStop(nineFx, 2, HITSTOP.nine, false);
  assert.equal(stopped(nineFx, 2.24), true);
  assert.equal(stopped(nineFx, 2.26), false);
});

test("bug hunt fx: particles are capped, still with reduced motion, and fade away", () => {
  const fx = newFx();
  for (let i = 0; i < 40; i += 1) deathPop(fx, 10, 10, 0, Math.random, ["#fff"], false);
  assert.ok(fx.parts.length <= MAX_PARTICLES);
  stepFx(fx, 5, 1 / 60);
  assert.equal(fx.parts.length, 0);
  const calm = newFx();
  addSparks(calm, 10, 10, 0, rand, { count: 20, colors: ["#fff"], speed: 100, life: 0.5 }, true);
  assert.ok(calm.parts.length <= 3);
  for (const p of calm.parts) assert.ok(p.vx === 0 && p.vy === 0);
  explosion(calm, 10, 10, 0, rand, true);
  assert.equal(calm.rings.length, 0, "no expanding rings with reduced motion");
});

test("bug hunt fx (BH-R2-1): a full particle list drops the oldest, and stepFx prunes in place", () => {
  const fx = newFx();
  const one = { count: 1, colors: ["#fff"], speed: 10, life: 1 };
  for (let i = 0; i < 500; i += 1) addSparks(fx, 0, 0, i, rand, one, false);
  assert.ok(fx.parts.length <= MAX_PARTICLES);
  assert.equal(fx.parts.length, MAX_PARTICLES);
  const born = fx.parts.map((p) => p.born).sort((a, b) => a - b);
  assert.deepEqual(born, Array.from({ length: MAX_PARTICLES }, (_, i) => 500 - MAX_PARTICLES + i));

  const before = fx.parts;
  const now = 480.2;
  stepFx(fx, now, 1 / 60);
  assert.equal(fx.parts, before, "same array object");
  assert.ok(fx.parts.length > 0 && fx.parts.length < MAX_PARTICLES);
  for (const p of fx.parts) assert.ok(now - p.born < p.life);
});

test("bug hunt fx (BH-R2-1): rings, ghosts and scorch marks are capped, oldest first", () => {
  const fx = newFx();
  for (let i = 0; i < 20; i += 1) {
    addRing(fx, { x: 0, y: 0, life: 100, r0: 1, r1: 2, color: "#fff", width: 1 }, i, false);
    addGhost(fx, { x: 0, y: 0, facing: "down", walkClock: 0 }, i, false);
    explosion(fx, 0, 0, i, rand, false);
  }
  assert.equal(fx.rings.length, MAX_RINGS);
  assert.equal(fx.ghosts.length, MAX_GHOSTS);
  assert.equal(fx.scorches.length, MAX_SCORCHES);
  assert.ok(fx.ghosts.every((g) => g.born >= 20 - MAX_GHOSTS));
  assert.ok(fx.scorches.every((s) => s.born >= 20 - MAX_SCORCHES));
  assert.ok(fx.rings.every((r) => r.born >= 20 - MAX_RINGS / 2));
});

test("bug hunt fx (BH-R2-1): fx.ts never shifts, filters or splices (no per-frame arrays)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../town/bugHunt/fx.ts", import.meta.url), "utf8");
  assert.ok(!/\.(shift|filter|splice)\(/.test(src));
});

test("bug hunt fx: red flashing stays at or under 3 a second (WCAG 2.3.1)", () => {
  assert.ok(TELEGRAPH_FLASHES_PER_SECOND <= 3);
});

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("bug hunt boss death (BH-R2-5): the pose trembles, fades and lists the blasts", () => {
  assert.equal(bossDeathPose(0, false).dx, -1);
  assert.equal(bossDeathPose(0.05, false).dx, 1);
  assert.equal(bossDeathPose(0.1, false).dx, -1);
  assert.equal(bossDeathPose(0.75, false).dx, 1);
  assert.equal(bossDeathPose(0.8, false).dx, 0);
  assert.equal(bossDeathPose(1.2, false).dx, 0);
  assert.equal(bossDeathPose(1.0, false).alpha, 1);
  assert.ok(near(bossDeathPose(1.35, false).alpha, 0.5));
  assert.equal(bossDeathPose(1.5, false).alpha, 0);
  assert.equal(bossDeathPose(2, false).alpha, 0);
  assert.deepEqual(bossDeathPose(0.79, false).explode, []);
  assert.deepEqual(bossDeathPose(0.8, false).explode, [0]);
  assert.deepEqual(bossDeathPose(1.3, false).explode, [0, 1, 2]);
  for (const t of [0, 0.1, 0.8, 1.3, 2]) {
    const r = bossDeathPose(t, true);
    assert.equal(r.dx, 0);
    assert.deepEqual(r.explode, []);
  }
  assert.equal(bossDeathPose(0.2, true).alpha, 1);
  assert.equal(bossDeathPose(0.6, true).alpha, 0);
});

test("bug hunt boss death (BH-R2-5): three blasts and one pop, then the remains are gone; reset clears it", () => {
  const fx = newFx();
  startBossDeath(fx, 100, 80, 1, 0);
  const dt = 1 / 60;
  let total = 0;
  let poppedAt = -1;
  let poppedCount = 0;
  let wasPopped = false;
  let nulledAt = -1;
  for (let i = 1; i <= 120 && fx.bossDeath; i += 1) {
    const now = i * dt;
    const before = fx.bossDeath.fired;
    const n = stepBossDeath(fx, now, rand, false);
    for (let k = 0; k < n; k += 1) {
      const at = BOSS_DEATH_EXPLODE_AT[before + k];
      assert.ok(now >= at && now - at <= dt + 1e-9, `blast ${before + k} on time`);
    }
    total += n;
    const popped = fx.bossDeath ? fx.bossDeath.popped : true;
    if (popped && !wasPopped) {
      poppedCount += 1;
      poppedAt = now;
      wasPopped = true;
    }
    if (!fx.bossDeath) nulledAt = now;
  }
  assert.equal(total, 3);
  assert.equal(poppedCount, 1);
  assert.ok(poppedAt >= 1.2 && poppedAt < 1.2 + 2 * dt);
  assert.ok(nulledAt >= BOSS_DEATH_SECONDS && nulledAt < BOSS_DEATH_SECONDS + 2 * dt);
  assert.equal(stepBossDeath(fx, 3, rand, false), 0);

  const calm = newFx();
  startBossDeath(calm, 100, 80, -1, 0);
  let calmTotal = 0;
  let calmNulled = -1;
  for (let i = 1; i <= 120 && calm.bossDeath; i += 1) {
    calmTotal += stepBossDeath(calm, i * dt, rand, true);
    if (!calm.bossDeath) calmNulled = i * dt;
  }
  assert.equal(calmTotal, 0);
  assert.ok(calmNulled > 0 && calmNulled <= 0.6 + dt);
  assert.equal(calm.rings.length, 0);

  const again = newFx();
  startBossDeath(again, 1, 2, 1, 0);
  assert.equal(newFx().bossDeath, null);
  assert.ok(again.bossDeath);
});

test("bug hunt boss fx (BH-R2-5): the small blast has one ring, no scorch, 18 bits", () => {
  const fx = newFx();
  smallExplosion(fx, 10, 10, 0, rand, false);
  assert.equal(fx.rings.length, 1);
  assert.equal(fx.scorches.length, 0);
  assert.equal(fx.parts.length, 18);
});

test("bug hunt boss fx (BH-R2-5): shift rings come in two, the second a beat later; none with reduced motion", () => {
  const fx = newFx();
  shiftRings(fx, 50, 60, 2, false);
  assert.equal(fx.rings.length, 2);
  const born = fx.rings.map((r) => r.born).sort((a, b) => a - b);
  assert.ok(near(born[0], 2));
  assert.ok(near(born[1] - born[0], SHIFT_RING_DELAY));
  for (const r of fx.rings) {
    assert.equal(r.alpha, 0.6);
    assert.equal(r.color, "#d8483f");
  }
  const calm = newFx();
  shiftRings(calm, 50, 60, 2, true);
  assert.equal(calm.rings.length, 0);
});

test("bug hunt boss fx (BH-R2-5): the shift flash is three short pulses, never over 3 a second (WCAG 2.3.1)", () => {
  const edges: number[] = [];
  let prev = false;
  for (let i = 0; i < 288; i += 1) {
    const t = i / 240;
    const on = shiftFlashOn(t, false);
    if (on && !prev) edges.push(t);
    prev = on;
  }
  assert.equal(edges.length, 3);
  for (const e of edges) assert.ok(edges.filter((x) => x >= e && x < e + 1).length <= 3);
  let calmEdges = 0;
  prev = false;
  for (let i = 0; i < 288; i += 1) {
    const on = shiftFlashOn(i / 240, true);
    if (on && !prev) calmEdges += 1;
    prev = on;
  }
  assert.equal(calmEdges, 1);
});

test("bug hunt boss fx (BH-R2-5): blocked sparks are four bits, three with reduced motion", () => {
  const fx = newFx();
  blockedSparks(fx, 0, 0, 0, rand, false);
  assert.equal(fx.parts.length, 4);
  const calm = newFx();
  blockedSparks(calm, 0, 0, 0, rand, true);
  assert.equal(calm.parts.length, 3);
});

test("bug hunt Jai: he moves when a bug comes close or the hero walks off, and stays put otherwise", () => {
  const jai = { x: 16, y: 20 };
  assert.equal(jaiNeedsMove(jai, { x: 16, y: 16 }, []), false);
  assert.equal(jaiNeedsMove(jai, { x: 16, y: 16 }, [{ x: 16, y: 21 }]), true, "a bug next to him");
  assert.equal(jaiNeedsMove(jai, { x: 30, y: 2 }, []), true, "the hero is far away");
});

test("bug hunt Jai: the spot he walks to is a free street near the hero, away from the bugs, reached on foot", () => {
  const jai = { x: 16, y: 18 };
  const hero = TOWN_SPAWN;
  const threats = [{ x: 17, y: 18 }, { x: 15, y: 19 }];
  const spot = pickJaiSpot(jai, hero, threats, isTownTileSolid);
  assert.ok(spot);
  const g = spot.goal;
  assert.ok(!isTownTileSolid(g.x, g.y));
  assert.ok(!(g.x === hero.x && g.y === hero.y), "not on the hero");
  const h = Math.hypot(g.x - hero.x, g.y - hero.y);
  assert.ok(h >= JAI_NEAR.min && h <= JAI_NEAR.max, `near the hero (${h.toFixed(1)})`);
  const nearest = Math.min(...threats.map((t) => Math.hypot(g.x - t.x, g.y - t.y)));
  assert.ok(nearest >= 3, `away from the bugs (${nearest.toFixed(1)})`);
  // A real walk (no warp): each step is one tile onto a free tile, ending at the goal.
  assert.ok(spot.path.length > 0 && spot.path.length <= JAI_MAX_STEPS);
  let at = jai;
  for (const s of spot.path) {
    assert.equal(Math.abs(s.x - at.x) + Math.abs(s.y - at.y), 1);
    assert.ok(!isTownTileSolid(s.x, s.y));
    at = s;
  }
  assert.deepEqual(at, g);
  assert.ok(findPath(jai, g, isTownTileSolid));
});

test("bug hunt Jai: dashLane is the tiles straight ahead of the hero", () => {
  assert.deepEqual(dashLane({ x: 10, y: 10 }, "right"), [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }]);
  assert.deepEqual(dashLane({ x: 10, y: 10 }, "up"), [{ x: 10, y: 9 }, { x: 10, y: 8 }, { x: 10, y: 7 }]);
});

test("bug hunt Jai: he never picks a spot on the hero's dash lane", () => {
  const heroTile = { x: Math.round(TOWN_SPAWN.x), y: Math.round(TOWN_SPAWN.y) };
  for (const facing of ["up", "down", "left", "right"] as const) {
    const spot = pickJaiSpot({ x: 16, y: 18 }, TOWN_SPAWN, [], isTownTileSolid, { facing });
    assert.ok(spot, facing);
    const lane = dashLane(heroTile, facing);
    assert.ok(!lane.some((l) => l.x === spot.goal.x && l.y === spot.goal.y), `${facing}: goal off the lane`);
  }
});

test("bug hunt Jai: he keeps 4.5 tiles from enemies in boss phase 3, 3.5 otherwise", () => {
  assert.equal(jaiSafeDistance(undefined), 3.5);
  assert.equal(jaiSafeDistance(1), 3.5);
  assert.equal(jaiSafeDistance(2), 3.5);
  assert.equal(jaiSafeDistance(3), 4.5);
  const jai = { x: 16, y: 20 };
  const hero = { x: 16, y: 16 };
  const threats = [{ x: 20, y: 20 }];
  assert.equal(jaiNeedsMove(jai, hero, threats), false);
  assert.equal(jaiNeedsMove(jai, hero, threats, jaiSafeDistance(3)), true);
  const safe = jaiSafeDistance(3);
  const near = [{ x: 17, y: 18 }];
  const spot = pickJaiSpot({ x: 16, y: 18 }, TOWN_SPAWN, near, isTownTileSolid, { safe });
  assert.ok(spot);
  assert.ok(Math.hypot(spot.goal.x - near[0].x, spot.goal.y - near[0].y) >= safe);
});

test("bug hunt fx (repair): the dash stretch shows while dashing and can never stick", () => {
  const x = squash("dash", 0.1, false, "x");
  assert.ok(x.sx > 1.1 && x.sy < 0.95, "stretched along x mid-dash");
  const y = squash("dash", 0.1, false, "y");
  assert.ok(y.sy > 1.1 && y.sx < 0.95, "stretched along y mid-dash");
  for (const axis of ["x", "y"] as const) {
    assert.deepEqual(squash("dash", DASH_SQUASH_MAX, false, axis), { sx: 1, sy: 1 });
    assert.deepEqual(squash("dash", 30, false, axis), { sx: 1, sy: 1 });
  }
  assert.deepEqual(squash("dash", 0.1, true, "x"), { sx: 1, sy: 1 });
});

test("bug hunt dash in the scene (repair): every way out of a dash resets the pose, and a queued attack waits for the landing", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const loop = scene.slice(scene.indexOf("const dash = dashRef.current;"), scene.indexOf("const auto = autoRef.current;"));
  assert.ok(loop.includes("dashStep("), "the loop moves the dash with dashStep (free movement, BH-R4-1)");
  // The one place the loop drops the dash also sets the landing (or settled) pose.
  const drops = loop.split("dashRef.current = null;").length - 1;
  assert.equal(drops, 1);
  assert.ok(/dashRef\.current = null;\s*heroSquashRef\.current = \{ kind: "land"/.test(loop));
  assert.ok(/attackQueuedRef\.current && !dashRef\.current && swingReady/.test(scene), "queued attack waits for the dash (B while walking attacks at once, BH-R4-1)");
  assert.equal((scene.match(/playerRef\.current\.target \|\| dashRef\.current\) attackQueuedRef\.current = true/g) ?? []).length, 2, "B during a dash queues");
});

test("bug hunt: a dash or dodge pressed during the hero's own swing runs its full length, and the swing keeps its wait", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const code = scene.replace(/\/\/.*$/gm, "");
  const stop = /if \((.*)\) \{\s*tick = \{ kind: "stop" \};/.exec(code)?.[1];
  assert.equal(stop, "!inQuest || (heroHalt && !frozen)", "what cuts a dash short");
  const halt = /const heroHalt = ([^;]*);/.exec(code)?.[1] ?? "posing";
  assert.ok(!/posing|attackRef/.test(halt), "a swing does not hold the hero");
  // Leaving a swing buys no faster one: only starting an attack or the paused clock moves its wait.
  const dashCode = code.slice(code.indexOf("const dash = useCallback"), code.indexOf("const openInteraction = useCallback"));
  assert.ok(dashCode.includes("canDodge(") && !/lastAttackRef|attackRef\.current\b/.test(dashCode));
  assert.match(code, /const swingReady =\s*!attackRef\.current &&\s*canAttackAs\(/);
});

test("bug hunt Jai: reactions are short, and he holds still with reduced motion", () => {
  for (const k of ["flinch", "cheer", "point"] as const) {
    assert.ok(JAI_REACTION_SECONDS[k] <= 2, k);
    assert.deepEqual(jaiReactionPose(k, 0.1, true), { lift: 0, dx: 0 });
  }
  assert.ok(jaiReactionPose("cheer", 0.17, false).lift > 0, "a hop");
  assert.deepEqual(jaiReactionPose("celebrate", 0.2, true), { lift: 0, dx: 0 });
});

test("bug hunt review fixes in the scene: dash from the entering tile, freeze while anything is open, list view resets the fight, town paused mid-quest", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.ok(/stepAheadBlocked\(freeRef\.current, dir,/.test(scene), "the dash starts from the free hero position (BH-R4-1)");
  assert.ok(scene.includes("questFrozen({"), "the fight checks every open window");
  assert.ok(/const gameDt = frozen \|\| hitStopped \? 0 : /.test(scene), "frozen or hit-stopped stops the game clock (slow motion scales it otherwise)");
  // The list-view effect ends the quest through resetCombat.
  const effect = scene.slice(scene.indexOf("if (!active && questRef.current !== \"town\")"), scene.indexOf("}, [active, resetCombat]);"));
  assert.ok(effect.includes("resetCombat();"), "list view calls resetCombat");
  // interact: a dialog still answers, then the town waits mid-quest (no cat line, no doors).
  const inter = scene.slice(scene.indexOf("const interact = useCallback("), scene.indexOf("const target = findInteraction("));
  assert.ok(inter.indexOf("dialogRef.current") < inter.indexOf("if (questActive(questRef.current)) return;"));
});

test("bug hunt quest bar (Owner, 2026-12-18): the shields row sits above the hearts row in one meters column", async () => {
  const { readFileSync } = await import("node:fs");
  const bar = readFileSync(new URL("../../components/town/QuestBar.tsx", import.meta.url), "utf8");
  const meters = bar.slice(bar.indexOf("styles.meters"));
  assert.ok(bar.includes("styles.meters"), "the meters wrapper exists");
  assert.ok(meters.indexOf("styles.shields") > 0 && meters.indexOf("styles.shields") < meters.indexOf("styles.hearts"), "shields come before hearts inside it");
  const css = readFileSync(new URL("../../components/town/QuestBar.module.css", import.meta.url), "utf8");
  const rule = css.slice(css.indexOf(".meters {"), css.indexOf("}", css.indexOf(".meters {")));
  assert.ok(rule.includes("flex-direction: column"), ".meters stacks its rows");
});

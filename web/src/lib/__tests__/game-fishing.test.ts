/**
 * Rules, copy, lesson, and simulated players for the lantern festival fishing
 * mini-game (docs/FESTIVAL_QUEST_BUILD.md section 4A).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FISHING_BUTTONS, FISHING_GUIDE, FISHING_LOST, FISHING_TENSION, FISHING_TEXT } from "../../data/games/fishing.ts";
import {
  FISH,
  LEGEND_BY,
  NEW_FISH_BOOK,
  RARE_BY,
  TIER_ODDS,
  landFish,
  rollFish,
  type FishTrip,
  type Tier,
} from "../../town/games/fishing/fish.ts";
import { moveAt } from "../../town/games/fishing/habits.ts";
import { LESSON } from "../../town/games/fishing/lesson.ts";
import {
  AIM_PERIOD,
  CAST_SECONDS,
  CLOSE_WAIT,
  FAR_WAIT,
  GUIDED_MAX_TENSION,
  MAX_NIBBLES,
  NIBBLE_SECONDS,
  REVEAL_SECONDS,
  SLOW_BITE_MULT,
  SLOW_TENSION_MULT,
  TENSION_RED,
  TENSION_SNAP,
  TIER_TUNE,
  biteLimitFor,
  cancel,
  habitsFor,
  isNibbling,
  isRedTension,
  isRevealed,
  newFishing,
  press,
  release,
  resetCast,
  shadowAt,
  step,
  tensionBand,
  type FishingState,
} from "../../town/games/fishing/logic.ts";
import { lessonAfter, lessonSkip, stepNow, type Lesson } from "../../town/games/guide.ts";
import { mulberry32 } from "../../town/games/kit.ts";

const TRIP: FishTrip = { season: "spring", time: "day", afterFestival: false };
const DT = 1 / 60;

test("fishing copy matches the approved table word for word", () => {
  assert.equal(FISHING_TEXT.aim, "แตะเหวี่ยง ให้ทุ่นลงใกล้เงาปลา");
  assert.equal(FISHING_TEXT.float, "ทุ่นกระดิกยังไม่ต้องกด จมมิดค่อยกด");
  assert.equal(FISHING_TEXT.reel, "กดค้างเพื่อดึง สายแดงให้ปล่อย");
  assert.equal(FISHING_TEXT.caught, "ได้ปลาแล้ว! จะเก็บหรือปล่อยดี");
  assert.deepEqual(FISHING_BUTTONS, {
    cast: "เหวี่ยง",
    hook: "ตวัด",
    reel: "ดึง",
    keep: "เก็บใส่ถัง",
    release: "ปล่อยคืนบ่อ",
  });
  assert.deepEqual(FISHING_LOST, {
    early: "เร็วไปนิด รอให้ทุ่นจมมิดก่อน",
    late: "ช้าไปนิด ทุ่นจมแล้วกดเลย",
    snap: "สายตึงเกินไป แดงแล้วให้ปล่อย",
  });
  assert.deepEqual(FISHING_TENSION, {
    slack: "หย่อน",
    good: "พอดี",
    tight: "ตึง",
  });
  assert.deepEqual(FISHING_GUIDE, {
    cast: "มาลองตัวแรกกัน แตะเหวี่ยงเลย",
    bite: "ทุ่นจมมิดแล้ว ตวัดเลย",
    reel: "กดค้างไว้ สายแดงค่อยปล่อย",
  });
});

test("fishing aim pointer cycles in 1.6s and close vs far cast sets wait range", () => {
  const s0 = newFishing(NEW_FISH_BOOK, TRIP, { shadow: 0.5 });
  assert.equal(s0.phase, "aim");
  assert.equal(s0.aim, 0);

  const half = step(s0, AIM_PERIOD / 2);
  assert.ok(Math.abs(half.aim - 1) < 1e-6);
  const full = step(half, AIM_PERIOD / 2);
  assert.ok(Math.abs(full.aim - 0) < 1e-6);

  // Close cast: advance to shadow (0.5 => AIM_PERIOD / 4).
  const atShadow = step(s0, AIM_PERIOD / 4);
  const closeRand = mulberry32(1);
  const floatedClose = press(atShadow, closeRand);
  assert.equal(floatedClose.phase, "float");
  assert.equal(floatedClose.close, true);
  assert.ok(floatedClose.fish !== null);
  assert.ok(floatedClose.waitSeconds >= CLOSE_WAIT.min && floatedClose.waitSeconds <= CLOSE_WAIT.max);
  assert.ok(floatedClose.nibbles >= 0 && floatedClose.nibbles <= MAX_NIBBLES);

  // Far cast: at aim = 0 with shadow = 0.5.
  const floatedFar = press(s0, mulberry32(2));
  assert.equal(floatedFar.phase, "float");
  assert.equal(floatedFar.close, false);
  assert.ok(floatedFar.waitSeconds >= FAR_WAIT.min && floatedFar.waitSeconds <= FAR_WAIT.max);
});

test("fishing float nibbles last 0.35s, pressing early loses, missing bite loses late", () => {
  const rand = mulberry32(42);
  let s = newFishing(NEW_FISH_BOOK, TRIP, { shadow: 0.5 });
  // Advance to a cast that has at least 1 nibble.
  for (let i = 0; i < 20; i += 1) {
    s = press(newFishing(NEW_FISH_BOOK, TRIP), rand);
    if (s.nibbles > 0) break;
  }
  assert.ok(s.nibbles > 0 && s.nibbleAt.length === s.nibbles);
  const firstStart = s.nibbleAt[0];
  assert.equal(isNibbling({ ...s, t: firstStart + NIBBLE_SECONDS / 2 }), true);
  assert.equal(isNibbling({ ...s, t: firstStart + NIBBLE_SECONDS + 0.01 }), false);

  // Pressing during the cast arc (< CAST_SECONDS) has no effect.
  assert.equal(CAST_SECONDS, 0.5);
  assert.equal(press(s, rand).phase, "float");
  assert.equal(press(step(s, CAST_SECONDS - 0.01), rand).phase, "float");

  // Early press after CAST_SECONDS loses with reason "early".
  const early = press(step(s, CAST_SECONDS), rand);
  assert.equal(early.phase, "lost");
  assert.equal(early.loss, "early");

  // Waiting past waitSeconds enters bite; waiting past biteLimit loses "late".
  const bitten = step(s, s.waitSeconds + 0.001);
  assert.equal(bitten.phase, "bite");
  const late = step(bitten, bitten.biteLimit + 0.001);
  assert.equal(late.phase, "lost");
  assert.equal(late.loss, "late");
});

test("hooking press does not count as holding in reel; cancel counts as release", () => {
  const rand = mulberry32(7);
  let s = press(newFishing(NEW_FISH_BOOK, TRIP), rand);
  s = step(s, s.waitSeconds + 0.001);
  assert.equal(s.phase, "bite");

  const hooked = press(s, rand);
  assert.equal(hooked.phase, "reel");
  assert.equal(hooked.holding, false);
  assert.equal(hooked.mustRelease, true);

  // Pressing again without releasing still does not hold.
  const stillNotHolding = press(hooked, rand);
  assert.equal(stillNotHolding.holding, false);
  assert.equal(stillNotHolding.mustRelease, true);

  // Cancel clears mustRelease just like release.
  const afterCancel = cancel(hooked);
  assert.equal(afterCancel.holding, false);
  assert.equal(afterCancel.mustRelease, false);

  const nowHolding = press(afterCancel, rand);
  assert.equal(nowHolding.holding, true);
  assert.equal(release(nowHolding).holding, false);
  assert.equal(cancel(nowHolding).holding, false);
});

test("tension bands, slow mode multipliers, tier 4 habits, and releasing never loses", () => {
  assert.equal(tensionBand(0.1), "slack");
  assert.equal(tensionBand(0.5), "good");
  assert.equal(tensionBand(TENSION_RED), "good");
  assert.equal(tensionBand(TENSION_RED + 0.01), "tight");
  assert.equal(isRedTension(TENSION_RED), false);
  assert.equal(isRedTension(TENSION_RED + 0.01), true);

  for (const tier of [1, 2, 3, 4] as const satisfies readonly Tier[]) {
    assert.ok(Math.abs(biteLimitFor(tier, true) - TIER_TUNE[tier].biteSeconds * SLOW_BITE_MULT) < 1e-9);
  }
  assert.deepEqual(
    [1, 2, 3, 4].map((t) => TIER_TUNE[t as Tier].biteSeconds),
    [1.2, 1.0, 0.85, 0.75],
  );

  // Slow mode scales tension rise by 0.6.
  const baseFish = { id: "minnow" as const, tier: 1 as const, cm: 5 };
  const normalReel: FishingState = {
    ...newFishing(NEW_FISH_BOOK, TRIP, { slow: false }),
    phase: "reel",
    fish: baseFish,
    holding: true,
  };
  const slowReel: FishingState = { ...normalReel, slow: true };
  const n1 = step(normalReel, 0.5);
  const s1 = step(slowReel, 0.5);
  assert.ok(
    Math.abs((s1.tension - slowReel.tension) - (n1.tension - normalReel.tension) * SLOW_TENSION_MULT) < 1e-9,
  );

  // Tier 4 moondragon cycles through dive and leap moves.
  const seenMoves = new Set<string>();
  const t4 = TIER_TUNE[4];
  for (let t = 0; t < 6.0; t += 0.1) {
    seenMoves.add(moveAt(["dive", "leap"], t4.restSeconds, t4.fightSeconds, t).move);
  }
  assert.ok(seenMoves.has("calm") && seenMoves.has("dive") && seenMoves.has("leap"));

  // Releasing forever in reel never loses.
  let idle: FishingState = { ...normalReel, holding: false };
  for (let i = 0; i < 600; i += 1) {
    idle = step(idle, DT);
    assert.equal(idle.phase, "reel");
  }
  assert.equal(idle.tension, 0);
});

test("guided lesson: always tier 1, never loses when idle, line never snaps, and skippable", () => {
  const rand = mulberry32(99);
  let s = newFishing(NEW_FISH_BOOK, TRIP, { guided: true, shadow: 0.85 });
  const castStep = LESSON.find((st) => st.id === "cast");
  assert.equal(castStep?.runs, true);
  assert.equal(castStep?.can, undefined);
  let lesson: Lesson<FishingState> = lessonAfter(LESSON, { seen: [], now: null }, s);
  assert.equal(lesson.now?.id, "cast");

  // Cast -> float (always CLOSE_WAIT even far from shadow; early press ignored).
  s = press(s, rand);
  assert.equal(s.phase, "float");
  assert.equal(s.fish?.tier, 1);
  assert.ok(s.waitSeconds >= CLOSE_WAIT.min && s.waitSeconds <= CLOSE_WAIT.max);
  assert.equal(press(s, rand).phase, "float");

  // Wait past float -> bite. Idle forever in bite never loses.
  s = step(s, s.waitSeconds + 0.01);
  s = step(s, 30);
  assert.equal(s.phase, "bite");
  lesson = lessonAfter(LESSON, lesson, s);
  assert.equal(lesson.now?.id, "bite");

  // Hook -> reel. Release and hold forever: tension caps below snap, catches fish.
  s = release(press(s, rand));
  assert.equal(s.phase, "reel");
  lesson = lessonAfter(LESSON, lesson, s);
  assert.equal(lesson.now?.id, "reel");
  assert.equal(stepNow(LESSON, lesson)?.runs, true);

  s = press(s, rand);
  for (let i = 0; i < 600 && s.phase === "reel"; i += 1) {
    s = step(s, DT);
    assert.ok(s.tension <= GUIDED_MAX_TENSION && s.tension < TENSION_SNAP);
  }
  assert.equal(s.phase, "caught");
  assert.equal(s.fish?.tier, 1);

  // Skip ends all opening steps.
  const skipped = lessonSkip(LESSON, { seen: [], now: { id: "cast", from: resetCast(s) } });
  assert.equal(skipped.now, null);
  assert.equal(lessonAfter(LESSON, skipped, resetCast(s)), skipped);
});

test("simulated newbie catches first guided fish >= 95% and subsequent casts >= 60%", () => {
  const rand = mulberry32(2026);
  const runs = 300;

  let firstCaught = 0;
  for (let i = 0; i < runs; i += 1) {
    let s = newFishing(NEW_FISH_BOOK, TRIP, { guided: true });
    s = step(s, AIM_PERIOD * rand());
    s = press(s, rand);
    while (s.phase === "float") s = step(s, DT);
    s = step(s, 0.3 + rand() * 0.6);
    s = release(press(s, rand));
    s = press(s, rand);
    while (s.phase === "reel") s = step(s, DT);
    if (s.phase === "caught") firstCaught += 1;
  }
  assert.ok(firstCaught / runs >= 0.95, `newbie first fish: ${firstCaught}/${runs}`);

  let nextCaught = 0;
  let book = NEW_FISH_BOOK;
  for (let i = 0; i < runs; i += 1) {
    let s = newFishing(book, TRIP, { shadow: 0.5 });
    s = step(s, AIM_PERIOD * 0.25);
    s = press(s, rand);
    while (s.phase === "float") s = step(s, DT);
    // Newbie reacts to sink in 0.35-0.65s.
    const react = 0.35 + rand() * 0.3;
    s = step(s, react);
    if (s.phase === "bite") s = press(s, rand);
    if (s.phase === "reel") {
      s = step(s, 0.12);
      s = release(s);
      let reactRed = 0;
      let waitingRelease = false;
      while (s.phase === "reel") {
        if (!waitingRelease && !s.holding && s.tension <= 0.4) {
          s = press(s, rand);
        }
        if (s.holding && isRedTension(s.tension)) {
          if (!waitingRelease) {
            waitingRelease = true;
            reactRed = 0.14 + rand() * 0.18;
          }
          reactRed -= DT;
          if (reactRed <= 0) {
            s = release(s);
            waitingRelease = false;
          }
        }
        s = step(s, DT);
      }
    }
    if (s.phase === "caught" && s.fish) {
      nextCaught += 1;
      book = landFish(book, s.fish);
    }
  }
  assert.ok(nextCaught / runs >= 0.6, `newbie subsequent casts: ${nextCaught}/${runs}`);
});

function simulateTier4(mode: "mid" | "spam", runs: number, seed: number): number {
  const rand = mulberry32(seed);
  let caught = 0;
  for (let i = 0; i < runs; i += 1) {
    let s: FishingState = {
      ...newFishing(NEW_FISH_BOOK, TRIP),
      phase: "reel",
      fish: { id: "moondragon", tier: 4, cm: 120 },
    };
    if (mode === "mid") {
      let releaseDelay = 0;
      let pendingRelease = false;
      while (s.phase === "reel") {
        if (!pendingRelease && !s.holding && s.tension <= 0.35) {
          s = press(s, rand);
        }
        if (s.holding && isRedTension(s.tension)) {
          if (!pendingRelease) {
            pendingRelease = true;
            releaseDelay = 0.1 + rand() * 0.2;
          }
          releaseDelay -= DT;
          if (releaseDelay <= 0) {
            s = release(s);
            pendingRelease = false;
          }
        }
        s = step(s, DT);
      }
    } else {
      // Spammer alternates press and release every 0.1s regardless of fish state.
      let toggle = 0;
      while (s.phase === "reel") {
        toggle += DT;
        if (toggle >= 0.1) {
          toggle -= 0.1;
          s = s.holding ? release(s) : press(s, rand);
        }
        s = step(s, DT);
      }
    }
    if (s.phase === "caught") caught += 1;
  }
  return caught / runs;
}

test("mid-skill catches 35-65% of hooked legendaries and spamming is worse", () => {
  const midRate = simulateTier4("mid", 400, 777);
  const spamRate = simulateTier4("spam", 400, 888);
  assert.ok(midRate >= 0.35 && midRate <= 0.65, `mid legendary rate: ${midRate}`);
  assert.ok(spamRate < midRate, `spam rate ${spamRate} should be worse than mid ${midRate}`);
});

test("100,000 rolls match tier odds including pity counters", () => {
  const rand = mulberry32(404040);
  const n = 100_000;
  let book = NEW_FISH_BOOK;
  const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let gapRare = 0;
  let gapLegend = 0;

  for (let i = 0; i < n; i += 1) {
    const c = rollFish(book, TRIP, rand);
    counts[c.tier] += 1;
    gapRare += 1;
    gapLegend += 1;
    if (c.tier >= 3) gapRare = 0;
    if (c.tier === 4) gapLegend = 0;
    assert.ok(gapRare < RARE_BY, `rare gap exceeded at ${i}`);
    assert.ok(gapLegend < LEGEND_BY, `legend gap exceeded at ${i}`);
    book = landFish(book, c);
  }

  for (const tier of [1, 2, 3, 4] as const satisfies readonly Tier[]) {
    const share = counts[tier] / n;
    assert.ok(
      Math.abs(share - TIER_ODDS[tier]) <= 0.03,
      `tier ${tier}: got ${share}, base odds ${TIER_ODDS[tier]}`,
    );
  }
});

test("across 1,000 seeds nibbles start >= CAST_SECONDS, end before waitSeconds, and obey max formula", () => {
  for (let seed = 0; seed < 1000; seed += 1) {
    const rand = mulberry32(seed + 5000);
    const s0 = step(newFishing(NEW_FISH_BOOK, TRIP, { shadow: 0.5 }), AIM_PERIOD * rand());
    const s = press(s0, rand);
    assert.equal(s.phase, "float");
    const allowed = Math.floor((s.waitSeconds - CAST_SECONDS) / (NIBBLE_SECONDS + 0.1));
    assert.ok(s.nibbles <= allowed, `seed ${seed}: nibbles ${s.nibbles} > allowed ${allowed}`);
    assert.equal(s.nibbleAt.length, s.nibbles);
    for (let i = 0; i < s.nibbleAt.length; i += 1) {
      const start = s.nibbleAt[i];
      const end = start + NIBBLE_SECONDS;
      assert.ok(start >= CAST_SECONDS, `seed ${seed} nibble ${i}: start ${start} < ${CAST_SECONDS}`);
      assert.ok(end < s.waitSeconds, `seed ${seed} nibble ${i}: end ${end} >= ${s.waitSeconds}`);
      if (i > 0) {
        assert.ok(start > s.nibbleAt[i - 1] + NIBBLE_SECONDS, `seed ${seed} nibble ${i} overlaps previous`);
      }
    }
  }
});

test("guided uses steady habit for every fish", () => {
  const base = newFishing(NEW_FISH_BOOK, TRIP, { guided: true });
  for (const fish of FISH) {
    const s: FishingState = { ...base, fish: { id: fish.id, tier: fish.tier, cm: fish.cm[0] } };
    assert.deepEqual(habitsFor(s), ["steady"], `guided ${fish.id} did not use steady`);
  }
});

test("shadowAt obeys 6 px continuity rule across 200 seeds and ends within 2 px of 0,0", () => {
  for (let seed = 0; seed < 200; seed += 1) {
    const rand = mulberry32(seed + 9000);
    const s0 = step(newFishing(NEW_FISH_BOOK, TRIP, { shadow: 0.5 }), AIM_PERIOD * rand());
    const castState = press(s0, rand);
    const fromDx = (castState.shadow - castState.aim) * 168; // the widest lane
    let prev = shadowAt({ ...castState, t: CAST_SECONDS }, fromDx);
    for (let t = CAST_SECONDS + DT; t <= castState.waitSeconds; t += DT) {
      const cur = shadowAt({ ...castState, t }, fromDx);
      const jump = Math.hypot(cur.dx - prev.dx, cur.dy - prev.dy);
      assert.ok(jump <= 6, `seed ${seed} at t=${t.toFixed(3)}: jump ${jump.toFixed(2)} px > 6`);
      prev = cur;
    }
    const end = shadowAt({ ...castState, t: castState.waitSeconds }, fromDx);
    assert.ok(Math.hypot(end.dx, end.dy) <= 2, `seed ${seed}: end offset (${end.dx}, ${end.dy}) > 2 px`);
  }
});

test("caught t stops at REVEAL_SECONDS and isRevealed turns true there", () => {
  for (const tier of [1, 2, 3, 4] as const satisfies readonly Tier[]) {
    const fish = FISH.find((f) => f.tier === tier)!;
    const limit = REVEAL_SECONDS[tier];
    const start: FishingState = {
      ...newFishing(NEW_FISH_BOOK, TRIP),
      phase: "caught",
      fish: { id: fish.id, tier, cm: fish.cm[0] },
      t: 0,
    };
    assert.equal(isRevealed(start), false);
    const half = step(start, limit * 0.5);
    assert.equal(isRevealed(half), false);
    const done = step(half, limit);
    assert.equal(done.t, limit);
    assert.equal(isRevealed(done), true);
    assert.equal(step(done, 1.0), done);
  }
});

test("simulated newbie lands >= 60% of each single tier 1 and 2 fish once hooked", () => {
  const runs = 200;
  for (const fish of FISH.filter((f) => f.tier <= 2)) {
    const rand = mulberry32(fish.id.length * 100 + fish.tier);
    let caught = 0;
    for (let i = 0; i < runs; i += 1) {
      let s: FishingState = {
        ...newFishing(NEW_FISH_BOOK, TRIP),
        phase: "reel",
        fish: { id: fish.id, tier: fish.tier, cm: fish.cm[0] },
      };
      let reactRed = 0;
      let waitingRelease = false;
      while (s.phase === "reel") {
        if (!waitingRelease && !s.holding && s.tension <= 0.4) {
          s = press(s, rand);
        }
        if (s.holding && isRedTension(s.tension)) {
          if (!waitingRelease) {
            waitingRelease = true;
            reactRed = 0.14 + rand() * 0.18;
          }
          reactRed -= DT;
          if (reactRed <= 0) {
            s = release(s);
            waitingRelease = false;
          }
        }
        s = step(s, DT);
      }
      if (s.phase === "caught") caught += 1;
    }
    assert.ok(caught / runs >= 0.6, `newbie ${fish.id}: ${caught}/${runs}`);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FISH,
  FISH_KEY,
  LEGEND_BY,
  NEW_FISH_BOOK,
  RARE_BY,
  TIER_ODDS,
  fishBookValue,
  fishOut,
  isNewKind,
  landFish,
  parseFishBook,
  rollFish,
  type FishId,
  type FishTrip,
  type Tier,
} from "../../town/games/fishing/fish.ts";
import type { Season, TimeOfDay } from "../../town/townLogic.ts";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];
const TIMES: readonly TimeOfDay[] = ["dawn", "day", "evening", "night"];
const TIERS: readonly Tier[] = [1, 2, 3, 4];
const DEFAULT_TRIP: FishTrip = { season: "spring", time: "day", afterFestival: false };

test("fish: roster order, odds, and non-empty pools for every combination", () => {
  assert.equal(FISH_KEY, "tinybit-town-fish");
  assert.equal(RARE_BY, 12);
  assert.equal(LEGEND_BY, 60);
  assert.equal(FISH.length, 12);
  assert.deepEqual(
    FISH.map((f) => f.id),
    [
      "minnow",
      "barb",
      "tilapia",
      "perch",
      "gourami",
      "snakehead",
      "featherback",
      "catfish",
      "goldfish",
      "snowcarp",
      "moondragon",
      "lanternfish",
    ],
  );
  assert.deepEqual(TIER_ODDS, { 1: 0.6, 2: 0.27, 3: 0.11, 4: 0.02 });

  for (const tier of TIERS) {
    for (const season of SEASONS) {
      for (const time of TIMES) {
        for (const afterFestival of [false, true]) {
          const pool = fishOut(tier, { season, time, afterFestival });
          assert.ok(pool.length > 0, `empty pool: tier=${tier} ${season} ${time} ${afterFestival}`);
        }
      }
    }
  }
});

test("fish: 100,000 fresh rolls match tier odds within 0.01", () => {
  const rand = mulberry32(20261226);
  const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const n = 100_000;
  for (let i = 0; i < n; i++) {
    const c = rollFish(NEW_FISH_BOOK, DEFAULT_TRIP, rand);
    counts[c.tier]++;
  }
  for (const tier of TIERS) {
    const share = counts[tier] / n;
    assert.ok(
      Math.abs(share - TIER_ODDS[tier]) <= 0.01,
      `tier ${tier}: got ${share}, want ${TIER_ODDS[tier]}`,
    );
  }
});

test("fish: 20,000 landed fish never exceed rare or legend gaps", () => {
  const rand = mulberry32(123456);
  let book = NEW_FISH_BOOK;
  let gapRare = 0;
  let gapLegend = 0;
  for (let i = 0; i < 20_000; i++) {
    const c = rollFish(book, DEFAULT_TRIP, rand);
    gapRare++;
    gapLegend++;
    if (c.tier >= 3) gapRare = 0;
    if (c.tier === 4) gapLegend = 0;
    assert.ok(gapRare < RARE_BY, `rare gap reached ${gapRare} at fish ${i}`);
    assert.ok(gapLegend < LEGEND_BY, `legend gap reached ${gapLegend} at fish ${i}`);
    book = landFish(book, c);
  }
  assert.deepEqual(parseFishBook(fishBookValue(book)), book);
});

test("fish: pity rules force tier 3/4 at 12th and legend at 60th (legend wins)", () => {
  const rareDue = { ...NEW_FISH_BOOK, sinceRare: RARE_BY - 1, sinceLegend: RARE_BY - 1 };
  assert.equal(rollFish(rareDue, DEFAULT_TRIP, () => 0).tier, 3);
  assert.equal(rollFish(rareDue, DEFAULT_TRIP, () => 0.999).tier, 4);

  const bothDue = { ...NEW_FISH_BOOK, sinceRare: RARE_BY - 1, sinceLegend: LEGEND_BY - 1 };
  assert.equal(rollFish(bothDue, DEFAULT_TRIP, () => 0).tier, 4);
  assert.equal(rollFish(bothDue, DEFAULT_TRIP, () => 0.999).tier, 4);
});

test("fish: rollFish uses exactly three dice, does not mutate book, and keeps ends reachable", () => {
  const seen: number[] = [];
  const seq = [0.0, 0.0, 0.0];
  let idx = 0;
  const minCatch = rollFish(NEW_FISH_BOOK, DEFAULT_TRIP, () => {
    const v = seq[idx++];
    seen.push(v);
    return v;
  });
  assert.equal(seen.length, 3);
  assert.deepEqual(NEW_FISH_BOOK.best, {});
  assert.equal(minCatch.id, "minnow");
  assert.equal(minCatch.cm, 3);

  const maxCatch = rollFish(NEW_FISH_BOOK, DEFAULT_TRIP, () => 0.999999);
  assert.equal(maxCatch.id, "moondragon");
  assert.equal(maxCatch.cm, 160);

  // Escaped fish (roll without land) leaves book unchanged.
  assert.equal(isNewKind(NEW_FISH_BOOK, "minnow"), true);
  assert.equal(NEW_FISH_BOOK.sinceRare, 0);
  assert.equal(NEW_FISH_BOOK.sinceLegend, 0);

  // Land updates best only when larger, and resets counters by tier.
  const b1 = landFish(NEW_FISH_BOOK, { id: "minnow", tier: 1, cm: 5 });
  assert.equal(isNewKind(b1, "minnow"), false);
  assert.equal(b1.best.minnow, 5);
  assert.equal(b1.sinceRare, 1);
  assert.equal(b1.sinceLegend, 1);
  const b2 = landFish(b1, { id: "minnow", tier: 1, cm: 4 });
  assert.equal(b2.best.minnow, 5);
  const b3 = landFish(b2, { id: "goldfish", tier: 3, cm: 20 });
  assert.equal(b3.sinceRare, 0);
  assert.equal(b3.sinceLegend, 3);
  const b4 = landFish(b3, { id: "moondragon", tier: 4, cm: 120 });
  assert.equal(b4.sinceRare, 0);
  assert.equal(b4.sinceLegend, 0);
});

test("fish: every one of the 12 kinds can be caught and sizes stay in range", () => {
  const rand = mulberry32(987654);
  const caught = new Set<FishId>();
  const trips: FishTrip[] = [
    { season: "spring", time: "day", afterFestival: false },
    { season: "summer", time: "night", afterFestival: false },
    { season: "winter", time: "day", afterFestival: true },
  ];
  for (const trip of trips) {
    for (let i = 0; i < 4000; i++) {
      const c = rollFish(NEW_FISH_BOOK, trip, rand);
      const def = FISH.find((f) => f.id === c.id);
      assert.ok(def);
      assert.ok(Number.isInteger(c.cm) && c.cm >= def.cm[0] && c.cm <= def.cm[1]);
      caught.add(c.id);
    }
  }
  assert.equal(caught.size, 12);
});

test("fish: parseFishBook drops bad entries and caps counters", () => {
  for (const raw of [null, "", "{", "5", "[]", JSON.stringify({ v: 2 })]) {
    assert.deepEqual(parseFishBook(raw), NEW_FISH_BOOK);
  }
  const parsed = parseFishBook(
    JSON.stringify({
      v: 1,
      best: { minnow: 5, barb: 1, tilapia: 15.5, unknown: 10, goldfish: 35 },
      sinceRare: 99,
      sinceLegend: 999,
    }),
  );
  assert.deepEqual(parsed, {
    v: 1,
    best: { minnow: 5, goldfish: 35 },
    sinceRare: RARE_BY - 1,
    sinceLegend: LEGEND_BY - 1,
  });

  const neg = parseFishBook(
    JSON.stringify({ v: 1, best: [], sinceRare: -1, sinceLegend: 2.5 }),
  );
  assert.deepEqual(neg, NEW_FISH_BOOK);
});

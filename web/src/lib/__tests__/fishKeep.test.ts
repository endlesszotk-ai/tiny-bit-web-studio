import assert from "node:assert/strict";
import { test } from "node:test";
import { FISH } from "../../town/games/fishing/fish.ts";
import {
  BUCKET_MAX,
  CATS,
  CAT_GIFTS,
  FAVOURITE,
  GIFT_AT,
  KEEP_KEY,
  NEW_KEEP,
  TANK_MAX,
  feedCat,
  isFriend,
  keepFish,
  keepValue,
  parseKeep,
  releaseFish,
  showFish,
  type FishKeep,
  type GiftId,
  type KeptFish,
} from "../../town/games/fishing/keep.ts";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MINNOW: KeptFish = { id: "minnow", cm: 5 };
const BARB: KeptFish = { id: "barb", cm: 20 };
const TILAPIA: KeptFish = { id: "tilapia", cm: 25 };
const PERCH: KeptFish = { id: "perch", cm: 15 };
const GOURAMI: KeptFish = { id: "gourami", cm: 12 };
const SNAKEHEAD: KeptFish = { id: "snakehead", cm: 50 };
const GOLDFISH: KeptFish = { id: "goldfish", cm: 20 };
const MOONDRAGON: KeptFish = { id: "moondragon", cm: 120 };

function fillBucket(items: readonly KeptFish[]): FishKeep {
  let k = NEW_KEEP;
  for (const fish of items) k = keepFish(k, fish);
  return k;
}

test("fishKeep: constants match spec", () => {
  assert.equal(KEEP_KEY, "tinybit-town-fish-keep");
  assert.equal(BUCKET_MAX, 5);
  assert.equal(TANK_MAX, 5);
  assert.deepEqual(CATS, ["ginger", "grey", "tuxedo"]);
  assert.deepEqual(FAVOURITE, { ginger: "minnow", grey: "perch", tuxedo: "barb" });
  assert.deepEqual(CAT_GIFTS, {
    ginger: ["twig", "feather", "coin"],
    grey: ["key", "shell", "marble"],
    tuxedo: ["ribbon", "bell", "note"],
  });
  assert.deepEqual(GIFT_AT, [5, 8, 11]);
  assert.deepEqual(NEW_KEEP, {
    v: 1,
    bucket: [],
    tank: [],
    cats: {
      ginger: { points: 0, gifts: [] },
      grey: { points: 0, gifts: [] },
      tuxedo: { points: 0, gifts: [] },
    },
  });
});

test("fishKeep: keepFish adds to end, ignores release with room, requires valid release when full", () => {
  const k1 = keepFish(NEW_KEEP, MINNOW, 0);
  assert.deepEqual(k1.bucket, [MINNOW]);
  assert.deepEqual(NEW_KEEP.bucket, []);

  const k2 = keepFish(k1, BARB, 0);
  assert.deepEqual(k2.bucket, [MINNOW, BARB]);

  const full = fillBucket([MINNOW, BARB, TILAPIA, PERCH, GOURAMI]);
  assert.equal(full.bucket.length, BUCKET_MAX);

  assert.equal(keepFish(full, SNAKEHEAD), full);
  assert.equal(keepFish(full, SNAKEHEAD, -1), full);
  assert.equal(keepFish(full, SNAKEHEAD, 1.5), full);
  assert.equal(keepFish(full, SNAKEHEAD, 5), full);

  const replaced = keepFish(full, SNAKEHEAD, 1);
  assert.deepEqual(replaced.bucket, [MINNOW, TILAPIA, PERCH, GOURAMI, SNAKEHEAD]);
  assert.deepEqual(full.bucket, [MINNOW, BARB, TILAPIA, PERCH, GOURAMI]);
});

test("fishKeep: releaseFish removes from bucket or tank and ignores bad indices", () => {
  let k = fillBucket([MINNOW, BARB, TILAPIA]);
  k = showFish(k, 0);
  k = showFish(k, 0);
  assert.deepEqual(k.bucket, [TILAPIA]);
  assert.deepEqual(k.tank, [MINNOW, BARB]);

  for (const bad of [-1, 0.5, 1, 99]) {
    assert.equal(releaseFish(k, "bucket", bad), k);
  }
  for (const bad of [-1, 1.2, 2, 10]) {
    assert.equal(releaseFish(k, "tank", bad), k);
  }

  const afterTank = releaseFish(k, "tank", 0);
  assert.deepEqual(afterTank.tank, [BARB]);
  assert.deepEqual(afterTank.bucket, [TILAPIA]);

  const afterBucket = releaseFish(afterTank, "bucket", 0);
  assert.deepEqual(afterBucket.bucket, []);
  assert.deepEqual(afterBucket.tank, [BARB]);
});

test("fishKeep: showFish moves bucket fish to tank end and drops released tank fish", () => {
  assert.equal(showFish(NEW_KEEP, 0), NEW_KEEP);

  let k = fillBucket([MINNOW, BARB, TILAPIA, PERCH, GOURAMI]);
  for (let i = 0; i < TANK_MAX; i++) {
    k = showFish(k, 0);
  }
  assert.deepEqual(k.bucket, []);
  assert.equal(k.tank.length, TANK_MAX);

  k = keepFish(k, SNAKEHEAD);
  assert.equal(showFish(k, -1), k);
  assert.equal(showFish(k, 0.5), k);
  assert.equal(showFish(k, 1), k);

  // Full tank: needs valid release index.
  assert.equal(showFish(k, 0), k);
  assert.equal(showFish(k, 0, -1), k);
  assert.equal(showFish(k, 0, 2.5), k);
  assert.equal(showFish(k, 0, 5), k);

  const swapped = showFish(k, 0, 2);
  assert.deepEqual(swapped.bucket, []);
  assert.deepEqual(swapped.tank, [MINNOW, BARB, PERCH, GOURAMI, SNAKEHEAD]);
  // Released tilapia is gone, not returned to bucket.
  assert.equal(swapped.bucket.length, 0);
});

test("fishKeep: feedCat gain rules, gift timing, no duplicate gifts, rand calls, cap at 11", () => {
  let calls = 0;
  const noCallRand = () => {
    calls++;
    return 0;
  };

  // Invalid index returns same keep, gain 0, gift null, no rand call.
  const empty = feedCat(NEW_KEEP, "ginger", 0, noCallRand);
  assert.equal(empty.keep, NEW_KEEP);
  assert.equal(empty.gain, 0);
  assert.equal(empty.gift, null);
  assert.equal(calls, 0);

  const one = keepFish(NEW_KEEP, TILAPIA);
  for (const bad of [-1, 0.5, 1]) {
    const res = feedCat(one, "ginger", bad, noCallRand);
    assert.equal(res.keep, one);
    assert.equal(res.gain, 0);
    assert.equal(res.gift, null);
  }
  assert.equal(calls, 0);

  // Plain fish (non-favourite, tier 1/2) gives +1, favourite or tier 3/4 gives +2.
  const r1 = feedCat(keepFish(NEW_KEEP, TILAPIA), "ginger", 0, noCallRand);
  assert.equal(r1.gain, 1);
  assert.equal(r1.gift, null);
  assert.equal(r1.keep.cats.ginger.points, 1);
  assert.equal(r1.keep.bucket.length, 0);
  assert.equal(calls, 0);

  const r2 = feedCat(keepFish(r1.keep, SNAKEHEAD), "ginger", 0, noCallRand);
  assert.equal(r2.gain, 1);
  assert.equal(r2.keep.cats.ginger.points, 2);

  const r3 = feedCat(keepFish(r2.keep, GOLDFISH), "ginger", 0, noCallRand);
  assert.equal(r3.gain, 2);
  assert.equal(r3.gift, null);
  assert.equal(r3.keep.cats.ginger.points, 4);
  assert.equal(isFriend(r3.keep, "ginger"), false);
  assert.equal(calls, 0);

  // Crossing 5 with +2 gives exactly one gift and calls rand exactly once.
  const r4 = feedCat(keepFish(r3.keep, MOONDRAGON), "ginger", 0, noCallRand);
  assert.equal(r4.gain, 2);
  assert.equal(r4.keep.cats.ginger.points, 6);
  assert.equal(isFriend(r4.keep, "ginger"), true);
  assert.equal(r4.gift, "twig");
  assert.equal(calls, 1);
  assert.deepEqual(r4.keep.cats.ginger.gifts, ["twig"]);

  // Feeding at 11 points still takes the fish, reports gain, stays at 11, no gift, no rand call.
  let maxed = r4.keep;
  while (maxed.cats.ginger.points < 11) {
    maxed = feedCat(keepFish(maxed, MINNOW), "ginger", 0, () => 0).keep;
  }
  assert.equal(maxed.cats.ginger.points, 11);
  assert.equal(maxed.cats.ginger.gifts.length, 3);
  calls = 0;
  const over = feedCat(keepFish(maxed, MINNOW), "ginger", 0, noCallRand);
  assert.equal(over.gain, 2);
  assert.equal(over.gift, null);
  assert.equal(over.keep.cats.ginger.points, 11);
  assert.equal(over.keep.bucket.length, 0);
  assert.equal(calls, 0);
});

test("fishKeep: favourites only and plain tier 1 only both earn all 3 unique gifts per cat", () => {
  const rand = mulberry32(42);
  for (const cat of CATS) {
    const favId = FAVOURITE[cat];
    const favDef = FISH.find((f) => f.id === favId);
    assert.ok(favDef);
    const fav: KeptFish = { id: favId, cm: favDef.cm[0] };
    const plain: KeptFish = { id: "tilapia", cm: 20 };

    for (const fish of [fav, plain]) {
      let k = NEW_KEEP;
      const got = new Set<GiftId>();
      while (k.cats[cat].points < 11) {
        k = keepFish(k, fish);
        const res = feedCat(k, cat, 0, rand);
        k = res.keep;
        if (res.gift !== null) {
          assert.ok(!got.has(res.gift), `duplicate gift ${res.gift} for ${cat}`);
          got.add(res.gift);
        }
      }
      assert.equal(got.size, 3);
      assert.deepEqual(k.cats[cat].gifts, CAT_GIFTS[cat]);
      assert.deepEqual(parseKeep(keepValue(k)), k);
    }
  }
});

test("fishKeep: every gift can come first", () => {
  for (const cat of CATS) {
    const gifts = CAT_GIFTS[cat];
    for (let i = 0; i < gifts.length; i++) {
      let k = NEW_KEEP;
      const r = (i + 0.1) / gifts.length;
      let first: GiftId | null = null;
      while (first === null) {
        k = keepFish(k, TILAPIA);
        const res = feedCat(k, cat, 0, () => r);
        k = res.keep;
        first = res.gift;
      }
      assert.equal(first, gifts[i]);
    }
  }
});

test("fishKeep: parseKeep never throws and sanitizes broken data", () => {
  for (const raw of [null, "", "{", "5", "[]", JSON.stringify({ v: 2 })]) {
    assert.deepEqual(parseKeep(raw), NEW_KEEP);
  }
  const parsed = parseKeep(
    JSON.stringify({
      v: 1,
      bucket: [
        { id: "minnow", cm: 5 },
        { id: "unknown", cm: 5 },
        { id: "minnow", cm: 99 },
        { id: "minnow", cm: 4.5 },
        { id: "barb", cm: 12 },
        { id: "perch", cm: 10 },
        { id: "tilapia", cm: 15 },
        { id: "gourami", cm: 10 },
        { id: "snakehead", cm: 30 },
      ],
      tank: [
        { id: "goldfish", cm: 12 },
        { id: "goldfish", cm: 35 },
        { id: "goldfish", cm: 20 },
        { id: "goldfish", cm: 21 },
        { id: "goldfish", cm: 22 },
        { id: "goldfish", cm: 23 },
      ],
      cats: {
        ginger: { points: 8, gifts: ["coin", "key", "coin", "twig", "feather"] },
        grey: { points: 99, gifts: ["marble", "shell"] },
        tuxedo: { points: -1, gifts: ["ribbon"] },
      },
    }),
  );
  assert.deepEqual(parsed, {
    v: 1,
    bucket: [
      { id: "minnow", cm: 5 },
      { id: "barb", cm: 12 },
      { id: "perch", cm: 10 },
      { id: "tilapia", cm: 15 },
      { id: "gourami", cm: 10 },
    ],
    tank: [
      { id: "goldfish", cm: 12 },
      { id: "goldfish", cm: 35 },
      { id: "goldfish", cm: 20 },
      { id: "goldfish", cm: 21 },
      { id: "goldfish", cm: 22 },
    ],
    cats: {
      ginger: { points: 8, gifts: ["twig", "feather"] },
      grey: { points: 11, gifts: ["shell", "marble"] },
      tuxedo: { points: 0, gifts: [] },
    },
  });

  const nonIntPoints = parseKeep(
    JSON.stringify({
      v: 1,
      cats: { ginger: { points: 5.5, gifts: ["twig"] } },
    }),
  );
  assert.deepEqual(nonIntPoints.cats.ginger, { points: 0, gifts: [] });
});

test("fishKeep: 2,000 random steps preserve size limits and JSON round trip", () => {
  const rand = mulberry32(20261226);
  let k = NEW_KEEP;
  for (let step = 0; step < 2000; step++) {
    const op = Math.floor(rand() * 4);
    if (op === 0) {
      const def = FISH[Math.floor(rand() * FISH.length)];
      const cm = def.cm[0] + Math.floor(rand() * (def.cm[1] - def.cm[0] + 1));
      const release = rand() < 0.7 ? Math.floor(rand() * 7) - 1 : undefined;
      k = keepFish(k, { id: def.id, cm }, release);
    } else if (op === 1) {
      const from = rand() < 0.5 ? "bucket" : "tank";
      const idx = Math.floor(rand() * 7) - 1;
      k = releaseFish(k, from, idx);
    } else if (op === 2) {
      const idx = Math.floor(rand() * 7) - 1;
      const release = rand() < 0.7 ? Math.floor(rand() * 7) - 1 : undefined;
      k = showFish(k, idx, release);
    } else {
      const cat = CATS[Math.floor(rand() * CATS.length)];
      const idx = Math.floor(rand() * 7) - 1;
      k = feedCat(k, cat, idx, rand).keep;
    }
    assert.ok(k.bucket.length <= BUCKET_MAX);
    assert.ok(k.tank.length <= TANK_MAX);
    assert.deepEqual(parseKeep(keepValue(k)), k);
  }
});

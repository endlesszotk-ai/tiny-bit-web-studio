import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Dir8 } from "../../town/freeMove.ts";
import { NEW_FISH_BOOK } from "../../town/games/fishing/fish.ts";
import { handLanternAt } from "../../town/handLantern.ts";
import { STAMP_PLACES } from "../../town/stampBook.ts";
import { HERO_CHOICES } from "../../town/townCast.ts";
import { bestStars, hasRareFish, nicknameOf, partnerKnown } from "../../town/wanted.ts";

test("nicknameOf follows priority order for every pair and defaults to sneak", () => {
  const none = { catFriend: false, rareFish: false, bugStars: 0, stamps: 0 };
  assert.equal(nicknameOf(none), "sneak");
  assert.equal(nicknameOf({ ...none, stamps: STAMP_PLACES.length - 1 }), "sneak");
  assert.equal(nicknameOf({ ...none, stamps: STAMP_PLACES.length }), "boss");
  assert.equal(nicknameOf({ ...none, bugStars: 2 }), "sneak");
  assert.equal(nicknameOf({ ...none, bugStars: 3, stamps: STAMP_PLACES.length }), "hunter");
  assert.equal(nicknameOf({ ...none, rareFish: true, bugStars: 3, stamps: STAMP_PLACES.length }), "angler");
  assert.equal(
    nicknameOf({ catFriend: true, rareFish: true, bugStars: 3, stamps: STAMP_PLACES.length }),
    "feeder",
  );
  // Pair checks
  assert.equal(nicknameOf({ ...none, catFriend: true, rareFish: true }), "feeder");
  assert.equal(nicknameOf({ ...none, catFriend: true, bugStars: 3 }), "feeder");
  assert.equal(nicknameOf({ ...none, catFriend: true, stamps: STAMP_PLACES.length }), "feeder");
  assert.equal(nicknameOf({ ...none, rareFish: true, bugStars: 3 }), "angler");
  assert.equal(nicknameOf({ ...none, rareFish: true, stamps: STAMP_PLACES.length }), "angler");
  assert.equal(nicknameOf({ ...none, bugStars: 3, stamps: STAMP_PLACES.length }), "hunter");
});

test("hasRareFish checks tier >= 3 entries in FishBook.best", () => {
  assert.equal(hasRareFish(NEW_FISH_BOOK), false);
  assert.equal(hasRareFish({ ...NEW_FISH_BOOK, best: { minnow: 5, catfish: 40 } }), false);
  assert.equal(hasRareFish({ ...NEW_FISH_BOOK, best: { goldfish: 20 } }), true);
  assert.equal(hasRareFish({ ...NEW_FISH_BOOK, best: { moondragon: 100 } }), true);
});

test("bestStars returns highest recorded star count or 0", () => {
  assert.equal(bestStars({}), 0);
  assert.equal(bestStars({ warrior: { seconds: 50, stars: 1 }, mage: { seconds: 35, stars: 2 } }), 2);
  assert.equal(bestStars({ cat: { seconds: 25, stars: 3 } }), 3);
});

test("partnerKnown requires revealed and a non-cat hero", () => {
  const catIdx = HERO_CHOICES.findIndex((h) => h.lockedUntilLit);
  assert.ok(catIdx >= 0);
  assert.equal(partnerKnown(false, 0), false);
  assert.equal(partnerKnown(true, 0), true);
  assert.equal(partnerKnown(false, catIdx), false);
  assert.equal(partnerKnown(true, catIdx), false);
  assert.equal(partnerKnown(true, 99), false);
});

test("handLanternAt handles all 8 directions with behind true only when facing up", () => {
  const dirs: readonly Dir8[] = [
    "down",
    "down-right",
    "right",
    "up-right",
    "up",
    "up-left",
    "left",
    "down-left",
  ];
  for (const dir of dirs) {
    const a = handLanternAt(100, 200, dir, 0);
    const b = handLanternAt(100, 200, dir, 1);
    assert.equal(b.x, a.x);
    assert.equal(b.y, a.y + 1);
    const expectBehind = dir === "up" || dir === "up-left" || dir === "up-right";
    assert.equal(a.behind, expectBehind, `dir=${dir} behind`);
  }
  // Viewer's right when facing down, front side when facing left/right.
  assert.ok(handLanternAt(100, 200, "down", 0).x > 108);
  assert.ok(handLanternAt(100, 200, "right", 0).x > 108);
  assert.ok(handLanternAt(100, 200, "left", 0).x < 108);
});

test("TownScene wires RewardReveal, markRevealed, and partnerKnown", () => {
  const src = readFileSync(resolve(process.cwd(), "src/components/town/TownScene.tsx"), "utf8");
  assert.ok(src.includes("RewardReveal"));
  assert.ok(src.includes("markRevealed"));
  assert.ok(src.includes("partnerKnown"));
  assert.ok(src.includes("revealFailedRef.current = true"));
});

test("RewardReveal passes shown: step === 1 to useWantedPoster", () => {
  const src = readFileSync(resolve(process.cwd(), "src/components/town/RewardReveal.tsx"), "utf8");
  assert.ok(src.includes("shown: step === 1"));
});

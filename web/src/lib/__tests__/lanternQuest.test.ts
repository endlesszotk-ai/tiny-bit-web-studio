import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FISH_NEEDED,
  FLOWER_SPOTS,
  INVITE_SPOTS,
  NEW_QUEST,
  QUEST_IDS,
  QUEST_KEY,
  QUEST_VERSION,
  acceptQuest,
  canLight,
  finishQuest,
  landQuestFish,
  lightLanterns,
  markRevealed,
  nextInvite,
  parseQuest,
  pickFlower,
  questForReview,
  questStatus,
  questValue,
  setOutfit,
  takeInvite,
  type QuestId,
  type QuestSave,
} from "../../town/lanternQuest.ts";
import { GAME_IDS, GAMES } from "../../town/games/registry.ts";
import { STAMP_PLACES } from "../../town/stampBook.ts";

function completeQuest(q: QuestSave, id: QuestId): QuestSave {
  let s = acceptQuest(q, id);
  if (id === "flowers") {
    for (const spot of FLOWER_SPOTS) s = pickFlower(s, spot);
  } else if (id === "invites") {
    for (const spot of INVITE_SPOTS) s = takeInvite(s, spot);
  } else if (id === "fish") {
    for (let i = 0; i < FISH_NEEDED; i++) s = landQuestFish(s);
  }
  return finishQuest(s, id);
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) out.push([items[i], ...p]);
  }
  return out;
}

test("lantern quest: constants match the plan", () => {
  assert.equal(QUEST_KEY, "tinybit-town-lantern");
  assert.equal(QUEST_VERSION, 1);
  assert.deepEqual(QUEST_IDS, ["flowers", "invites", "fish"]);
  assert.deepEqual(FLOWER_SPOTS, ["west", "east", "south"]);
  assert.deepEqual(INVITE_SPOTS, ["bush", "crate", "bag"]);
  assert.equal(FISH_NEEDED, 3);
});

test("lantern quest: all 6 orders of accepting and finishing end in canLight", () => {
  const orders = permutations(QUEST_IDS);
  assert.equal(orders.length, 6);
  for (const order of orders) {
    let q = NEW_QUEST;
    for (const id of order) {
      assert.equal(canLight(q), false);
      q = completeQuest(q, id);
      assert.equal(questStatus(q, id), "done");
      assert.deepEqual(parseQuest(questValue(q)), q);
    }
    assert.equal(canLight(q), true);
    const lit = lightLanterns(q);
    assert.equal(lit.lit, true);
    assert.equal(canLight(lit), false);
    assert.deepEqual(parseQuest(questValue(lit)), lit);
    const dressed = setOutfit(lit, true);
    assert.equal(dressed.outfit, true);
    assert.deepEqual(parseQuest(questValue(dressed)), dressed);
  }
});

test("lantern quest: guards return the same object and reject invalid steps", () => {
  // Accepting twice changes nothing.
  const q1 = acceptQuest(NEW_QUEST, "flowers");
  assert.equal(acceptQuest(q1, "flowers"), q1);

  // Pick flower requires accepted and not done, once per spot.
  assert.equal(pickFlower(NEW_QUEST, "west"), NEW_QUEST);
  const f1 = pickFlower(q1, "west");
  assert.equal(pickFlower(f1, "west"), f1);
  const fDone = completeQuest(NEW_QUEST, "flowers");
  assert.equal(pickFlower(fDone, "west"), fDone);

  // Take invite requires accepted, not done, and strictly follows INVITE_SPOTS order.
  assert.equal(nextInvite(NEW_QUEST), null);
  assert.equal(takeInvite(NEW_QUEST, "bush"), NEW_QUEST);
  const i1 = acceptQuest(NEW_QUEST, "invites");
  assert.equal(nextInvite(i1), "bush");
  assert.equal(takeInvite(i1, "crate"), i1);
  assert.equal(takeInvite(i1, "bag"), i1);
  const i2 = takeInvite(i1, "bush");
  assert.equal(nextInvite(i2), "crate");
  assert.equal(takeInvite(i2, "bush"), i2);
  assert.equal(takeInvite(i2, "bag"), i2);
  const i3 = takeInvite(i2, "crate");
  assert.equal(nextInvite(i3), "bag");
  assert.equal(takeInvite(i3, "crate"), i3);
  const i4 = takeInvite(i3, "bag");
  assert.equal(nextInvite(i4), null);
  assert.equal(questStatus(i4, "invites"), "ready");
  const iDone = finishQuest(i4, "invites");
  assert.equal(nextInvite(iDone), null);
  assert.equal(takeInvite(iDone, "bush"), iDone);

  // Land fish requires accepted, not done, and caps at FISH_NEEDED.
  assert.equal(landQuestFish(NEW_QUEST), NEW_QUEST);
  let fishQ = acceptQuest(NEW_QUEST, "fish");
  for (let i = 0; i < FISH_NEEDED; i++) fishQ = landQuestFish(fishQ);
  assert.equal(fishQ.fish, FISH_NEEDED);
  assert.equal(landQuestFish(fishQ), fishQ);
  const fishDone = finishQuest(fishQ, "fish");
  assert.equal(landQuestFish(fishDone), fishDone);

  // Finish requires ready status.
  assert.equal(finishQuest(NEW_QUEST, "flowers"), NEW_QUEST);
  assert.equal(finishQuest(q1, "flowers"), q1);
  assert.equal(finishQuest(fDone, "flowers"), fDone);

  // Lighting and outfit require all done / lit.
  assert.equal(lightLanterns(NEW_QUEST), NEW_QUEST);
  assert.equal(setOutfit(NEW_QUEST, true), NEW_QUEST);
  let allDone = NEW_QUEST;
  for (const id of QUEST_IDS) allDone = completeQuest(allDone, id);
  assert.equal(setOutfit(allDone, true), allDone);
  const lit = lightLanterns(allDone);
  assert.equal(lightLanterns(lit), lit);
  assert.equal(setOutfit(lit, false), lit);
  const on = setOutfit(lit, true);
  assert.equal(setOutfit(on, true), on);
  assert.equal(setOutfit(on, false).outfit, false);
});

test("lantern quest: old saves migrate cleanly without breaking lit/outfit/revealed", () => {
  // 1. Old save with all 5 quests done and lit/outfit/revealed stays lit/outfit/revealed.
  const oldFull = parseQuest(
    JSON.stringify({
      v: 1,
      accepted: ["flowers", "notice", "song", "invites", "fish"],
      done: ["flowers", "notice", "song", "invites", "fish"],
      flowers: ["west", "east", "south"],
      invites: ["shop", "career", "jai"],
      fish: 3,
      lit: true,
      outfit: true,
      revealed: true,
    }),
  );
  assert.deepEqual(oldFull.done, ["flowers", "invites", "fish"]);
  assert.equal(oldFull.lit, true);
  assert.equal(oldFull.outfit, true);
  assert.equal(oldFull.revealed, true);

  // 2. Old done containing notice/song filters them out.
  const onlyRemoved = parseQuest(
    JSON.stringify({
      v: 1,
      accepted: ["notice", "song"],
      done: ["notice", "song"],
      flowers: [],
      invites: [],
      fish: 0,
      lit: false,
      outfit: false,
      revealed: false,
    }),
  );
  assert.deepEqual(onlyRemoved.accepted, []);
  assert.deepEqual(onlyRemoved.done, []);

  // 3. Old invites in progress (shop/career/jai) resets progress but stays accepted.
  const oldInvitesActive = parseQuest(
    JSON.stringify({
      v: 1,
      accepted: ["invites"],
      done: [],
      flowers: [],
      invites: ["shop", "career", "jai"],
      fish: 0,
      lit: false,
      outfit: false,
      revealed: false,
    }),
  );
  assert.deepEqual(oldInvitesActive.accepted, ["invites"]);
  assert.deepEqual(oldInvitesActive.done, []);
  assert.deepEqual(oldInvitesActive.invites, []);
  assert.equal(questStatus(oldInvitesActive, "invites"), "active");

  // 4. Old invites already done stays done.
  const oldInvitesDone = parseQuest(
    JSON.stringify({
      v: 1,
      accepted: ["invites"],
      done: ["invites"],
      flowers: [],
      invites: ["shop", "career", "jai"],
      fish: 0,
      lit: false,
      outfit: false,
      revealed: false,
    }),
  );
  assert.deepEqual(oldInvitesDone.done, ["invites"]);
  assert.equal(questStatus(oldInvitesDone, "invites"), "done");
});

test("lantern quest: broken saves and consistency cleanup", () => {
  const broken = [
    null,
    "",
    "{bad",
    "42",
    "[]",
    JSON.stringify({ ...NEW_QUEST, v: 2 }),
    JSON.stringify({ ...NEW_QUEST, v: "1" }),
  ];
  for (const raw of broken) assert.deepEqual(parseQuest(raw), NEW_QUEST);

  // Unknowns dropped, duplicates removed, lists ordered by constant, invites forced to prefix.
  const messy = parseQuest(
    JSON.stringify({
      v: 1,
      accepted: ["fish", "nope", "fish", "flowers"],
      done: ["song", "song", "bad"],
      flowers: ["south", "west", "north", "south"],
      invites: ["crate"],
      fish: 99,
      lit: true,
      outfit: true,
    }),
  );
  assert.deepEqual(messy, {
    v: 1,
    accepted: ["flowers", "fish"],
    done: [],
    flowers: ["west", "south"],
    invites: [],
    fish: FISH_NEEDED,
    lit: false,
    outfit: false,
    revealed: false,
  });

  // Invites must be a valid ordered prefix of ["bush", "crate", "bag"].
  assert.deepEqual(parseQuest(JSON.stringify({ v: 1, accepted: ["invites"], invites: ["crate"] })).invites, []);
  assert.deepEqual(parseQuest(JSON.stringify({ v: 1, accepted: ["invites"], invites: ["bush", "bag"] })).invites, ["bush"]);
  assert.deepEqual(parseQuest(JSON.stringify({ v: 1, accepted: ["invites"], invites: ["crate", "bush"] })).invites, ["bush", "crate"]);
  assert.deepEqual(parseQuest(JSON.stringify({ v: 1, accepted: ["invites"], invites: ["bush", "crate", "bag"] })).invites, ["bush", "crate", "bag"]);

  // Invalid fish values fall back to 0 or clamp to 0..FISH_NEEDED.
  assert.equal(parseQuest(JSON.stringify({ v: 1, accepted: ["fish"], fish: -3 })).fish, 0);
  assert.equal(parseQuest(JSON.stringify({ v: 1, accepted: ["fish"], fish: 1.5 })).fish, 0);
  assert.equal(parseQuest(JSON.stringify({ v: 1, accepted: ["fish"], fish: "2" })).fish, 0);
  assert.equal(parseQuest(JSON.stringify({ v: 1, accepted: ["fish"], fish: 2 })).fish, 2);

  // Outfit needs lit; lit needs all three done.
  assert.deepEqual(
    parseQuest(JSON.stringify({ v: 1, done: [...QUEST_IDS], lit: false, outfit: true })),
    {
      v: 1,
      accepted: [...QUEST_IDS],
      done: [...QUEST_IDS],
      flowers: [],
      invites: [],
      fish: 0,
      lit: false,
      outfit: false,
      revealed: false,
    },
  );
});

test("lantern quest: revealed handles old saves, fake saves, markRevealed, and questForReview", () => {
  let allDone = NEW_QUEST;
  for (const id of QUEST_IDS) allDone = completeQuest(allDone, id);

  // Old save without revealed parses as false.
  const oldLit = JSON.stringify({
    v: 1,
    accepted: [...QUEST_IDS],
    done: [...QUEST_IDS],
    flowers: [],
    invites: [],
    fish: 0,
    lit: true,
    outfit: true,
  });
  assert.equal(parseQuest(oldLit).revealed, false);

  // Revealed without lit is cleared.
  const fake = JSON.stringify({ ...allDone, lit: false, revealed: true });
  assert.equal(parseQuest(fake).revealed, false);

  // Valid lit + revealed stays true.
  const lit = lightLanterns(allDone);
  const rev = markRevealed(lit);
  assert.equal(rev.revealed, true);
  assert.equal(parseQuest(questValue(rev)).revealed, true);

  // Guards return the same object.
  assert.equal(markRevealed(NEW_QUEST), NEW_QUEST);
  assert.equal(markRevealed(allDone), allDone);
  assert.equal(markRevealed(rev), rev);

  // Review query "new" returns NEW_QUEST.
  assert.deepEqual(questForReview("?quest=new"), NEW_QUEST);

  // Review query "lit" starts with outfit false and revealed false.
  const reviewLit = questForReview("?quest=lit");
  assert.ok(reviewLit);
  assert.equal(reviewLit.lit, true);
  assert.equal(reviewLit.outfit, false);
  assert.equal(reviewLit.revealed, false);
});

test("fishing does not alter the 7 registry games or 8 town stamps", () => {
  assert.equal(GAME_IDS.length, 7);
  assert.equal(Object.keys(GAMES).length, 7);
  assert.equal((GAME_IDS as readonly string[]).includes("fishing"), false);
  assert.equal(STAMP_PLACES.length, 8);
});

test("Festival renders the scene only after the opening", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../components/town/Festival.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("openingDone && scene("), "scene must be gated on openingDone");
});

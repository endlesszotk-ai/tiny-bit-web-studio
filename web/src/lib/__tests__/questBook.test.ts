import assert from "node:assert/strict";
import { test } from "node:test";
import { questCopy } from "../../data/lanternQuest.ts";
import {
  NEW_QUEST,
  QUEST_IDS,
  acceptQuest,
  finishQuest,
  landQuestFish,
  lightLanterns,
  pickFlower,
  takeInvite,
} from "../../town/lanternQuest.ts";
import { questBookReadyBanner, questBookRows } from "../../town/questBook.ts";
import { FLOWER_AT } from "../../town/questTalk.ts";
import { PAW_ANCHORS } from "../../town/townAnchors.ts";

test("questBookRows: empty quest save shows all three rows as ???", () => {
  const rows = questBookRows(NEW_QUEST);
  assert.equal(rows.length, QUEST_IDS.length);
  assert.equal(rows.length, 3);
  for (const row of rows) {
    assert.equal(row.known, false);
    assert.equal(row.status, "new");
    assert.equal(row.title, "???");
    assert.equal(row.step, "");
    assert.equal(row.done, 0);
    assert.equal(row.total, 0);
    assert.equal(row.goal, null);
  }
});

test("questBookRows: accepted quests come before ??? regardless of id order", () => {
  let q = acceptQuest(NEW_QUEST, "invites");
  q = acceptQuest(q, "fish");
  const rows = questBookRows(q);
  assert.deepEqual(
    rows.map((r) => (r.known ? r.id : "???")),
    ["invites", "fish", "???"],
  );
  assert.equal(rows[0].title, questCopy.ui.x6.invites);
  assert.equal(rows[1].title, questCopy.ui.x6.fish);
  assert.equal(rows[2].title, "???");
  assert.equal(rows[2].goal, null);
});

test("questBookRows: flowers progress, turn-in and done copy", () => {
  let q = acceptQuest(NEW_QUEST, "flowers");
  let row = questBookRows(q)[0];
  assert.equal(row.status, "active");
  assert.equal(row.title, questCopy.ui.x6.flowers);
  assert.equal(row.step, questCopy.ui.x7.flowers);
  assert.equal(row.done, 0);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "tile", at: FLOWER_AT.west });

  q = pickFlower(q, "west");
  row = questBookRows(q)[0];
  assert.equal(row.done, 1);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "tile", at: FLOWER_AT.east });

  q = pickFlower(pickFlower(q, "east"), "south");
  row = questBookRows(q)[0];
  assert.equal(row.status, "ready");
  assert.equal(row.step, questCopy.ui.x8.turnIn("ยายซิ่ง"));
  assert.equal(row.done, 3);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "folk", who: "mali" });

  q = finishQuest(q, "flowers");
  row = questBookRows(q)[0];
  assert.equal(row.status, "done");
  assert.equal(row.step, questCopy.ui.x8.done);
  assert.equal(row.goal, null);
});

test("questBookRows: invites and fish states", () => {
  let inv = acceptQuest(NEW_QUEST, "invites");
  let row = questBookRows(inv)[0];
  assert.equal(row.step, questCopy.ui.x7.invites);
  assert.equal(row.done, 0);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "tile", at: PAW_ANCHORS.bush });

  inv = takeInvite(inv, "bush");
  row = questBookRows(inv)[0];
  assert.equal(row.done, 1);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "tile", at: PAW_ANCHORS.crate });

  inv = takeInvite(inv, "crate");
  row = questBookRows(inv)[0];
  assert.equal(row.done, 2);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "tile", at: PAW_ANCHORS.bag });

  inv = takeInvite(inv, "bag");
  row = questBookRows(inv)[0];
  assert.equal(row.status, "ready");
  assert.equal(row.step, questCopy.ui.x8.turnIn("น้องหลง"));
  assert.equal(row.done, 3);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "folk", who: "song" });

  let fish = acceptQuest(NEW_QUEST, "fish");
  row = questBookRows(fish)[0];
  assert.equal(row.step, questCopy.ui.x7.fish);
  assert.equal(row.done, 0);
  assert.equal(row.total, 3);
  assert.deepEqual(row.goal, { kind: "folk", who: "bueng" });

  fish = landQuestFish(landQuestFish(landQuestFish(fish)));
  row = questBookRows(fish)[0];
  assert.equal(row.status, "ready");
  assert.equal(row.step, questCopy.ui.x8.turnIn("ลุงแห้ว"));
  assert.equal(row.done, 3);
  assert.equal(row.total, 3);
});

test("questBookReadyBanner: shows only when all three quests are done and not yet lit", () => {
  assert.equal(questBookReadyBanner(NEW_QUEST), null);
  let q = NEW_QUEST;
  for (const id of QUEST_IDS) q = acceptQuest(q, id);
  for (const s of ["west", "east", "south"] as const) q = pickFlower(q, s);
  for (const s of ["bush", "crate", "bag"] as const) q = takeInvite(q, s);
  for (let i = 0; i < 3; i += 1) q = landQuestFish(q);
  for (const id of QUEST_IDS) q = finishQuest(q, id);

  assert.deepEqual(questBookReadyBanner(q), {
    text: questCopy.ui.x8.allDone,
    goal: { kind: "folk", who: "mali" },
  });
  assert.equal(questBookReadyBanner(lightLanterns(q)), null);
});

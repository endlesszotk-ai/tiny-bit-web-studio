import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { projects } from "../../data/portfolio.ts";
import { QUEST_TOPICS, briefTopicOptions, projectBriefTopic, questBriefTopic } from "../briefTopics.ts";

const titles = projects.map((project) => project.title);

test("questBriefTopic keeps the reference topic without add-ons", () => {
  assert.equal(questBriefTopic("business-site", []), QUEST_TOPICS["business-site"]);
  assert.equal(questBriefTopic("one-page", []), "One-page Website (อ้างอิงเริ่มต้น 2,500 บาท)");
});

test("questBriefTopic lists add-ons and drops the price", () => {
  assert.equal(
    questBriefTopic("business-site", ["ระบบสมาชิก / Login", "ระบบชำระเงิน"]),
    "Business Website + ระบบสมาชิก / Login, ระบบชำระเงิน (ต้องประเมินเพิ่มเติม)",
  );
  for (const scope of ["one-page", "business-site", "custom-system"] as const) {
    assert.ok(!questBriefTopic(scope, ["ระบบชำระเงิน"]).includes("บาท"));
  }
});

test("projectBriefTopic prefixes the project title", () => {
  assert.equal(projectBriefTopic("Kradok POS"), "งานลักษณะเดียวกับ Kradok POS");
});

test("every project topic is in the options exactly once", () => {
  const options = briefTopicOptions(QUEST_TOPICS["business-site"], titles);
  for (const title of titles) {
    assert.equal(options.filter((option) => option === projectBriefTopic(title)).length, 1);
  }
  assert.equal(new Set(options).size, options.length);
});

test("an unlisted current topic is put first", () => {
  const current = questBriefTopic("one-page", ["ระบบชำระเงิน"]);
  const options = briefTopicOptions(current, titles);
  assert.equal(options[0], current);
  assert.equal(options.length, briefTopicOptions(QUEST_TOPICS["one-page"], titles).length + 1);
});

test("the brief modal resets the copied state on close", () => {
  const source = readFileSync(new URL("../../components/PortfolioModals.tsx", import.meta.url), "utf8");
  assert.match(source, /useCallback\(\s*\(\)\s*=>\s*\{\s*setCopyStatus\("idle"\);\s*onClose\(\);/);
});

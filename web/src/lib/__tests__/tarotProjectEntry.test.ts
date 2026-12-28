import assert from "node:assert/strict";
import test from "node:test";
import { projects } from "../../data/portfolio.ts";
import { TAROT_PRIVACY_NOTE } from "../tarot/tarotUi.ts";

const tarot = projects.find((p) => p.id === "tarot-tent");

test("tarot tent: sits directly before portfolio-site and links to /tarot", () => {
  assert.ok(tarot);
  const tarotIndex = projects.findIndex((p) => p.id === "tarot-tent");
  const siteIndex = projects.findIndex((p) => p.id === "portfolio-site");
  assert.equal(tarotIndex, siteIndex - 1);
  assert.equal(projects.at(-1)?.id, "portfolio-site");
  assert.equal(tarot.demoPath, "/tarot");
  assert.ok(tarot.statusType.startsWith("Demo"));
  assert.equal(tarot.realUse, undefined);
});

test("tarot tent: all qaMetrics values are null and unmeasured", () => {
  assert.ok(tarot);
  for (const metric of tarot.qaMetrics.lighthouse) {
    assert.equal(metric.score, null);
    assert.equal(metric.status, "not-measured");
  }
  assert.equal(tarot.qaMetrics.testCoverage.value, null);
  assert.equal(tarot.qaMetrics.testCoverage.status, "not-measured");
  assert.equal(tarot.qaMetrics.testSuite.passed, null);
  assert.equal(tarot.qaMetrics.testSuite.total, null);
  assert.equal(tarot.qaMetrics.testSuite.status, "not-verified");
});

test("tarot tent: copy contains no banned deck trademark terms or house-style violations", () => {
  assert.ok(tarot);
  const allCopy = JSON.stringify(tarot);
  assert.doesNotMatch(allCopy, /Rider-Waite|ไรเดอร์/i);
  assert.doesNotMatch(allCopy, /ค่ะ|!/);
});

test("tarot privacy note names Google", () => {
  assert.match(TAROT_PRIVACY_NOTE, /Google/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { REPO_URL, qaSnapshotCards } from "../../data/qaSnapshot.ts";

test("qaSnapshot has the four expected cards in order", () => {
  assert.equal(qaSnapshotCards.length, 4);
  assert.deepEqual(
    qaSnapshotCards.map((card) => card.id),
    ["performance", "qa", "security", "workflow"],
  );
});

test("every metric has a non-empty value and label", () => {
  for (const card of qaSnapshotCards) {
    assert.ok(card.metrics.length > 0, `${card.id} has metrics`);
    for (const metric of card.metrics) {
      assert.ok(metric.value.trim().length > 0, `${card.id} metric value is non-empty`);
      assert.ok(metric.label.trim().length > 0, `${card.id} metric label is non-empty`);
    }
  }
});

test("REPO_URL points to the public showcase repo", () => {
  assert.equal(REPO_URL, "https://github.com/endlesszotk-ai/tiny-bit-web-studio");
});

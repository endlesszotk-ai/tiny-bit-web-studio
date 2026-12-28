/**
 * Kradok POS demo: the real app's test `lib/pos/pos-ui.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ, and the two order-fingerprint tests are left out (request-hash.ts is server code, not copied).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { PublicOptionGroup, PublicProduct } from "../../demos/line-ordering/lib/catalog/types.ts";
import { addLine, buildLine, clampQuantity, estimateSubtotal, needsOptions, quickCashAmounts, selectionProblems, setLineQuantity, toOrderLines, toggleValue } from "../../demos/kradok-pos/lib/pos/cart.ts";
import { describePosFailure, queueText } from "../../demos/kradok-pos/lib/pos/labels.ts";

const value = (id: string, extra = 0) => ({ id, name: `v-${id}`, description: null, additional_price_satang: extra });
const group = (over: Partial<PublicOptionGroup> & { id: string }): PublicOptionGroup => ({
  name: `g-${over.id}`, description: null, is_required: false, min_selections: 0, max_selections: 1, values: [value("a"), value("b", 1000)], ...over,
});
const product = (groups: PublicOptionGroup[], base = 8000): PublicProduct => ({
  id: "p1", category_id: "c1", name: "Matcha", description: null, base_price_satang: base, image_path: null, is_orderable: true, option_groups: groups,
});

describe("POS cart helpers", () => {
  test("a product without choices is added with one tap", () => {
    assert.equal(needsOptions(product([])), false);
    assert.equal(needsOptions(product([group({ id: "g", values: [] })])), false);
    assert.equal(needsOptions(product([group({ id: "g" })])), true);
  });

  test("required single-choice group: none chosen is a problem, one is fine, a tap swaps", () => {
    const p = product([group({ id: "g", is_required: true })]);
    assert.ok(selectionProblems(p, {}).g);
    assert.deepEqual(selectionProblems(p, { g: ["a"] }), {});
    const g = p.option_groups[0];
    assert.deepEqual(toggleValue(g, ["a"], "b"), ["b"]);
    assert.deepEqual(toggleValue(g, ["b"], "b"), []);
  });

  test("multi-choice group stops at the maximum", () => {
    const g = group({ id: "m", max_selections: 2, values: [value("a"), value("b"), value("c")] });
    assert.deepEqual(toggleValue(g, ["a", "b"], "c"), ["a", "b"]);
    assert.deepEqual(toggleValue(g, ["a"], "c"), ["a", "c"]);
  });

  test("line estimate adds option prices and merges identical lines", () => {
    const p = product([group({ id: "g", is_required: true })]);
    const l1 = buildLine(p, { g: ["b"] }, "  less ice ", 2);
    assert.equal(l1.unitSatang, 9000);
    assert.equal(l1.note, "less ice");
    const merged = addLine([l1], buildLine(p, { g: ["b"] }, "less ice", 1));
    assert.equal(merged.length, 1);
    assert.equal(merged[0].quantity, 3);
    assert.equal(estimateSubtotal(merged), 27000);
    assert.equal(addLine(merged, buildLine(p, { g: ["a"] }, "", 1)).length, 2);
  });

  test("quantity is clamped and zero removes the line", () => {
    assert.equal(clampQuantity(99), 20);
    assert.equal(clampQuantity(Number.NaN), 1);
    const line = buildLine(product([]), {}, "", 1);
    assert.deepEqual(setLineQuantity([line], line.key, 0), []);
    assert.equal(setLineQuantity([line], line.key, 5)[0].quantity, 5);
  });

  test("order lines carry ids only, never a price", () => {
    const p = product([group({ id: "g", is_required: true })]);
    const out = toOrderLines([buildLine(p, { g: ["b"] }, "", 2)]);
    assert.deepEqual(out, [{ product_id: "p1", quantity: 2, options: [{ option_value_id: "b" }] }]);
    assert.ok(!JSON.stringify(out).includes("price"));
  });

  test("quick cash offers the exact amount and round notes above it", () => {
    assert.deepEqual(quickCashAmounts(8500), [8500, 10000, 50000, 100000].slice(0, 4).sort((a, b) => a - b));
    assert.deepEqual(quickCashAmounts(0), []);
    assert.ok(quickCashAmounts(8500).every((n) => n >= 8500));
  });
});

describe("POS labels and request fingerprint", () => {
  test("queue number is padded, missing shows a dash", () => {
    assert.equal(queueText(7), "007");
    assert.equal(queueText(null), "—");
  });

  test("known POS error codes have Thai text, unknown ones fall back", () => {
    assert.match(describePosFailure({ ok: false, status: 409, code: "SHIFT_REQUIRED", problems: [] }), /เปิดรอบการขาย/);
    assert.match(describePosFailure({ ok: false, status: 0, code: "NETWORK", problems: [] }), /เชื่อมต่อ/);
  });

});

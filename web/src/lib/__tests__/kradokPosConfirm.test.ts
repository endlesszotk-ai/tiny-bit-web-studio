/**
 * Kradok POS demo: the real app's test `components/admin/admin-confirm-core.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createConfirmController, REQUIRED_MESSAGE } from "../../demos/kradok-pos/components/admin/admin-confirm-core.ts";

const BASE = { title: "ยืนยัน", message: "ข้อความ" };

describe("admin confirm controller", () => {
  test("confirm resolves true and closes the request", async () => {
    const c = createConfirmController();
    const p = c.ask(BASE);
    assert.equal(c.getRequest()?.options.title, "ยืนยัน");
    assert.equal(c.submit(""), null);
    assert.deepEqual(await p, { confirmed: true, value: "" });
    assert.equal(c.getRequest(), null);
  });

  test("cancel (also used for Esc and tapping outside) resolves not confirmed", async () => {
    const c = createConfirmController();
    const p = c.ask(BASE);
    c.cancel();
    assert.deepEqual(await p, { confirmed: false, value: "" });
    assert.equal(c.getRequest(), null);
    c.cancel(); // harmless when nothing is open
  });

  test("a required field blocks submit with a message until filled, then returns the trimmed text", async () => {
    const c = createConfirmController();
    const p = c.ask({ ...BASE, input: { label: "เหตุผล", required: true } });
    assert.equal(c.submit("   "), REQUIRED_MESSAGE);
    assert.notEqual(c.getRequest(), null);
    assert.equal(c.submit("  สลิปไม่ชัด "), null);
    assert.deepEqual(await p, { confirmed: true, value: "สลิปไม่ชัด" });
  });

  test("an optional field may stay empty", async () => {
    const c = createConfirmController();
    const p = c.ask({ ...BASE, input: { label: "เหตุผล" } });
    assert.equal(c.submit(""), null);
    assert.deepEqual(await p, { confirmed: true, value: "" });
  });

  test("a custom validator rejects text and keeps the request open", async () => {
    const c = createConfirmController();
    const p = c.ask({ ...BASE, input: { label: "อ้างอิง", required: true, validate: (v) => (v.length < 4 ? "สั้นเกินไป" : null) } });
    assert.equal(c.submit("ab"), "สั้นเกินไป");
    assert.equal(c.submit("abcd"), null);
    assert.equal((await p).value, "abcd");
  });

  test("asking again cancels the previous question and notifies subscribers", async () => {
    const c = createConfirmController();
    let calls = 0;
    const off = c.subscribe(() => calls++);
    const first = c.ask(BASE);
    const second = c.ask({ ...BASE, title: "สอง" });
    assert.equal((await first).confirmed, false);
    assert.equal(c.getRequest()?.options.title, "สอง");
    c.submit("");
    assert.equal((await second).confirmed, true);
    off();
    c.ask(BASE);
    assert.ok(calls >= 3);
  });
});

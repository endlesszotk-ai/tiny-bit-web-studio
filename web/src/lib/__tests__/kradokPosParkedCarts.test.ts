/**
 * Kradok POS demo: the real app's test `lib/pos/parked-carts.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { PublicCatalog, PublicOptionGroup, PublicProduct } from "../../demos/line-ordering/lib/catalog/types.ts";
import { buildLine } from "../../demos/kradok-pos/lib/pos/cart.ts";
import {
  MAX_PARKED_CARTS,
  PARKED_CARTS_KEY,
  parkCart,
  parkedEstimate,
  readParkedCarts,
  removeParkedCart,
  restoreParkedLines,
} from "../../demos/kradok-pos/lib/pos/parked-carts.ts";

class MemoryStorage {
  data = new Map<string, string>();
  failWrites = false;
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error("quota");
    this.data.set(key, value);
  }
}

const value = (id: string, extra = 0) => ({ id, name: `v-${id}`, description: null, additional_price_satang: extra });
const group = (over: Partial<PublicOptionGroup> & { id: string }): PublicOptionGroup => ({
  name: `g-${over.id}`, description: null, is_required: false, min_selections: 0, max_selections: 1, values: [value("a"), value("b", 1000)], ...over,
});
const product = (id: string, groups: PublicOptionGroup[] = [], over: Partial<PublicProduct> = {}): PublicProduct => ({
  id, category_id: "c1", name: `Product ${id}`, description: null, base_price_satang: 5000, image_path: null, is_orderable: true, option_groups: groups, ...over,
});
const catalog = (products: PublicProduct[]): PublicCatalog => ({ categories: [], products }) as unknown as PublicCatalog;

const latte = product("p1", [group({ id: "g", is_required: true })]);
const water = product("p2");
const park = (storage: MemoryStorage | null, id: string, at: string, lines = [buildLine(latte, { g: ["b"] }, "less ice", 2)]) =>
  parkCart(storage, { id, now: new Date(at), channelCode: "POS", channelName: "หน้าร้าน", serviceMode: "TAKEAWAY", lines });

describe("parked carts (device only)", () => {
  test("park, read newest first, and remove", () => {
    const s = new MemoryStorage();
    assert.equal(park(s, "a", "2026-12-12T03:00:00Z").ok, true);
    assert.equal(park(s, "b", "2026-12-12T04:00:00Z").ok, true);
    const carts = readParkedCarts(s);
    assert.deepEqual(carts.map((c) => c.id), ["b", "a"]);
    assert.equal(carts[0].service_mode, "TAKEAWAY");
    assert.equal(parkedEstimate(carts[0]), 12000);
    assert.deepEqual(removeParkedCart(s, "b").map((c) => c.id), ["a"]);
    assert.deepEqual(readParkedCarts(s).map((c) => c.id), ["a"]);
  });

  test("stores only menu data: product, options, quantity, note, channel, service mode", () => {
    const s = new MemoryStorage();
    park(s, "a", "2026-12-12T03:00:00Z");
    const raw = JSON.parse(s.getItem(PARKED_CARTS_KEY) ?? "[]");
    assert.deepEqual(Object.keys(raw[0]).sort(), ["channel_code", "channel_name", "id", "lines", "parked_at", "service_mode"]);
    assert.deepEqual(Object.keys(raw[0].lines[0]).sort(), ["name", "note", "optionLabels", "optionValueIds", "productId", "quantity", "unitSatang"]);
  });

  test("keeps an unanswered send's key with the parked bill (a random id only), drops a malformed one", () => {
    const s = new MemoryStorage();
    const key = "0f6c2d0e-4b1a-4c6e-9a51-2f7d3b8e9c10";
    const result = parkCart(s, { id: "k", now: new Date("2026-12-12T03:00:00Z"), channelCode: "POS", channelName: "หน้าร้าน", serviceMode: "TAKEAWAY", lines: [buildLine(water, {}, "", 1)], pending: { key, by: "staff-1", at: "2026-12-12T02:59:00.000Z" } });
    assert.equal(result.ok, true);
    assert.equal(readParkedCarts(s)[0].pending_key, key);
    assert.equal(readParkedCarts(s)[0].pending_by, "staff-1");
    assert.equal(readParkedCarts(s)[0].pending_at, "2026-12-12T02:59:00.000Z");
    const raw = JSON.parse(s.getItem(PARKED_CARTS_KEY) ?? "[]");
    assert.deepEqual(Object.keys(raw[0]).sort(), ["channel_code", "channel_name", "id", "lines", "parked_at", "pending_at", "pending_by", "pending_key", "service_mode"]);
    raw[0].pending_by = "not an id; drop table";
    raw[0].pending_at = "yesterday-ish";
    s.setItem(PARKED_CARTS_KEY, JSON.stringify(raw));
    assert.equal(readParkedCarts(s)[0].pending_key, key, "a bad sender or time drops only that field");
    assert.equal(readParkedCarts(s)[0].pending_by, undefined);
    assert.equal(readParkedCarts(s)[0].pending_at, undefined);
    raw[0].pending_by = "staff-1";
    raw[0].pending_key = "bad key with spaces";
    s.setItem(PARKED_CARTS_KEY, JSON.stringify(raw));
    assert.equal(readParkedCarts(s)[0].pending_key, undefined);
    assert.equal(readParkedCarts(s)[0].pending_by, undefined, "sender and time are kept only with a key");
    assert.equal(park(s, "n", "2026-12-12T04:00:00Z").ok, true);
    assert.equal(readParkedCarts(s)[0].pending_key, undefined, "no key unless a send got no answer");
  });

  test("refuses an empty cart, a full device and a storage failure", () => {
    const s = new MemoryStorage();
    assert.deepEqual(park(s, "x", "2026-12-12T03:00:00Z", []), { ok: false, reason: "EMPTY" });
    for (let i = 0; i < MAX_PARKED_CARTS; i += 1) assert.equal(park(s, `c${i}`, `2026-12-12T03:${String(i).padStart(2, "0")}:00Z`).ok, true);
    assert.deepEqual(park(s, "late", "2026-12-12T05:00:00Z"), { ok: false, reason: "FULL" });
    const broken = new MemoryStorage();
    broken.failWrites = true;
    assert.deepEqual(park(broken, "x", "2026-12-12T03:00:00Z"), { ok: false, reason: "STORAGE" });
    assert.deepEqual(park(null, "x", "2026-12-12T03:00:00Z"), { ok: false, reason: "STORAGE" });
  });

  test("skips broken or foreign entries and extra fields", () => {
    const s = new MemoryStorage();
    s.setItem(PARKED_CARTS_KEY, "not json");
    assert.deepEqual(readParkedCarts(s), []);
    s.setItem(
      PARKED_CARTS_KEY,
      JSON.stringify([
        { id: "ok", parked_at: "2026-12-12T03:00:00Z", channel_code: "POS", channel_name: "หน้าร้าน", service_mode: "DINE_IN", phone: "0812345678", lines: [{ productId: "p2", name: "Water", unitSatang: 5000, quantity: 1, optionValueIds: [], optionLabels: [], note: "" }] },
        { id: "bad-mode", parked_at: "2026-12-12T03:00:00Z", channel_code: "POS", channel_name: "x", service_mode: "DELIVERY", lines: [] },
        { id: "no-lines", parked_at: "2026-12-12T03:00:00Z", channel_code: "POS", channel_name: "x", service_mode: "DINE_IN", lines: [{ productId: 3 }] },
        null,
      ]),
    );
    const carts = readParkedCarts(s);
    assert.deepEqual(carts.map((c) => c.id), ["ok"]);
    assert.equal("phone" in carts[0], false);
    assert.deepEqual(readParkedCarts(null), []);
  });

  test("restoring rebuilds lines from the current menu and leaves out what can no longer be sold", () => {
    const s = new MemoryStorage();
    park(s, "a", "2026-12-12T03:00:00Z", [buildLine(latte, { g: ["b"] }, "less ice", 2), buildLine(water, {}, "", 1)]);
    const [cart] = readParkedCarts(s);
    // Price changed since parking: the current menu's estimate is used.
    const pricier = product("p1", [group({ id: "g", is_required: true, values: [value("a"), value("b", 2000)] })]);
    const restored = restoreParkedLines(catalog([pricier, water]), cart.lines);
    assert.equal(restored.dropped, 0);
    assert.equal(restored.lines[0].unitSatang, 7000);
    assert.equal(restored.lines[0].note, "less ice");
    assert.equal(restored.lines[0].quantity, 2);
    // Product removed, not orderable, or its option gone.
    assert.equal(restoreParkedLines(catalog([latte]), cart.lines).dropped, 1);
    assert.equal(restoreParkedLines(catalog([product("p1", [], { is_orderable: false }), water]), cart.lines).dropped, 1);
    const optionGone = product("p1", [group({ id: "g", is_required: true, values: [value("a")] })]);
    assert.deepEqual(restoreParkedLines(catalog([optionGone, water]), cart.lines).lines.map((l) => l.productId), ["p2"]);
  });
});

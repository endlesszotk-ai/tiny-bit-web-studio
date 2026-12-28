/**
 * Kradok POS demo: the real app's test `lib/pos/order-key.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { orderKeyFor, type PosOrderKey } from "../../demos/kradok-pos/lib/pos/order-key.ts";

let n = 0;
const makeKey = () => `key-${++n}`;

test("the same request body reuses the pending key (retry after a lost answer)", () => {
  const first = orderKeyFor(null, "hash-a", makeKey);
  const retry = orderKeyFor(first, "hash-a", makeKey);
  assert.equal(retry, first);
  assert.equal(retry.key, first.key);
});

test("an edited ticket gets a new key", () => {
  const first = orderKeyFor(null, "hash-a", makeKey);
  const edited = orderKeyFor(first, "hash-b", makeKey);
  assert.notEqual(edited.key, first.key);
  assert.equal(edited.hash, "hash-b");
});

test("the key kept on the ticket survives the sale screen being closed and opened again", () => {
  // The shell keeps the ticket (and its key) while the sale screen and its payment sheet are
  // unmounted; a new payment sheet reads the key back from the ticket.
  type Ticket = { orderKey: PosOrderKey | null };
  let ticket: Ticket = { orderKey: null };
  const sheet = () => ({
    send(hash: string) {
      const key = orderKeyFor(ticket.orderKey, hash, makeKey);
      ticket = { ...ticket, orderKey: key };
      return key.key;
    },
  });
  const sentFirst = sheet().send("hash-a"); // answer lost, staff leave for the queue
  const sentAgain = sheet().send("hash-a"); // a new sheet after coming back
  assert.equal(sentAgain, sentFirst);
});

test("a new key records when it was made; a reused key keeps its first time", () => {
  const first = orderKeyFor(null, "hash-t", makeKey, false, () => "2026-12-12T03:00:00.000Z");
  assert.equal(first.createdAt, "2026-12-12T03:00:00.000Z");
  const retry = orderKeyFor(first, "hash-other", makeKey, true, () => "2026-12-12T09:00:00.000Z");
  assert.equal(retry.createdAt, "2026-12-12T03:00:00.000Z", "after a lost answer the key and its time stay");
});

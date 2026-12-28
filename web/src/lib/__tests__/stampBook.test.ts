import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GIFTS, NAME_MAX, NEW_BOOK, STAMP_PLACES, cleanName, earnedPlaces, hasGift, parseBook, stampsForReview, toPress, townWeather,
} from "../../town/stampBook.ts";
import { GAMES } from "../../town/games/registry.ts";
import { TOWN_BUILDINGS } from "../../town/townMap.ts";

test("stamp book: eight places, every game's building among them, and Bug Hunt", () => {
  assert.equal(new Set(STAMP_PLACES).size, 8);
  for (const g of Object.values(GAMES)) assert.ok(STAMP_PLACES.includes(g.room), g.id);
  for (const p of STAMP_PLACES) assert.ok(p === "bughunt" || TOWN_BUILDINGS.some((b) => b.id === p), p);
  assert.deepEqual(GIFTS.map((g) => g.need), [3, 5, 8]);
  assert.ok(!hasGift(2, "cat") && hasGift(3, "cat") && !hasGift(7, "festival") && hasGift(8, "festival"));
});

test("stamp book: stamps earned before the book count, by building; any Bug Hunt win counts", () => {
  assert.deepEqual(earnedPlaces(null, null), []);
  assert.deepEqual(earnedPlaces('["library","inn","jai-house"]', null), ["inn", "library"]);
  assert.deepEqual(earnedPlaces("broken", '{"mage":{"seconds":61,"stars":1}}'), ["bughunt"]);
});

test("stamp book: a new stamp is pressed once", () => {
  assert.deepEqual(toPress(["inn", "post"], ["inn"]), ["post"]);
  assert.deepEqual(toPress(["inn"], parseBook(JSON.stringify({ ...NEW_BOOK, pressed: ["inn"] })).pressed), []);
});

test("stamp book: anything broken reads as a new book", () => {
  for (const raw of [null, "", "{", "7", "[]", '{"pressed":3,"season":"hot","time":1,"name":{}}']) assert.deepEqual(parseBook(raw), NEW_BOOK);
});

test("stamp book: a name is one line and Thai marks are not counted as letters", () => {
  assert.equal(cleanName("a\nb\u0007c"), "a b c");
  const thai = "ก็".repeat(NAME_MAX + 3);
  assert.equal(cleanName(thai), "ก็".repeat(NAME_MAX));
});

test("stamp book: the chosen season needs its gift; the review query wins", () => {
  const book = { ...NEW_BOOK, season: "spring", time: "night" } as const;
  const none = { season: null, time: null };
  const noon = new Date(2026, 6, 1, 12);
  assert.deepEqual(townWeather(none, book, 5, noon), { season: "spring", time: "night" });
  assert.deepEqual(townWeather(none, book, 4, noon), { season: "summer", time: "day" });
  assert.deepEqual(townWeather({ season: "winter", time: null }, book, 8, noon), { season: "winter", time: "night" });
});

test("stamp book: ?stamps=4 is for reviews", () => {
  assert.equal(stampsForReview("?stamps=4")?.length, 4);
  assert.equal(stampsForReview("?stamps=9"), null);
  assert.equal(stampsForReview(""), null);
});

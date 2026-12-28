/**
 * Jai's lessons under hands that press anything (PR #87's reviews: twice a step held the shop's
 * clock while nothing could be pressed). `SEEDS=2000 node --test <this file>` plays longer.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { LESSON as COFFEE } from "../../town/coffee/lesson.ts";
import * as coffee from "../../town/coffee/espresso.ts";
import { LESSON as DARKROOM } from "../../town/games/darkroom/lesson.ts";
import * as darkroom from "../../town/games/darkroom/logic.ts";
import type { DarkTarget } from "../../town/games/darkroom/renderer.ts";
import { LESSON as FISHING, type FishingTarget } from "../../town/games/fishing/lesson.ts";
import { NEW_FISH_BOOK } from "../../town/games/fishing/fish.ts";
import * as fishing from "../../town/games/fishing/logic.ts";
import { LESSON as FITSCREEN } from "../../town/games/fitscreen/lesson.ts";
import * as fit from "../../town/games/fitscreen/logic.ts";
import type { FitTarget } from "../../town/games/fitscreen/renderer.ts";
import { lessonAfter, type GuideStep } from "../../town/games/guide.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { LESSON as ORDERS } from "../../town/games/orders/lesson.ts";
import * as orders from "../../town/games/orders/logic.ts";
import { LESSON as POSTCARD } from "../../town/games/postcard/lesson.ts";
import * as postcard from "../../town/games/postcard/logic.ts";
import type { CardTarget } from "../../town/games/postcard/renderer.ts";
import type { StageRect } from "../../town/games/shell.ts";
import { CLIENTS, PARTS } from "../../town/games/shopfront/clients.ts";
import { LESSON as SHOPFRONT, type ShopTarget } from "../../town/games/shopfront/lesson.ts";
import * as shop from "../../town/games/shopfront/logic.ts";
import { playAtRandom, type Move, type Rand, type Table } from "./randomHand.ts";

const SEEDS = Number(process.env.SEEDS ?? 120);

/** What a visitor has had who comes to a later day: the opening, and any of the rest (some were skipped). */
function seenBy<S, T>(steps: readonly GuideStep<S, T>[], first: boolean, rand: Rand): string[] {
  if (first) return [];
  return steps.filter((s) => !s.when || s.opening || rand() < 0.4).map((s) => s.id);
}

/** Every step that can hold the clock must have come up, or the test proves nothing about it. */
function playAll<S, T>(name: string, table: Table<S, T>, deal: (level: number, rand: Rand) => S, levels: number, seconds: number, look?: (s: S) => void) {
  const held = new Set<string>();
  let [looks, presses] = [0, 0];
  for (let seed = 0; seed < SEEDS; seed += 1) {
    const rand = mulberry32(seed + 1000);
    const level = seed % levels;
    const played = playAtRandom(table, deal(level, rand), seenBy(table.steps, level === 0, rand), seed, seconds, look);
    for (const id of played.held) held.add(id);
    looks += played.looks;
    presses += played.presses;
  }
  const holding = table.steps.filter((s) => !s.runs).map((s) => s.id);
  assert.deepEqual(holding.filter((id) => !held.has(id)), [], `${name}: steps never met`);
  return `${SEEDS} rounds, ${presses} presses, ${looks} looks at a held clock`;
}

// ------------------------------------------------------------------ the shop

type Shop = shop.ShopState;
/** The part that is wrong for who comes next, as soon as they can be seen. */
const wrongPart = (s: Shop) => PARTS.find((p) => shop.isStale(s, p) && (s.up[p] === null || !["want", "hands"].includes(CLIENTS[s.client].kind) || (shop.nextToSee(s, p)?.x ?? -999) > -95));
const SHOP: Table<Shop, ShopTarget> = {
  steps: SHOPFRONT,
  tick: shop.tick,
  moves: [
    ...PARTS.map((part): Move<Shop> => (s) => shop.choosePart(s, part)),
    ...[0, 1, 2].map((i): Move<Shop> => (s, held) => (["dress", "open"].includes(s.phase) ? shop.hang(s, i, held) : s)),
    ...(["up", "down", "left", "right"] as const).map((dir): Move<Shop> => (s) => shop.step(s, dir)),
  ],
  main: (s, held, rand) => (s.phase !== "dress" && s.phase !== "open" ? shop.goOn(s, rand) : s.cursor === null ? shop.open(s) : shop.hangCursor(s, held)),
  right: (s, held, rand) => {
    if (s.phase !== "dress" && s.phase !== "open") return shop.goOn(s, rand);
    if (s.phase === "dress" && shop.isDressed(s)) return SHOP.main(s, held, rand);
    const part = s.phase === "dress" ? PARTS.find((p) => s.up[p] === null) : wrongPart(s);
    if (!part) return s;
    const at = shop.choosePart(s, part);
    return shop.hang(at, at.cards[part].indexOf(shop.rightCard(at, shop.nextToSee(at, part) ?? s.crowd[0], part)), held);
  },
  goesOn: { while: (s) => (s.phase === "open" ? `shop ${s.day}-${s.shop + 1}` : null), seconds: 90 },
};
const dealShop = (day: number, rand: Rand) => shop.newGame(rand, rand() < 0.2, day + 1);

test("the shop: six days at random, Jai never holds the clock over nothing", (t) => {
  t.diagnostic(playAll("shopfront", SHOP, dealShop, 6, 240));
});

// ------------------------------------------------------------------ the library

type Orders = orders.OrdersState;
const waiting = (s: Orders) => s.places.findIndex((_, i) => orders.waits(s, i));
const LIBRARY: Table<Orders, orders.Cursor> = {
  steps: ORDERS,
  tick: orders.tick,
  moves: [
    ...[0, 1, 2].flatMap((place) => [-1, 0, 1].map((item): Move<Orders> => (s, _, rand) => orders.press(s, place, item, rand))),
    ...(["up", "down", "left", "right"] as const).map((dir): Move<Orders> => (s) => orders.moveCursor(s, dir)),
    orders.askHint,
  ],
  main: (s, _, rand) => (s.phase === "result" ? orders.goOn(s, rand) : s.phase === "over" ? orders.switchOn(s) : orders.pressCursor(s, rand)),
  right: (s, _, rand) => {
    if (s.phase === "result") return orders.goOn(s, rand);
    if (s.phase === "over") return orders.switchOn(s);
    const place = waiting(s);
    return place < 0 ? s : orders.press(s, place, orders.wrongItems(s.places[place])[0] ?? -1, rand);
  },
  goesOn: { while: (s) => (s.phase === "rush" && !s.waiting ? "the rush" : s.phase === "switch" ? "the switch" : s.phase === "flow" ? `day ${s.day}` : null), seconds: 150 },
};

test("the library: the first orders and five days", (t) => {
  const deal = (day: number, rand: Rand): Orders => {
    const s = orders.newGame(rand, rand() < 0.2, day > 0);
    return day < 2 ? s : orders.goOn({ ...s, day: day - 1, phase: "result", verdict: "win" }, rand);
  };
  t.diagnostic(playAll("orders", LIBRARY, deal, 6, 150));
});

// ------------------------------------------------------------------ the guild

type Fit = fit.FitState;
const GUILD: Table<Fit, FitTarget> = {
  steps: FITSCREEN,
  tick: fit.tick,
  moves: [...fit.ROWS.map((_, row): Move<Fit> => (s) => (s.phase === "result" ? s : fit.hit(s, row))), (s) => fit.moveRow(s, -1), (s) => fit.moveRow(s, 1)],
  main: (s, held, rand) => (s.phase === "result" ? fit.start(fit.newRound(fit.nextLevel(s), rand, s.slow, fit.nextTempo(s))) : s.phase === "ready" && !held ? fit.start(s) : fit.hit(s, s.row)),
  right: (s, held, rand) => {
    if (s.phase === "result" || s.phase === "ready") return GUILD.main(s, held, rand);
    if (s.phase !== "run" || s.slam) return s;
    const row = fit.ROWS.findIndex((_, i) => fit.popupCovers(s, i) || (fit.catOn(s) !== i && fit.fitOf(i, s.shapes[i], fit.lineOf(s)) !== "exact"));
    return row < 0 ? s : fit.hit(s, row);
  },
  goesOn: { while: (s) => (s.phase === "land" || (s.phase === "run" && !s.waits) ? `${s.level}-${s.index}-${s.phase}` : null), seconds: 60 },
};

test("the guild: nine levels", (t) => {
  t.diagnostic(playAll("fitscreen", GUILD, (level, rand) => fit.newRound(level + 1, rand, rand() < 0.2), 9, 120));
});

// ------------------------------------------------------------------ the gallery

type Dark = darkroom.DarkroomState;
const GALLERY: Table<Dark, DarkTarget> = {
  steps: DARKROOM,
  tick: darkroom.tick,
  moves: [...[0, 1, 2].map((i): Move<Dark> => (s) => darkroom.choose(s, i)), darkroom.rock, darkroom.cancelHold],
  // The button is held and let go.
  main: (s, _, rand) => (s.lit ? darkroom.release(s) : darkroom.press(s, rand)),
  right: (s, _, rand) => {
    if (s.step === "strip" && s.pick !== s.ideal) return darkroom.choose(s, s.ideal);
    if (s.step === "expose" && s.lit) return darkroom.lightReady(s) ? darkroom.release(s) : s;
    if (s.step === "slide" || (s.step === "develop" && s.leak.phase !== "open" && !darkroom.developReady(s))) return darkroom.rock(s);
    return darkroom.press(s, rand);
  },
  goesOn: { while: (s) => (s.step === "slide" || s.step === "dark" ? s.step : null), seconds: 5 },
};

test("the gallery: the guided print and the next five", (t) => {
  t.diagnostic(playAll("darkroom", GALLERY, (level, rand) => darkroom.newDarkroom(6, rand, rand() < 0.2, darkroom.readWall(null), level), 6, 150));
});

// ------------------------------------------------------------------ the post office

type Card = postcard.PostcardState;
const newCard = (level: number, rand: Rand, before: Card | null = null) =>
  postcard.newPostcard({ spot: level % 5, time: "day", season: "winter", heroClass: "warrior" }, 0, rand, false, level, before);
const POST: Table<Card, CardTarget> = {
  steps: POSTCARD,
  // Jai steps into the first photo by himself, as in the window.
  tick: (s, dt, rand) => {
    const next = postcard.tick(s, dt, { x: Math.floor(rand() * 3) - 1, y: Math.floor(rand() * 3) - 1 }, rand);
    return postcard.cueDone(next) ? postcard.press(next, rand) : next;
  },
  moves: [
    (s, _, rand) => postcard.choosePhoto(s, Math.floor(rand() * 3)),
    (s, _, rand) => postcard.chooseStamp(s, Math.floor(rand() * 7)),
    postcard.pose,
    postcard.changeTime,
    postcard.changeSeason,
    (s, _, rand) => postcard.changeSpot(s, rand),
    (s) => (s.step === "write" ? { ...s, line: (s.line + 1) % 5, own: "" } : s),
  ],
  main: (s, _, rand) => (s.step === "result" ? newCard(s.level + 1, rand, s) : postcard.press(s, rand)),
  right: (s, held, rand) => POST.main(s, held, rand),
  goesOn: { while: (s) => (s.step === "shoot" && postcard.filmLeft(s) === 0 ? "the last look" : s.slam !== null && s.step === "mark" ? "the postmark" : null), seconds: 5 },
};

test("the post office: the guided card and the next five", (t) => {
  t.diagnostic(playAll("postcard", POST, newCard, 6, 90));
});

// ------------------------------------------------------------------ the coffee shop

type Cup = coffee.CoffeeState;
const CAFE: Table<Cup, StageRect> = {
  steps: COFFEE,
  tick: coffee.tick,
  moves: [(s) => coffee.tap(s, "left"), (s) => coffee.tap(s, "right"), (s) => coffee.turnGrind(s, 1), (s) => coffee.turnGrind(s, -1), coffee.cancelHold],
  main: (s, _, rand) => (s.step === "result" ? (s.result?.verdict === "perfect" ? coffee.nextCup(s, rand) : coffee.newPuck(s, rand)) : s.holding ? coffee.release(s) : coffee.press(s)),
  right: (s, held, rand) => {
    if (s.step === "grind" && s.grind !== s.sweet) return coffee.turnGrind(s, Math.sign(s.sweet - s.grind));
    if (s.step === "spread" && coffee.unevenness(s.bed) > coffee.EVEN) return coffee.tap(s, s.bed.tilt > 0 ? "right" : "left");
    return CAFE.main(s, held, rand);
  },
  goesOn: { while: (s) => (s.step === "drip" || s.settle > 0 ? s.step : null), seconds: 20 },
};

test("the coffee shop: cup after cup", (t) => {
  t.diagnostic(playAll("coffee", CAFE, (_, rand) => coffee.newGame(rand, rand() < 0.2), 1, 120));
});

// ------------------------------------------------------------------ fishing

type Fish = fishing.FishingState;
const FISHING_TRIP = { season: "spring", time: "day", afterFestival: false } as const;
const FISHING_TABLE: Table<Fish, FishingTarget> = {
  steps: FISHING,
  tick: (s, dt) => fishing.step(s, dt),
  moves: [fishing.release, fishing.cancel],
  main: (s, _, rand) => (s.phase === "caught" || s.phase === "lost" ? fishing.resetCast(s) : s.holding ? fishing.release(s) : fishing.press(s, rand)),
  right: (s, _, rand) => {
    if (s.phase === "float") return s;
    if (s.phase === "reel" && s.mustRelease) return fishing.release(s);
    if (s.phase === "reel" && s.holding && fishing.isRedTension(s.tension)) return fishing.release(s);
    if (s.phase === "caught" || s.phase === "lost") return fishing.resetCast(s);
    return fishing.press(s, rand);
  },
  goesOn: { while: (s) => (s.phase === "float" ? "float" : null), seconds: 10 },
};

test("fishing: guided first catch never holds the clock over nothing", (t) => {
  t.diagnostic(playAll("fishing", FISHING_TABLE, (level) => fishing.newFishing(NEW_FISH_BOOK, FISHING_TRIP, { guided: level === 0 }), 2, 60));
});

// ------------------------------------------------------------------ what the reviewers found

/** A shop just opened, dressed for the one who waits; nothing of the lesson left but `id`. */
function opened(id: string, day: number, at: number, seed: number) {
  const rand = mulberry32(seed);
  let s = shop.newGame(rand, false, day);
  while (s.shop < at) s = shop.goOn({ ...s, phase: "cheer" }, rand);
  while (s.phase === "dress") s = SHOP.right(s, false, rand);
  return { s, seen: SHOPFRONT.map((step) => step.id).filter((other) => other !== id) };
}
const until = (s: Shop, there: (s: Shop) => boolean) => {
  for (let i = 0; i < 6000 && !there(s); i += 1) s = shop.tick(s, 1 / 30);
  assert.ok(there(s));
  return s;
};

/** The toy shop on day 1: the picture is changed for the second one, then the board goes wrong while they walk up. */
function comingDown() {
  const { s: open, seen } = opened("wantNext", 1, 1, 5);
  let s = until(open, (x) => x.walkers[0].leg === 2);
  s = shop.hang(s, s.cards.pic.indexOf(s.crowd[1].want));
  s = until(s, (x) => x.walkers[0].fate === "in");
  s = shop.choosePart(s, "btn");
  s = shop.hang(s, s.cards.btn.indexOf("queue"));
  return { s: until(s, (x) => x.redo), seen };
}

test("the shop's front comes down: Jai asks for no picture, the clock runs, and the shop starts again", () => {
  const { s, seen } = comingDown();
  assert.equal(s.client, "toys");
  assert.ok(shop.isStale(s, "pic") && !shop.cardsOut(s), "a picture is wrong, and no card can be hung");
  const lesson = lessonAfter(SHOPFRONT, { seen, now: null }, s);
  assert.equal(lesson.now, null);
  assert.equal(until(s, (x) => x.phase === "quiet").redo, true);
  // What was shown before the front came down leaves the screen too.
  const shown = lessonAfter(SHOPFRONT, { seen, now: { id: "wantNext", from: s } }, s);
  assert.deepEqual(shown, { seen, now: null });
});

test("these tests can fail: without either rule both cases get stuck", () => {
  const careless: Table<Shop, ShopTarget> = { ...SHOP, steps: SHOPFRONT.map((step) => (step.can ? { ...step, can: () => true } : step)) };
  const toys = comingDown();
  assert.throws(() => playAtRandom(careless, toys.s, toys.seen, 1, 5), /"wantNext" holds the clock/);
  playAtRandom(SHOP, toys.s, toys.seen, 1, 60);
  // Day 3, the first wind: the guard against a late tap counted on a clock that stood still.
  const cats = opened("wind", 3, 0, 1);
  const blown = until(cats.s, (x) => x.up.sign === null);
  const unheld = (move: Move<Shop>): Move<Shop> => (s, _, rand) => move(s, false, rand);
  const deaf: Table<Shop, ShopTarget> = { ...SHOP, moves: SHOP.moves.map(unheld), main: unheld(SHOP.main), right: unheld(SHOP.right) };
  assert.throws(() => playAtRandom(deaf, blown, cats.seen, 1, 5), /"wind" holds the clock/);
  playAtRandom(SHOP, blown, cats.seen, 1, 60);
});

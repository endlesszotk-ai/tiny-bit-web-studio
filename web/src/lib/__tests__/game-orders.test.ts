/** The library's mini-game: orders by hand, the crowd, and the system. */
import test from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../../town/games/kit.ts";
import { lessonAfter, type Lesson } from "../../town/games/guide.ts";
import { LESSON, taughtOrders } from "../../town/games/orders/lesson.ts";
import { FOOD, FOOD_COLORS, FOOD_H, FOOD_W } from "../../town/games/orders/food.ts";
import {
  DISHES,
  HEARTS,
  PLACES,
  TOO_MANY,
  dayPlan,
  goOn,
  handAt,
  moveCursor,
  newGame,
  press,
  pressCursor,
  skipGuide,
  switchOn,
  tick,
  totalOf,
  waits,
  wrongItems,
  type OrdersState,
} from "../../town/games/orders/logic.ts";
import { RANGES, customerRect, kitchenRect, layoutOf, leverRect, pairRect, wholePlace } from "../../town/games/orders/renderer.ts";
import { roomyStage } from "../../town/games/roomyStage.ts";
import { MIN_TAP } from "../../town/games/shell.ts";

const DT = 1 / 60;
const run = (s: OrdersState, seconds: number, rand: () => number) => {
  for (let t = 0; t < seconds; t += DT) s = tick(s, DT, rand);
  return s;
};
const until = (s: OrdersState, rand: () => number, is: (s: OrdersState) => boolean, most = 60) => {
  for (let t = 0; t < most && !is(s); t += DT) s = tick(s, DT, rand);
  assert.ok(is(s), `never came: ${s.phase} ${s.places.map((p) => p.step)}`);
  return s;
};
const stepIs = (place: number, step: string) => (s: OrdersState) => s.places[place].step === step;
const deal = (seed = 1, seen = false) => {
  const rand = mulberry32(seed);
  return { rand, s: newGame(rand, false, seen) };
};

/** One right press wherever something waits; `react` seconds between two presses. */
function playRight(s: OrdersState, rand: () => number, react: number, over: (s: OrdersState) => boolean, most = 300) {
  let next = react;
  for (let t = 0; t < most && !over(s); t += DT) {
    s = tick(s, DT, rand);
    if (t < next) continue;
    const place = [0, 1, 2].filter((i) => waits(s, i)).sort((a, b) => s.places[a].mood - s.places[b].mood)[0];
    if (place === undefined) continue;
    const p = s.places[place];
    s = press(s, place, p.step === "check" || p.step === "back" ? (wrongItems(p)[0] ?? -1) : -1, rand);
    next = t + react;
  }
  assert.ok(over(s), `did not end: ${s.phase}`);
  return s;
}
const atLever = (seed = 1) => {
  const { rand, s } = deal(seed, true);
  const over = playRight(s, rand, 0.7, (x) => x.phase === "over");
  // A tap that still meant a customer does not pull it.
  assert.equal(switchOn(over), over);
  return { rand, s: run(over, 1, rand) };
};

test("orders: the first two orders wait for ever and go receive, check, send, call", () => {
  const { rand, s: start } = deal();
  let s = run(start, 60, rand);
  assert.equal(s.places[1].step, "call");
  assert.deepEqual([s.queue, s.tally.gone], [0, 0]);
  s = until(press(s, 1, -1, rand), rand, stepIs(1, "check"));
  // The first slip has exactly one wrong picture, and is not sent with it.
  assert.deepEqual(wrongItems(s.places[1]), [0]);
  assert.equal(press(s, 1, -1, rand).places[1].step, "check");
  assert.ok(press(s, 1, -1, rand).hint);
  // The right picture gets a tick and changes nothing.
  assert.deepEqual(press(s, 1, 1, rand).places[1].slip, s.places[1].slip);
  assert.ok(press(s, 1, 1, rand).places[1].fine[1]);
  s = run(s, 60, rand);
  assert.equal(s.places[1].step, "check");
  s = press(s, 1, 0, rand);
  assert.deepEqual(s.places[1].slip, s.places[1].want);
  s = until(press(s, 1, -1, rand), rand, stepIs(1, "ready"));
  s = press(run(s, 60, rand), 1, -1, rand);
  assert.equal(s.hand.served, 1);
  // The second slip is right already.
  s = until(s, rand, (x) => x.taken === 2 && x.places[1].step === "call");
  s = until(press(s, 1, -1, rand), rand, stepIs(1, "check"));
  assert.deepEqual(wrongItems(s.places[1]), []);
  s = until(press(s, 1, -1, rand), rand, stepIs(1, "ready"));
  s = until(press(s, 1, -1, rand), rand, (x) => x.phase === "rush");
  // And the crowd too waits for the first press.
  s = run(s, 30, rand);
  assert.ok(s.waiting);
  assert.equal(s.tally.gone, 0);
  assert.equal(s.places.filter((p) => p.step === "call").length, 2);
  assert.equal(press(s, 0, -1, rand).waiting, false);
});

test("orders: skipping the lesson, or having had it, leads to the crowd", () => {
  const { s } = deal();
  assert.equal(skipGuide(s).phase, "rush");
  assert.ok(skipGuide(s).waiting);
  assert.equal(deal(1, true).s.phase, "rush");
  assert.equal(taughtOrders([]), false);
  assert.equal(taughtOrders(LESSON.filter((x) => !x.when).map((x) => x.id)), true);
});

test("orders: Jai's lesson names each step while it is the one to do", () => {
  const { rand, s: start } = deal();
  let lesson: Lesson<OrdersState> = lessonAfter(LESSON, { seen: [], now: null }, start);
  const said: string[] = [];
  let s = start;
  for (let t = 0; t < 40 && s.phase === "guide"; t += DT) {
    s = tick(s, DT, rand);
    lesson = lessonAfter(LESSON, lesson, s);
    const id = lesson.now?.id;
    if (id && said.at(-1) !== id) said.push(id);
    if (!waits(s, 1)) continue;
    s = press(s, 1, wrongItems(s.places[1])[0] ?? -1, rand);
    lesson = lessonAfter(LESSON, lesson, s);
  }
  assert.deepEqual(said, ["take", "fix", "send", "bell", "second", "right"]);
});

test("orders: while Jai holds the clock the slip he speaks of can always be mended", () => {
  const seen: Record<string, number> = {};
  for (let seed = 0; seed < 40; seed += 1) {
    const { rand, s: start } = deal(seed, true);
    let s = start;
    let lesson: Lesson<OrdersState> = { seen: LESSON.filter((x) => !x.when).map((x) => x.id), now: null };
    const now = () => LESSON.find((x) => x.id === lesson.now?.id) ?? null;
    let held = 0;
    let next = 0;
    for (let t = 0; t < 400 && s.day < 5; t += DT) {
      lesson = lessonAfter(LESSON, lesson, s);
      const step = now();
      if (step?.next) {
        lesson = { seen: [...lesson.seen, step.id], now: null };
        continue;
      }
      if (step && !step.runs) {
        // No time passes for the rules; only the player can end it.
        s = tick(s, 0, rand);
        // Of two wrong pictures the first is mended: no arrow is needed for the one left.
        const at = (step.at!(s) as { place: number; item: number } | null) ?? { place: [0, 1, 2].find((i) => waits(s, i))!, item: -1 };
        seen[step.id] = (seen[step.id] ?? 0) + 1;
        s = press(s, at.place, at.item >= 0 ? at.item : (wrongItems(s.places[at.place])[0] ?? -1), rand);
        assert.ok((held += 1) <= 4, `seed ${seed}: "${step.id}" does not let go`);
        continue;
      }
      held = 0;
      if (s.phase === "over") s = switchOn(s);
      if (s.phase === "result") s = goOn(s, rand);
      s = tick(s, DT, rand);
      if (t < next) continue;
      next = t + 0.6;
      const at = [0, 1, 2].find((i) => waits(s, i));
      if (at === undefined) continue;
      const wrong = wrongItems(s.places[at])[0] ?? -1;
      // By hand they send the first wrong slip as it is, so that it comes back.
      const careless = s.phase === "rush" && !lesson.seen.includes("back") && s.places[at].step === "check";
      s = press(s, at, careless ? -1 : wrong, rand);
    }
  }
  assert.ok(seen.back > 0 && seen.both > 0, JSON.stringify(seen));
});

test("orders: a slip sent wrong comes back to be mended, and costs only time", () => {
  const { rand, s: start } = deal(3, true);
  const wrongSlip = (x: OrdersState) => x.places.findIndex((p) => p.step === "check" && wrongItems(p).length > 0);
  let s: OrdersState = { ...start, waiting: false };
  while (wrongSlip(s) < 0) {
    const at = [0, 1, 2].find((i) => waits(s, i));
    s = tick(at === undefined ? s : press(s, at, -1, rand), DT, rand);
  }
  const at = wrongSlip(s);
  const { sent } = s.tally;
  s = press(s, at, -1, rand);
  assert.equal(s.places[at].step, "back");
  assert.equal(s.tally.sent, sent);
  // Whoever is quick mends it while the customer still shakes their head.
  const quick = press(s, at, wrongItems(s.places[at])[0], rand);
  assert.deepEqual([quick.places[at].step, wrongItems(quick.places[at])], ["check", []]);
  s = until(s, rand, stepIs(at, "check"));
  assert.ok(s.places[at].returned);
  // Not sent wrong a second time: the hand shows what to mend.
  assert.ok(press(s, at, -1, rand).hint);
  assert.equal(press(s, at, -1, rand).places[at].step, "check");
  s = press(s, at, wrongItems(s.places[at])[0], rand);
  assert.equal(s.places[at].returned, false);
});

test("orders: whoever plays, the crowd wins against hands within 40 s", () => {
  for (const react of [0.3, 0.8, 1.6]) {
    for (let seed = 0; seed < 20; seed += 1) {
      const { rand, s } = deal(seed, true);
      const end = playRight(s, rand, react, (x) => x.phase === "over");
      assert.ok(end.queue >= TOO_MANY, `${end.queue}`);
      assert.ok(end.hand.seconds >= 23 && end.hand.seconds <= 39, `${end.hand.seconds}`);
      assert.ok(end.hand.served >= 2);
    }
  }
});

test("orders: the lever waits; then the system runs alone until the first change of mind, which waits too", () => {
  const { rand, s: over } = atLever();
  let s = run(over, 30, rand);
  assert.equal(s.phase, "over");
  s = switchOn(s);
  s = until(s, rand, (x) => x.phase === "ask");
  assert.ok(s.system.served >= 5, `${s.system.served}`);
  const at = s.places.findIndex((p) => p.asks);
  s = run(s, 60, rand);
  assert.equal(s.phase, "ask");
  assert.equal(s.hearts, HEARTS);
  // Its customer or lamp only points; the picture mends it and it goes by itself.
  assert.ok(press(s, at, -1, rand).hint);
  assert.deepEqual(handAt(press(s, at, -1, rand)), { place: at, item: wrongItems(s.places[at])[0] });
  s = press(s, at, wrongItems(s.places[at])[0], rand);
  assert.equal(s.phase, "flow");
  assert.equal(s.places[at].step, "send");
});

test("orders: with the system a day is won, far faster than by hand, and the next one is harder", () => {
  for (let seed = 0; seed < 20; seed += 1) {
    const { rand, s: over } = atLever(seed);
    let s = playRight(switchOn(over), rand, 0.8, (x) => x.phase === "result");
    assert.equal(s.verdict, "win");
    assert.equal(s.queue, 0);
    const rate = (c: { served: number; seconds: number }) => c.served / c.seconds;
    assert.ok(rate(s.system) > 2.5 * rate(s.hand), `${rate(s.system)} ${rate(s.hand)}`);
    // Most orders never need the player.
    assert.ok(s.tally.asks < s.system.served / 2, `${s.tally.asks} of ${s.system.served}`);
    const total = totalOf(s);
    s = goOn(s, rand);
    assert.equal(s.day, 2);
    assert.equal(totalOf(s), total);
  }
  for (let day = 1; day < 12; day += 1) {
    const [now, next] = [dayPlan(day), dayPlan(day + 1)];
    assert.ok(next.askEvery <= now.askEvery && next.patience <= now.patience && next.crowd >= now.crowd);
  }
});

test("orders: changes of mind left alone lose the day, and everything starts again from the first order", () => {
  const { rand, s: over } = atLever(4);
  let s = until(switchOn(over), rand, (x) => x.phase === "ask");
  const at = s.places.findIndex((p) => p.asks);
  s = press(s, at, wrongItems(s.places[at])[0], rand);
  s = until(s, rand, (x) => x.phase === "result", 90);
  assert.equal(s.verdict, "lose");
  const again = goOn(s, rand);
  assert.deepEqual([again.phase, again.waiting, again.day, again.hearts, totalOf(again)], ["rush", true, 1, HEARTS, 0]);
});

test("orders: arrows reach every picture and place, the main key does what the frame shows", () => {
  const { rand, s: start } = deal();
  let s = pressCursor(start, rand);
  s = until(s, rand, stepIs(1, "check"));
  // Only a picture can be the answer here: any arrow gets there.
  for (const dir of ["up", "left"] as const) assert.deepEqual(moveCursor(s, dir).cursor, { place: 1, item: 0 });
  assert.deepEqual(moveCursor(s, "right").cursor, { place: 1, item: 1 });
  s = moveCursor(s, "up");
  assert.deepEqual(moveCursor(s, "right").cursor, { place: 1, item: 1 });
  assert.deepEqual(moveCursor(moveCursor(s, "right"), "right").cursor, { place: 1, item: 1 });
  s = pressCursor(s, rand);
  assert.deepEqual(s.cursor, { place: 1, item: -1 });
  assert.equal(pressCursor(s, rand).places[1].step, "send");
});

test("orders: a slip never shows food twice, and a wrong one differs from the order", () => {
  const { rand, s: start } = deal(9, true);
  let s: OrdersState = { ...start, waiting: false };
  for (let i = 0; i < 4000 && s.phase === "rush"; i += 1) {
    s = tick(s, DT, rand);
    for (const p of s.places) {
      if (p.step === "empty") continue;
      assert.equal(new Set(p.want).size, 2);
      assert.equal(new Set(p.slip).size, 2);
    }
  }
});

test("orders: everything to touch is 44 px and on the picture, from 320 px phones to desktops", () => {
  const boxes = [[344, 380], [374, 430], [304, 230], [430, 330], [1008, 420], [1264, 450]];
  for (const [w, h] of boxes) {
    for (const dpr of [1, 2, 3]) {
      const stage = roomyStage({ w, h }, dpr, RANGES);
      const { cx } = layoutOf(stage);
      const rects = [leverRect(stage), ...Array.from({ length: PLACES }, (_, i) => [pairRect(stage, i, 0), pairRect(stage, i, 1), customerRect(stage, i), kitchenRect(stage, i), wholePlace(stage, i)]).flat()];
      for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= stage.w && r.y + r.h <= stage.h, JSON.stringify([stage, r]));
      // Neighbouring pictures grow to 44 px without covering each other's middle.
      assert.ok(cx(1) - cx(0) >= 48);
      if (w >= 344 && dpr > 1) assert.ok(pairRect(stage, 0, 0).w * stage.css >= MIN_TAP, `${w} ${stage.css}`);
    }
  }
});

test("orders: food pictures are whole", () => {
  for (const dish of DISHES) {
    assert.equal(FOOD[dish].length, FOOD_H, dish);
    for (const row of FOOD[dish]) {
      assert.equal(row.length, FOOD_W, dish);
      for (const c of row) assert.ok(c === "." || FOOD_COLORS[c], `${dish} ${c}`);
    }
  }
});

test("orders: each day keeps its promise, and changes of mind move about", () => {
  const { rand, s: over } = atLever(2);
  let s = switchOn(over);
  for (const day of [1, 2, 3]) {
    const seen = { both: 0, again: 0, places: new Set<number>(), items: new Set<number>(), asks: 0 };
    let before = s;
    let next = 0;
    for (let t = 0; t < 90 && s.phase !== "result"; t += DT) {
      s = tick(s, DT, rand);
      s.places.forEach((p, i) => {
        if (!p.asks || before.places[i].asks) return;
        const wrong = wrongItems(p);
        seen.asks += 1;
        seen.places.add(i);
        wrong.forEach((w) => seen.items.add(w));
        if (wrong.length === 2) seen.both += 1;
        if (p.fickle) seen.again += 1;
      });
      const at = s.places.findIndex((_, i) => waits(s, i));
      if (at >= 0 && t >= next) {
        s = press(s, at, wrongItems(s.places[at])[0], rand);
        next = t + 0.6;
      }
      before = s;
    }
    assert.equal(s.verdict, "win", `day ${day}`);
    assert.deepEqual([seen.places.size, seen.items.size], [PLACES, 2]);
    assert.ok(seen.asks >= 9, `${seen.asks} on day ${day}`);
    assert.equal(seen.both > 0, day >= 2, `both on day ${day}`);
    assert.equal(seen.again > 0, day >= 3, `again on day ${day}`);
    s = goOn(s, rand);
  }
});

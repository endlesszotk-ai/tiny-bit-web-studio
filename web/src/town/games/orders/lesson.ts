/** Jai's guided first orders (docs/MINIGAMES_TEACHING.md), and one sentence for each new thing the first time it comes. */
import { ORDERS_GUIDE as SAY } from "../../../data/games/orders.ts";
import type { GuideStep } from "../guide.ts";
import { HEARTS, LEVER_COMES, waits, wrongItems, type Cursor, type OrdersState } from "./logic.ts";

/** The guide's customer always stands in the middle. */
const first = (s: OrdersState) => s.places[1];
const middle: Cursor = { place: 1, item: -1 };
/** The slip as a whole; its wrong picture only after a while, or when asked: finding it is the player's. */
const LOOK_SECONDS = 5;
const wrongPicture = (s: OrdersState, place: number): Cursor => {
  const wrong = wrongItems(s.places[place])[0];
  return { place, item: wrong !== undefined && (s.hint || s.idle > LOOK_SECONDS) ? wrong : -1 };
};
const asking = (s: OrdersState) => s.places.findIndex((p, i) => p.asks && waits(s, i));
const returned = (s: OrdersState) => s.places.findIndex((p) => p.returned && (p.step === "check" || p.step === "back"));
const twice = (s: OrdersState) => s.places.findIndex((p, i) => p.asks && waits(s, i) && wrongItems(p).length === 2);
const served = (s: OrdersState, from: OrdersState) => s.tally.served > from.tally.served;

export const LESSON: readonly GuideStep<OrdersState, Cursor>[] = [
  { id: "take", runs: true, say: SAY.take, keys: SAY.takeKeys, at: () => middle, done: (s) => s.tally.received > 0 },
  {
    id: "fix",
    runs: true,
    say: (s) => (first(s).fine.includes(true) ? SAY.fine : SAY.fix),
    keys: SAY.fixKeys,
    at: (s) => (first(s).step === "check" ? wrongPicture(s, 1) : null),
    done: (s) => s.tally.fixed > 0,
  },
  { id: "send", runs: true, say: SAY.send, at: () => middle, done: (s) => s.tally.sent > 0 },
  { id: "bell", runs: true, say: (s) => (first(s).step === "ready" ? SAY.bell : SAY.cooking), at: (s) => (first(s).step === "ready" ? middle : null), done: served },
  { id: "second", runs: true, say: (s) => (first(s).step === "call" ? SAY.second : SAY.smile), at: (s) => (first(s).step === "call" ? middle : null), done: (s, from) => s.tally.received > from.tally.received },
  { id: "right", runs: true, say: SAY.right, at: (s) => (first(s).step === "check" ? middle : null), done: (s, from) => s.tally.sent > from.tally.sent },
  { id: "crowd", when: (s) => s.phase === "rush" && s.waiting && waits(s, 0) && waits(s, 1), runs: true, say: SAY.crowd, done: (s) => !s.waiting },
  { id: "back", when: (s) => returned(s) >= 0, can: (s) => waits(s, returned(s)), say: SAY.back, keys: SAY.fixKeys, at: (s) => (returned(s) < 0 ? null : { place: returned(s), item: wrongItems(s.places[returned(s)])[0] ?? -1 }), done: (s, from) => s.tally.fixed > from.tally.fixed || returned(s) < 0 },
  { id: "lever", when: (s) => s.phase === "over" && s.at >= LEVER_COMES, runs: true, say: SAY.lever, at: () => middle, done: (s) => s.phase !== "over" },
  { id: "ask", when: (s) => s.phase === "ask", runs: true, say: SAY.ask, keys: SAY.fixKeys, at: (s) => (asking(s) < 0 ? null : wrongPicture(s, asking(s))), done: (s) => s.phase !== "ask" },
  { id: "gone", when: (s) => s.phase === "flow" && s.hearts < HEARTS, say: SAY.gone, next: SAY.goOn, done: () => false },
  { id: "both", when: (s) => s.phase === "flow" && twice(s) >= 0, can: (s) => asking(s) >= 0, say: SAY.both, at: (s) => (twice(s) < 0 ? null : { place: twice(s), item: -1 }), done: (s, from) => s.tally.fixed > from.tally.fixed + 1 || asking(s) < 0 },
];

/** Has this visitor had the first two orders? */
export const taughtOrders = (taught: readonly string[]): boolean => LESSON.filter((s) => !s.when).every((s) => taught.includes(s.id));

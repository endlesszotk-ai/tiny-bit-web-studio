/** Jai's guided first play: the shared rules (town/games/guide.ts) and what is remembered of it. */
import test from "node:test";
import assert from "node:assert/strict";
import { lessonAfter, lessonHolds, lessonKept, lessonNext, lessonSkip, stepNow, type GuideStep, type Lesson } from "../../town/games/guide.ts";
import { TAUGHT_KEY, parseTaught, taughtValue } from "../../town/townSave.ts";

interface Toy {
  taps: number;
  cat: boolean;
}
const can = () => true;
const STEPS: readonly GuideStep<Toy>[] = [
  { id: "tap", can, say: "แตะ", done: (s, from) => s.taps > from.taps },
  { id: "wall", say: "กำแพง", next: "พร้อม", done: () => false },
  { id: "cat", can, when: (s) => s.cat, say: "แมว", done: (s, from) => s.taps > from.taps },
];
const toy = (taps: number, cat = false): Toy => ({ taps, cat });
const fresh: Lesson<Toy> = { seen: [], now: null };

test("guide: a step ends when the player has done it, and only then comes the next", () => {
  let l = lessonAfter(STEPS, fresh, toy(3));
  assert.equal(stepNow(STEPS, l)?.id, "tap");
  assert.equal(lessonAfter(STEPS, l, toy(3)), l, "nothing done, nothing changes");
  l = lessonAfter(STEPS, l, toy(4));
  assert.deepEqual([l.seen, l.now?.id], [["tap"], "wall"]);
  l = lessonNext(STEPS, l, toy(4));
  assert.deepEqual([l.seen, l.now], [["tap", "wall"], null]);
  assert.equal(lessonNext(STEPS, l, toy(4)), l);
});

test("guide: a later thing waits for its moment, comes once, and never breaks into a running step", () => {
  let l = lessonAfter(STEPS, fresh, toy(0, true));
  assert.equal(l.now?.id, "tap");
  l = { seen: ["tap", "wall"], now: null };
  assert.equal(lessonAfter(STEPS, l, toy(1)), l);
  l = lessonAfter(STEPS, l, toy(1, true));
  assert.equal(l.now?.id, "cat");
  l = lessonAfter(STEPS, l, toy(2, true));
  assert.deepEqual(l, { seen: ["tap", "wall", "cat"], now: null });
  assert.equal(lessonAfter(STEPS, l, toy(3, true)), l);
});

test("guide: skipping ends the opening and the step on screen, not what comes in a later level", () => {
  const l = lessonSkip(STEPS, lessonAfter(STEPS, fresh, toy(0)));
  assert.deepEqual(l, { seen: ["tap", "wall"], now: null });
  const later = lessonAfter(STEPS, l, toy(0, true));
  assert.equal(later.now?.id, "cat");
  assert.deepEqual(lessonSkip(STEPS, later).seen, ["tap", "wall", "cat"]);
  const led = STEPS.map((s) => (s.id === "cat" ? { ...s, opening: true as const } : s));
  assert.deepEqual(lessonSkip(led, lessonAfter(led, fresh, toy(0))).seen, ["tap", "wall", "cat"], "unless it belongs to the opening");
  assert.deepEqual(lessonKept(led, ["tap", "wall"]), []);
});

test("guide: an opening left halfway starts over next time; the store survives anything broken", () => {
  assert.deepEqual(lessonKept(STEPS, ["tap"]), []);
  assert.deepEqual(lessonKept(STEPS, ["tap", "cat"]), ["cat"]);
  assert.deepEqual(lessonKept(STEPS, ["tap", "wall"]), ["tap", "wall"]);
  assert.equal(TAUGHT_KEY, "tinybit-town-taught");
  const one = parseTaught(taughtValue({}, "fitscreen", ["block"]));
  assert.deepEqual(parseTaught(taughtValue(one, "darkroom", [])), { fitscreen: ["block"], darkroom: [] });
  assert.deepEqual(parseTaught('{"fitscreen":["a",3,null],"nope":["b"],"band":"c"}'), { fitscreen: ["a"] });
  for (const raw of [null, "", "{", "null", "7", "[1]"]) assert.deepEqual(parseTaught(raw), {}, String(raw));
});

test("guide: what a player ahead of Jai has done already is not asked again", () => {
  const steps: readonly GuideStep<Toy>[] = [
    STEPS[0],
    { id: "three", can, say: "ให้ครบสาม", done: (s) => s.taps >= 3 },
    { id: "five", can, say: "ให้ครบห้า", done: (s) => s.taps >= 5 },
  ];
  const l = lessonAfter(steps, lessonAfter(steps, fresh, toy(3)), toy(4));
  assert.deepEqual([l.seen, l.now?.id], [["tap", "three"], "five"]);
});

test("guide: a step holds the clock only while it can be done; else it leaves the screen and waits its turn", () => {
  const steps: readonly GuideStep<Toy>[] = [
    { id: "tap", can: (s) => !s.cat, say: "แตะ", done: (s, from) => s.taps > from.taps },
    { id: "look", when: (s) => s.taps > 1, runs: true, say: "ดู", done: (s) => s.taps > 5 },
  ];
  assert.equal(lessonAfter(steps, fresh, toy(0, true)), fresh, "not begun");
  let l = lessonAfter(steps, fresh, toy(0));
  assert.deepEqual([l.now?.id, lessonHolds(steps, l)], ["tap", true]);
  l = lessonAfter(steps, l, toy(0, true));
  assert.deepEqual([l, lessonHolds(steps, l)], [fresh, false], "taken off the screen, not ticked off");
  l = lessonAfter(steps, l, toy(2, true));
  assert.deepEqual([l.now?.id, lessonHolds(steps, l)], ["look", false], "what can be shown meanwhile is");
  l = lessonAfter(steps, { ...l, now: null }, toy(2));
  assert.deepEqual([l.now?.id, lessonAfter(steps, l, toy(3, true)).seen], ["tap", ["tap"]], "done in the last moment counts");
});

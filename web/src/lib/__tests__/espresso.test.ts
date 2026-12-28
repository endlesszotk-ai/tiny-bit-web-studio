import assert from "node:assert/strict";
import test from "node:test";
import { LESSON } from "../../town/coffee/lesson.ts";
import { COFFEE_GUIDE } from "../../data/coffeeGame.ts";
import { lessonAfter, lessonNext, stepNow, type Lesson } from "../../town/games/guide.ts";
import {
  cancelHold,
  gaugePace,
  channeling,
  CHOKED_SECONDS,
  CLOSE_G,
  EVEN,
  GRIND_MAX,
  GRIND_MIN,
  gramsAt,
  judge,
  grindLean,
  latteFor,
  lockAt,
  newGame,
  newPuck,
  nextCup,
  parseRun,
  press,
  release,
  ROAST_GRINDS,
  shotPace,
  shotSeconds,
  STOP_G,
  tampAt,
  tap,
  tick,
  turnGrind,
  unevenness,
  type CoffeeState,
  type Faults,
  type Lean,
  type Step,
} from "../../town/coffee/espresso.ts";

const DT = 1 / 60;
const CLEAN: Faults = { spread: 0, level: 0, tamp: 0, lock: 0 };
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const game = (slow = false) => newGame(seq(0.5), slow);

function until(state: CoffeeState, done: (s: CoffeeState) => boolean): CoffeeState {
  let s = state;
  for (let i = 0; i < 20000; i++) {
    if (done(s)) return s;
    s = tick(s, DT);
  }
  assert.fail(`stuck in ${s.step}`);
}
const reach = (state: CoffeeState, step: Step) => until(state, (s) => s.step === step);

/** Taps the higher side, then alternates, ending balanced. */
function spreadEvenly(state: CoffeeState): CoffeeState {
  let s = state;
  while (unevenness(s.bed) > EVEN && s.bed.taps < 14) {
    s = tap(s, s.bed.tilt > 0 || (s.bed.tilt === 0 && s.bed.taps % 2 === 0) ? "right" : "left");
  }
  return s;
}

function toReady(state: CoffeeState): CoffeeState {
  let s = press(spreadEvenly(press(state)));
  s = press(reach(s, "level"));
  s = release(until(s, (x) => x.angle >= 360));
  s = reach(s, "tamp");
  s = press(until(s, (x) => tampAt(x.phase) >= 0.65 && tampAt(x.phase) <= 0.75));
  s = reach(s, "lock");
  s = press(until(s, (x) => Math.abs(lockAt(x.phase)) <= 0.2));
  return reach(s, "ready");
}

test("a clean puck passes one click either side of sweet and fails two", () => {
  assert.equal(shotSeconds(10, 10, 0), 25.5);
  for (const [offset, time] of [[0, "ok"], [-1, "ok"], [1, "ok"], [-2, "slow"], [2, "fast"]] as const) {
    const shot = judge({ seconds: shotSeconds(10 + offset, 10, 0), grams: 40, faults: CLEAN });
    assert.equal(shot.time, time, `offset ${offset}`);
    assert.equal(shot.verdict, time === "ok" ? "perfect" : "fail", `offset ${offset}`);
  }
});

test("one full fault of spread, tamp or lock runs fast at the right grind and is named", () => {
  for (const fault of ["spread", "tamp", "lock"] as const) {
    const faults = { ...CLEAN, [fault]: 1 };
    const shot = judge({ seconds: shotSeconds(10, 10, channeling(faults)), grams: 40, faults });
    assert.ok(shot.seconds < 23, fault);
    assert.equal(shot.time, "fast");
    assert.equal(shot.verdict, "fail");
    assert.equal(shot.worst, fault);
    assert.equal(shot.hint, fault);
  }
});

test("a bang hidden by a finer grind passes but is never perfect", () => {
  const faults = { ...CLEAN, lock: 1 };
  const shot = judge({ seconds: shotSeconds(8, 10, channeling(faults)), grams: 40, faults });
  assert.equal(shot.verdict, "pass");
  assert.equal(shot.hint, "lock");
});

test("time and yield are judged on whole numbers", () => {
  const at = (seconds: number, grams: number) => judge({ seconds, grams, faults: CLEAN });
  assert.equal(at(22.5, 40).seconds, 23);
  assert.equal(at(22.5, 40).verdict, "perfect");
  assert.equal(at(22.49, 40).verdict, "fail");
  assert.equal(at(28.49, 40).verdict, "perfect");
  assert.equal(at(28.5, 40).verdict, "fail");
  assert.equal(at(25, 38.5).grams, 39);
  assert.equal(at(25, 38.5).yield, "ok");
  assert.equal(at(25, 38.49).yield, "low");
  assert.equal(at(25, 41.49).yield, "ok");
  assert.equal(at(25, 41.5).yield, "high");
});

test("the hint names the yield first, then the puck, then the grind", () => {
  const bad = { ...CLEAN, level: 0.4, tamp: 1 };
  const hint = (seconds: number, grams: number, faults: Faults) => judge({ seconds, grams, faults }).hint;
  assert.equal(hint(10, 30, bad), "yieldLow");
  assert.equal(hint(40, 50, bad), "yieldHigh");
  assert.equal(hint(10, 40, bad), "tamp");
  assert.equal(hint(20, 40, CLEAN), "coarse");
  assert.equal(hint(31, 40, CLEAN), "fine");
  assert.equal(hint(25, 40, CLEAN), "perfect");
});

test("a step the game called a miss is never a perfect shot, however small the miss", () => {
  for (const f of ["spread", "level", "tamp", "lock"] as const) {
    const shot = judge({ seconds: 25, grams: 40, faults: { ...CLEAN, [f]: 0.05 } });
    assert.deepEqual([shot.verdict, shot.worst, shot.hint], ["pass", f, f]);
  }
  // Played: the leveller let go a little early, the powder left a little uneven.
  const early = release({ ...game(), step: "level", holding: true, angle: 326 });
  const rough = press({ ...game(), step: "spread", bed: { peak: 0.27, tilt: 0, taps: 4 } });
  for (const s of [early, rough]) {
    assert.equal(s.note, "under");
    assert.equal(judge({ seconds: 25, grams: 40, faults: s.faults }).verdict, "pass");
  }
  const level = press({ ...game(), step: "spread", bed: { peak: 0.24, tilt: 0, taps: 3 } });
  assert.deepEqual([level.note, level.faults.spread], ["good", 0]);
});

test("one grind serves every bean of a part of the range, so a reader wins by hand", () => {
  for (const roast of ["light", "medium", "dark"] as const) {
    const [from, to] = ROAST_GRINDS[roast];
    const parts: Record<Lean, number[]> = { fine: [], middle: [], coarse: [] };
    for (let sweet = from; sweet <= to; sweet += 1) parts[grindLean(roast, sweet)].push(sweet);
    for (const sweets of Object.values(parts)) {
      const pick = sweets[Math.floor(sweets.length / 2)];
      for (const sweet of sweets) {
        const { verdict } = judge({ seconds: shotSeconds(pick, sweet, 0), grams: 40, faults: CLEAN });
        assert.equal(verdict, "perfect", `${roast} ${sweet} at ${pick}`);
      }
    }
    assert.ok(Math.max(...parts.fine) < Math.min(...parts.middle) && Math.max(...parts.middle) < Math.min(...parts.coarse));
  }
});

test("the longest run survives a broken store", () => {
  assert.deepEqual([null, "", "x", "-2", "1.5", "{}", "4"].map(parseRun), [0, 0, 0, 0, 0, 0, 4]);
});

test("a hint says so when one click is not enough, and one click is when it says a little", () => {
  for (let off = -8; off <= 8; off += 1) {
    const at = (grind: number) => judge({ seconds: shotSeconds(grind, 10, 0), grams: 40, faults: CLEAN });
    const { hint } = at(10 + off);
    if (Math.abs(off) <= 1) assert.equal(hint, "perfect");
    else if (hint === "coarse") assert.equal(at(10 + off - 1).verdict, "perfect", `off ${off}`);
    else if (hint === "fine") assert.equal(at(10 + off + 1).verdict, "perfect", `off ${off}`);
    else assert.equal(hint, off > 0 ? "coarseFar" : "fineFar", `off ${off}`);
    if (Math.abs(off) === 2) assert.equal(hint, off > 0 ? "coarse" : "fine");
  }
});

test("cutting short a shot that is already too slow names the grind, not the hand", () => {
  assert.equal(judge({ seconds: 30, grams: 25, faults: CLEAN }).hint, "fineFar");
  assert.equal(judge({ seconds: 29, grams: 37, faults: CLEAN }).hint, "fine");
  assert.equal(judge({ seconds: 27, grams: 30, faults: CLEAN }).hint, "yieldLow");
  assert.equal(judge({ seconds: 30, grams: 25, faults: { ...CLEAN, tamp: 1 } }).hint, "tamp");
});

test("the cup holds STOP_G at the total and only ever fills", () => {
  assert.equal(gramsAt(5, 25), 0);
  assert.ok(Math.abs(gramsAt(25, 25) - STOP_G) < 1e-9);
  let last = 0;
  for (let t = 0; t <= 50; t += 0.5) {
    assert.ok(gramsAt(t, 25) >= last);
    last = gramsAt(t, 25);
  }
  assert.ok(last > STOP_G);
});

test("the right grind lies in the roast's range, and the grinder starts 3 to 5 clicks off it", () => {
  const values = [0, 0.1, 0.25, 0.49, 0.5, 0.75, 0.999999];
  const seen = new Set<string>();
  for (const roast of values) {
    for (const sweet of values) {
      for (const side of values) {
        for (const size of values) {
          const s = newGame(seq(roast, sweet, side, size, 0), false);
          const off = Math.abs(s.grind - s.sweet);
          const [from, to] = ROAST_GRINDS[s.roast];
          seen.add(s.roast);
          assert.ok(s.sweet >= from && s.sweet <= to);
          assert.ok(off >= 3 && off <= 5);
          assert.ok(s.grind >= GRIND_MIN && s.grind <= GRIND_MAX);
          assert.equal(s.shots, 1);
        }
      }
    }
  }
  assert.equal(seen.size, 3);
});

test("tapping can level every starting bed, and not tapping cannot", () => {
  for (const value of [0, 0.25, 0.5, 0.75]) {
    const start = press(newGame(seq(value), false));
    const done = spreadEvenly(start);
    assert.ok(done.bed.taps <= 5);
    const even = press(done);
    assert.equal(even.faults.spread, 0, `tilt ${start.bed.tilt}`);
    assert.equal(even.note, "good");
    const untouched = press(start);
    assert.ok(untouched.faults.spread >= 0.9);
    assert.equal(untouched.note, "under");
  }
});

test("a careful run gives a perfect shot in whole seconds", () => {
  let s = game();
  s = turnGrind(s, s.sweet - s.grind);
  s = press(toReady(s));
  s = press(until(s, (x) => x.grams >= STOP_G));
  s = reach(s, "result");
  assert.ok(s.result);
  assert.equal(s.result.verdict, "perfect");
  assert.equal(s.result.grams, 40);
  assert.equal(s.result.grind, s.sweet);
  assert.ok(Number.isInteger(s.result.seconds) && s.result.seconds >= 23 && s.result.seconds <= 28);
});

test("input is ignored while a step settles and just after the shot starts", () => {
  const settling = press(press(game()));
  assert.ok(settling.settle > 0);
  assert.equal(press(settling), settling);
  assert.equal(tap(settling, "left"), settling);
  assert.equal(release(settling), settling);
  assert.equal(turnGrind(settling, 1), settling);

  const shot = press(toReady(game()));
  assert.equal(press(shot), shot);
  const soon = tick(shot, 0.4);
  assert.equal(press(soon), soon);
  assert.equal(press(tick(soon, 0.2)).step, "drip");
});

test("a shot left running stops by itself at the overflow", () => {
  const s = reach(press(toReady(game())), "result");
  assert.equal(s.result?.yield, "high");
});

test("a new puck keeps the beans and grind and remembers the last shot", () => {
  let s = press(toReady(turnGrind(game(), 1)));
  s = press(until(s, (x) => x.grams >= STOP_G));
  s = reach(s, "result");
  const next = newPuck(s, seq(0));
  assert.equal(next.step, "grind");
  assert.equal(next.sweet, s.sweet);
  assert.equal(next.grind, s.grind);
  assert.equal(next.previous, s.result);
  assert.equal(next.result, null);
  assert.equal(next.shots, 2);
  assert.deepEqual(next.faults, CLEAN);
  assert.deepEqual(next.bed, { peak: 1, tilt: -0.6, taps: 0 });
  assert.equal(newPuck(next, seq(0)).previous, s.result);
});

test("after a miss the player makes the whole coffee again, whatever went well", () => {
  let s = press(toReady(turnGrind(game(), 1)));
  s = reach(press(until(s, (x) => x.grams >= STOP_G)), "result");
  assert.equal(s.result?.worst, null);
  assert.notEqual(s.result?.hint, "perfect", "Jai says what to change");
  const steps: string[] = [];
  let next = newPuck(s, seq(0));
  for (const act of [press, (x: CoffeeState) => press(spreadEvenly(x))]) {
    steps.push(next.step);
    next = act(next);
  }
  next = release(until(press(reach(next, "level")), (x) => x.angle >= 360));
  steps.push("level");
  next = press(until(reach(next, "tamp"), (x) => tampAt(x.phase) >= 0.65 && tampAt(x.phase) <= 0.75));
  steps.push("tamp");
  next = press(until(reach(next, "lock"), (x) => Math.abs(lockAt(x.phase)) <= 0.2));
  steps.push("lock");
  next = reach(next, "ready");
  assert.deepEqual(steps, ["grind", "spread", "level", "tamp", "lock"]);
  assert.deepEqual(next.faults, CLEAN);
});

test("the shot hurries to the first drop, then slows for the stop, and never keeps a player waiting", () => {
  assert.ok(shotPace({ grams: 0, slow: false }) > shotPace({ grams: 1, slow: false }));
  assert.ok(shotPace({ grams: CLOSE_G - 1, slow: false }) > shotPace({ grams: CLOSE_G, slow: false }));
  const pour = (off: number) => {
    let s = press(toReady(turnGrind({ ...game(), grind: 10 + off, sweet: 10 }, 0)));
    let dry = 0;
    let real = 0;
    while (s.step === "shot" && s.grams < STOP_G) {
      s = tick(s, DT);
      real += DT;
      if (s.grams === 0) dry += DT;
    }
    return { dry, real, s };
  };
  assert.ok(pour(0).dry <= 1.2 && pour(0).real < 8.5);
  const choked = pour(-6);
  assert.ok(choked.real < 11.5, String(choked.real));
  assert.equal(choked.s.step, "drip");
  assert.ok(choked.s.stopTime >= CHOKED_SECONDS);
  assert.equal(reach(choked.s, "result").result?.hint, "fineFar");
});

test("a hold broken off by the system starts the leveller over without a verdict", () => {
  const held = tick(press({ ...game(), step: "level" }), 0.5);
  const back = cancelHold(held);
  assert.deepEqual([back.step, back.holding, back.angle, back.settle, back.faults.level], ["level", false, 0, 0, 0]);
  const idle = game();
  assert.equal(cancelHold(idle), idle);
});

test("first-shot perfect cups count in a row; any other cup ends the run", () => {
  const first = { ...game(), shots: 1, streak: 1 };
  assert.equal(nextCup(first, seq(0)).streak, 2);
  assert.equal(nextCup({ ...first, shots: 2 }, seq(0)).streak, 0);
  assert.equal(nextCup(first, seq(0)).shots, 1);
  assert.equal(newPuck(first, seq(0)).streak, 1);
});

test("the gauges speed up with each first-shot cup in a row, up to a limit, and slow mode still slows them", () => {
  const at = (streak: number, slow = false) => gaugePace({ streak, slow });
  assert.equal(at(0), 1);
  assert.ok(at(1) > at(0) && at(2) > at(1));
  assert.equal(at(9), at(50));
  assert.ok(at(9) <= 1.6 && at(2, true) < at(2));
});

test("fewer shots pour a finer picture", () => {
  assert.deepEqual([1, 2, 3, 9].map(latteFor), ["swan", "tulip", "heart", "heart"]);
});

test("slow mode slows the gauges and the shot clock", () => {
  const afterOneTick = (slow: boolean) => {
    const base = game(slow);
    const level = tick(press({ ...base, step: "level" }), 0.5);
    const tamp = tick({ ...base, step: "tamp" }, 0.5);
    const lock = tick({ ...base, step: "lock" }, 0.5);
    const shot = tick(press({ ...base, step: "ready" }), 0.5);
    return [level.angle, tamp.phase, lock.phase, shot.shotTime];
  };
  assert.deepEqual(afterOneTick(false), [100, 0.5, 0.5, 2.5]);
  assert.deepEqual(afterOneTick(true), [60, 0.3, 0.3, 1.25]);
});

test("the leveller is good from 330 to 410 degrees, edges included", () => {
  const releasedAt = (angle: number) => release({ ...game(), step: "level", holding: true, angle }).note;
  assert.equal(releasedAt(329), "under");
  assert.equal(releasedAt(330), "good");
  assert.equal(releasedAt(410), "good");
  assert.equal(releasedAt(411), "over");
});

test("lesson: Jai leads the first cup step by step; a needle stands still until the player is ready", () => {
  let s = game();
  let lesson = lessonAfter(LESSON, { seen: [], now: null } as Lesson<CoffeeState>, s);
  const shown: string[] = [];
  const see = (next: CoffeeState) => {
    s = next;
    lesson = lessonAfter(LESSON, lesson, s);
    if (lesson.now && shown.at(-1) !== lesson.now.id) shown.push(lesson.now.id);
    // As the window does: no time passes under a step that does not say so.
    const step = stepNow(LESSON, lesson);
    if (step?.next) {
      assert.ok(["tamp", "lock"].includes(s.step) && s.phase === 0 && !step.runs);
      lesson = lessonNext(LESSON, lesson, s);
    }
  };
  see(s);
  see(press(s));
  see(press(spreadEvenly(s)));
  see(reach(s, "level"));
  see(release(until(press(s), (x) => x.angle >= 360)));
  see(reach(s, "tamp"));
  see(press(until(s, (x) => tampAt(x.phase) >= 0.65)));
  see(reach(s, "lock"));
  see(press(until(s, (x) => Math.abs(lockAt(x.phase)) <= 0.2)));
  see(reach(s, "ready"));
  see(press(s));
  // Doing what Jai says of the powder levels every heap.
  const spread = LESSON.find((x) => x.id === "spread")!.say as (x: CoffeeState) => string;
  for (const first of [0, 0.3, 0.6, 0.9]) {
    let b = press(newGame(seq(0.5, 0.5, 0.5, 0.5, first), false));
    for (let i = 0; i < 8 && spread(b) !== COFFEE_GUIDE.even; i += 1) b = tap(b, spread(b) === COFFEE_GUIDE.highRight ? "right" : "left");
    assert.equal(press(b).note, "good");
  }
  assert.deepEqual(shown, ["grind", "spread", "level", "tamp", "lock", "ready"]);
  assert.equal(lesson.now, null, "the pour is the player's own");
});

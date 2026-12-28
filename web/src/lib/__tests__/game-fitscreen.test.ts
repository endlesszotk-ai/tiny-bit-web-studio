/** The guild's mini-game: blocks, wall, pop-up, cat and layout. */
import test from "node:test";
import assert from "node:assert/strict";
import { FIT_GUIDE, FIT_HINTS, FIT_ROWS, FIT_SCREENS, FIT_TEXT, bringsNew, nextLine } from "../../data/games/fitscreen.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { MIN_TAP, fitScale } from "../../town/games/shell.ts";
import { lessonAfter, lessonSkip, stepNow, type Lesson } from "../../town/games/guide.ts";
import { LESSON } from "../../town/games/fitscreen/lesson.ts";
import {
  CALM_LAND_S,
  CALM_LEVELS,
  FIRST,
  TEMPO_STEP,
  HEARTS,
  INTRO_S,
  LAND_S,
  POPUP_HITS,
  ROWS,
  ROW_COUNT,
  catOn,
  exactShape,
  fitOf,
  hit,
  hitsLeft,
  hitsNeeded,
  lineOf,
  makeScreens,
  moveRow,
  newRound,
  nextLevel,
  nextTempo,
  popupCovers,
  popupOn,
  screenOf,
  start,
  tick,
  wallAt,
  widthOf,
  wonWithEase,
  type FitState,
  type Screen,
} from "../../town/games/fitscreen/logic.ts";
import { layoutFor, resultLayoutFor } from "../../town/games/fitscreen/renderer.ts";
import { soundOf } from "../../town/games/fitscreen/sfx.ts";

/** The first level in which the wall does not wait. */
const HOT = CALM_LEVELS + 1;
/** Lets a waiting wall go, as the first hit does. */
const go = (s: FitState): FitState => ({ ...s, waits: false });
const round = (level = 1, seed = 1, slow = false) => start(newRound(level, mulberry32(seed), slow));

/** Passes time until `done`, at a steady frame rate. */
function wait(state: FitState, done: (s: FitState) => boolean, fps = 60): FitState {
  let s = state;
  for (let i = 0; i < fps * 60 && !done(s); i += 1) s = tick(s, 1 / fps);
  assert.ok(done(s), "never happened");
  return s;
}

/** Hits whatever still needs it, once each `gap` seconds, until the round is over. */
function play(state: FitState, gap = 0.25): FitState {
  let s = state;
  while (s.phase !== "result") {
    if (s.phase === "run" && !s.slam) {
      const row = ROWS.findIndex((_, i) => popupCovers(s, i) || (catOn(s) !== i && fitOf(i, s.shapes[i], lineOf(s)) !== "exact"));
      if (row >= 0) s = hit(s, row);
    }
    for (let i = 0; i < gap * 60; i += 1) s = tick(s, 1 / 60);
  }
  return s;
}

test("blocks: the widest shape that fits, and the hits of each screen of the first round", () => {
  assert.deepEqual([12, 9, 8, 5, 4].map((wall) => ROWS.map((_, row) => widthOf(row, exactShape(row, wall)))), [
    [12, 11, 12, 12, 7],
    [7, 8, 9, 8, 7],
    [7, 8, 6, 8, 7],
    [3, 4, 4, 4, 5],
    [3, 4, 4, 4, 3],
  ]);
  const screens = makeScreens(1, mulberry32(1));
  assert.deepEqual(screens.map((s) => [s.wall, s.popup, s.cat, s.decoy]), [[9, null, null, null], [5, null, null, null]]);
  let shapes: readonly number[] = ROWS.map(() => 0);
  const needed = screens.map((screen, i) => {
    if (i > 0 && screen.wall > screens[i - 1].wall) shapes = ROWS.map(() => 0);
    const n = hitsNeeded(shapes, screen.wall);
    shapes = ROWS.map((_, row) => exactShape(row, screen.wall));
    return n + (screen.popup ? POPUP_HITS : 0);
  });
  // It only gets narrower: one hit a block first, then the first block that asks for two.
  assert.deepEqual(needed, [4, 7]);
  assert.deepEqual(ROWS.map((_, row) => hitsLeft(row, 0, 5)), [2, 3, 3, 2, 1]);
  assert.deepEqual([hitsLeft(0, 2, 5), hitsLeft(0, 2, 9)], [0, 0], "none left on a fit, nor on one that is too small");
  assert.equal(fitOf(0, 0, 9), "over");
  assert.equal(fitOf(0, 1, 9), "exact");
  assert.equal(fitOf(0, 2, 9), "small");
  for (const { id } of ROWS) assert.ok(FIT_ROWS[id]);
});

test("a hit moves a block one shape on; one too many springs it back and breaks the chain", () => {
  let s = round();
  s = { ...s, chain: 3 };
  s = hit(s, 0);
  assert.equal(s.shapes[0], 1);
  assert.deepEqual(s.events.map((e) => e.kind), ["hit"]);
  assert.equal(s.chain, 3, "hitting what sticks out is no mistake");
  s = hit(s, 0);
  assert.deepEqual([s.shapes[0], s.chain, s.overhits], [2, 0, 1]);
  s = hit(s, 0);
  assert.equal(s.shapes[0], 0, "sprung back to full width");
  assert.equal(moveRow({ ...s, row: 0 }, -1).row, ROW_COUNT - 1);
  // Two thumbs on two rows in one frame both count.
  const both = hit(hit(round(), 1), 3);
  assert.deepEqual(both.shapes, [0, 1, 0, 1, 0]);
});

test("the first hit starts the round and counts", () => {
  const s = hit(newRound(1, mulberry32(1), false), 2);
  assert.equal(s.phase, "run");
  assert.equal(s.shapes[2], 1);
  assert.deepEqual(s.events.map((e) => e.kind), ["screen", "hit"]);
});

test("the wall lands on time at any frame rate, slower at the slow pace, and never waits for a finished page", () => {
  const landing = (fps: number, slow: boolean) => {
    let s = round(HOT, 1, slow);
    let time = 0;
    while (s.phase === "run") {
      s = tick(s, 1 / fps);
      time += 1 / fps;
    }
    return time;
  };
  const due = screenOf(round(HOT)).time + INTRO_S;
  for (const fps of [30, 60, 120]) {
    assert.ok(Math.abs(landing(fps, false) - due) <= 1 / fps + 1e-6, `${fps} fps`);
    assert.ok(Math.abs(landing(fps, true) - due / 0.6) <= 2 / fps + 1e-6, `slow at ${fps} fps`);
  }
  let s = round();
  for (const row of [0, 1, 2, 3]) s = hit(s, row);
  assert.ok(s.slam);
  assert.equal(hit(s, 0).shapes[0], s.shapes[0], "a late hit cannot spoil it");
  s = wait(s, (x) => x.phase === "land");
  assert.ok(s.t < 1);
  assert.deepEqual([s.exact, s.hearts, s.chain], [ROW_COUNT, HEARTS, ROW_COUNT]);
  assert.ok(s.score > ROW_COUNT * 50 + 100, "the time left scores");
  assert.equal(wallAt(s), screenOf(s).wall);
});

test("landing: what sticks out costs a heart each, what is too small costs only the chain", () => {
  let s = round();
  for (const row of [0, 0, 1, 2]) s = hit(s, row);
  assert.equal(s.waits, false);
  s = wait(s, (x) => x.phase === "land");
  assert.deepEqual(s.fits, ["small", "exact", "exact", "over", "exact"]);
  assert.equal(s.hearts, HEARTS - 1);
  // What was squeezed is as narrow as that screen on the next one: only the new hits are asked for.
  s = wait(s, (x) => x.index === 1 && x.phase === "run");
  assert.deepEqual(s.shapes, [2, 1, 1, 1, 0]);
  // A hit in the last frame counts before the wall is judged.
  let late = round();
  for (const row of [0, 1, 2]) late = hit(late, row);
  late = wait(late, (x) => screenOf(x).time - x.t < 0.04);
  late = wait(hit(late, 3), (x) => x.phase === "land");
  assert.equal(late.hearts, HEARTS);
});

test("doing nothing loses on the first screen and names what stuck out", () => {
  const s = wait(go(round()), (x) => x.phase === "result");
  assert.deepEqual(s.result, { won: false, perfect: false, crushed: ["menu", "heading", "image", "cards"], hint: "start" });
  assert.equal(s.index, 0);
  assert.equal(s.score > 0, true, "the button did fit");
});

test("calm levels: on every screen the wall stands still until the first hit; after them it does not", () => {
  for (let level = 1; level <= CALM_LEVELS; level += 1) {
    let s = round(level, 3);
    for (let i = 0; i < 60 * 30; i += 1) s = tick(s, 1 / 60);
    assert.deepEqual([s.phase, s.waits, wallAt(s)], ["run", true, wallAt(round(level, 3))], `level ${level}`);
    s = { ...hit(s, 0), hearts: 99 };
    assert.equal(s.waits, false);
    s = wait(s, (x) => x.index === 1 && x.phase === "run");
    assert.ok(s.waits, "and again on the next one");
  }
  assert.ok(!round(HOT).waits);
  assert.equal(wait(round(HOT), (x) => x.phase === "result").result!.hint, "start");
});

test("a round of good hits wins, perfectly and faster than the walls", () => {
  for (const level of [1, 2, 3, 5, 9]) {
    for (let seed = 1; seed <= 25; seed += 1) {
      const s = play(round(level, seed), 0.2);
      assert.ok(s.result?.won && s.hearts > 0, `level ${level}, seed ${seed}`);
      if (level <= 3) assert.ok(s.result.perfect, `level ${level}, seed ${seed}`);
      assert.ok(s.result.hint === "perfect" || FIT_HINTS[s.result.hint]);
    }
  }
  assert.ok(play(round(3, 4), 0.2).score > play(round(1, 4), 0.2).score, "later levels are worth more");
  assert.ok(play(round(1, 4), 0.2).score > play(round(1, 4), 0.4).score, "and so is speed");
});

test("the turned screen springs every block back; a narrower one goes on from where it was", () => {
  let s = round(HOT, 4);
  const [a, b] = s.screens;
  s = { ...s, screens: [{ ...a, wall: 9 }, { ...b, wall: 4, fresh: false, time: 6 }, { ...a, wall: 8, fresh: true }] };
  const clear = (state: FitState) => {
    let x = state;
    while (x.phase === "run" && !x.slam) {
      const row = ROWS.findIndex((_, i) => popupCovers(x, i) || fitOf(i, x.shapes[i], lineOf(x)) !== "exact");
      x = row >= 0 ? hit(x, row) : tick(x, 1 / 60);
    }
    return wait(x, (y) => y.phase === "land");
  };
  s = clear(s);
  const tablet = s.shapes;
  let gone = 0;
  s = wait(s, (x) => {
    gone += 1 / 60;
    return x.phase === "run";
  });
  assert.ok(gone < LAND_S + 0.1, "no wait over a second between two screens");
  assert.deepEqual(s.shapes, tablet);
  assert.deepEqual(s.events, [{ kind: "screen", turn: false }]);
  s = wait(clear(s), (x) => x.phase === "run");
  assert.deepEqual(s.events, [{ kind: "screen", turn: true }]);
  assert.deepEqual(s.shapes, [0, 0, 0, 0, 0]);
});

const only = (screen: Partial<Screen>): FitState => {
  const s = go(round());
  return { ...s, catLeaves: screen.cat?.to ?? 0, screens: [{ ...s.screens[0], ...screen }, ...s.screens.slice(1)] };
};

test("a pop-up covers its two rows until it is hit twice, and holds the wall open", () => {
  let s = wait(only({ popup: { row: 1, at: 1 } }), popupOn);
  assert.deepEqual(s.events, [{ kind: "popIn", row: 1 }]);
  const { shapes } = s;
  s = hit(s, 2);
  assert.deepEqual([s.shapes, s.popHits, popupOn(s)], [shapes, 1, true]);
  for (const row of [0, 3]) s = hit(s, row);
  s = hit(s, 1);
  assert.deepEqual(s.events, [{ kind: "popOff", row: 1 }]);
  assert.ok(!popupOn(s));
  s = hit(hit(s, 1), 2);
  assert.ok(s.slam);
});

test("nobody hits the cat: the block under it stays, and the cat goes by itself", () => {
  let s = wait(only({ cat: { row: 2, from: 0.5, to: 2 } }), (x) => catOn(x) === 2);
  const { shapes } = s;
  for (let i = 0; i < 9; i += 1) s = hit(s, 2);
  assert.deepEqual([s.shapes, s.overhits], [shapes, 0]);
  assert.deepEqual(s.events, [{ kind: "cat", row: 2 }]);
  const before = s.t;
  s = wait(s, (x) => catOn(x) === null);
  assert.ok(s.phase === "run" && s.t - before < 2.2, "however often it was hit");
});

test("the line may jump; whoever is done first keeps the first one", () => {
  const decoy = { wall: 8, until: 2 };
  let s = only({ kind: "phone", wall: 4, decoy });
  assert.equal(lineOf(s), 8);
  s = wait(s, (x) => lineOf(x) === 4);
  assert.deepEqual(s.events, [{ kind: "flip" }]);
  let quick = only({ kind: "phone", wall: 4, decoy });
  for (const row of [0, 1, 2, 2, 3]) quick = hit(quick, row);
  assert.ok(quick.slam);
  quick = wait(quick, (x) => x.phase === "land");
  assert.equal(quick.hearts, HEARTS);
  assert.equal(screenOf(quick).wall, 8);
});

test("every screen opens with work to do, and none calls a good block too small", () => {
  for (let seed = 0; seed < 400; seed += 1) {
    for (const level of [1, 2, 3, 4, 5, 6, 7, 12]) {
      let s = round(level, seed);
      for (;;) {
        const line = lineOf(s);
        const at = `level ${level}, seed ${seed}, screen ${s.index + 1}`;
        assert.ok(hitsNeeded(s.shapes, line) >= 3, at);
        assert.ok(s.shapes.every((shape, row) => fitOf(row, shape, line) !== "small"), at);
        if (s.index === s.screens.length - 1) break;
        // Finished exactly for where the wall really stops, as a good player leaves it.
        const { wall } = screenOf(s);
        const done = { ...s, phase: "land", since: CALM_LAND_S, shapes: ROWS.map((_, row) => exactShape(row, wall)) } as const;
        s = tick(done, 0.01);
      }
    }
  }
});

test("no dead wait: a player who hits whatever needs it is never idle for more than a second", () => {
  for (const level of [1, 2, 3, 4, 6, 9]) {
    for (let seed = 0; seed < 150; seed += 1) {
      const dice = mulberry32(seed + 500);
      let s = round(level, seed);
      let [rest, idle] = [0.35, 0];
      while (s.phase !== "result") {
        s = go(s);
        s = tick(s, 1 / 60);
        rest -= 1 / 60;
        if (s.phase !== "run" || s.slam) {
          idle = 0;
          continue;
        }
        const row = ROWS.findIndex((_, i) => popupCovers(s, i) || (catOn(s) !== i && fitOf(i, s.shapes[i], lineOf(s)) !== "exact"));
        idle = row < 0 ? idle + 1 / 60 : 0;
        assert.ok(idle < 1, `level ${level}, seed ${seed}, screen ${s.index + 1}`);
        if (rest > 0 || row < 0) continue;
        s = hit(s, row);
        // Now and then one too many.
        if (dice() < 0.07) s = hit(s, row);
        rest = 0.2 + dice() * 0.12;
      }
    }
  }
});

test("levels: quicker each time, always solvable, the tricks come one after the other", () => {
  for (let seed = 0; seed < 60; seed += 1) {
    for (const level of [1, 2, 3, 4, 5, 6, 7, 8, 20]) {
      const screens = makeScreens(level, mulberry32(seed));
      assert.equal(screens.length, level === 1 ? 2 : 4);
      assert.equal(new Set(screens.map((s) => s.kind)).size, screens.length);
      assert.equal(screens.slice(1).some((s) => s.fresh), level >= FIRST.turn);
      assert.equal(screens.filter((s) => s.cat).length, level >= FIRST.cat ? 1 : 0);
      assert.equal(screens.filter((s) => s.decoy).length, level >= FIRST.flip ? 1 : 0);
      assert.equal(screens.filter((s) => s.popup).length, level >= FIRST.twoPopups ? 2 : level >= FIRST.popup ? 1 : 0);
      for (const s of screens) {
        assert.ok(FIT_SCREENS[s.kind]);
        assert.ok(ROWS.every((_, row) => exactShape(row, s.wall) >= 0), "every block has a shape that fits");
        assert.ok(s.time > 1.1 && s.time < 22);
        if (s.popup) assert.ok(s.popup.row >= 0 && s.popup.row <= ROW_COUNT - 2 && !s.cat);
        if (s.cat) assert.ok(s.cat.from < s.time);
      }
    }
  }
  // Seconds for each hit asked for, over many rounds.
  const slack = (level: number, tempo = 0) => {
    let [time, hits] = [0, 0];
    for (let seed = 0; seed < 200; seed += 1) {
      let shapes: readonly number[] = ROWS.map(() => 0);
      makeScreens(level, mulberry32(seed), tempo).forEach((s) => {
        if (s.fresh) shapes = ROWS.map(() => 0);
        hits += hitsNeeded(shapes, s.wall) + (s.popup ? POPUP_HITS : 0);
        time += s.time;
        shapes = ROWS.map((_, row) => exactShape(row, s.wall));
      });
    }
    return time / hits;
  };
  const curve = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14].map((l) => slack(l));
  for (let i = 1; i < curve.length; i += 1) assert.ok(curve[i] < curve[i - 1], `${curve}`);
  assert.ok(slack(FIRST.flip) > 1.4, `room for a second a hit while things are new: ${curve}`);
  assert.ok(slack(14) < 0.6, `${curve}`);
  assert.ok(slack(4, 4) < slack(6), "a quick hand is hurried");
});

test("the walls follow the hand: a round won with ease speeds them up, a loss slows them, a slow hand keeps its pace", () => {
  assert.equal(nextTempo(play(round(1), 0.25)), 0, "the lesson does not count");
  for (const level of [2, 3, 4, 5]) {
    const quick = play(round(level), 0.25);
    assert.ok(wonWithEase(quick));
    assert.deepEqual([nextLevel(quick), nextTempo(quick)], [level + 1, TEMPO_STEP], "one level at a time, only sooner in danger");
    assert.equal(nextTempo({ ...quick, hearts: HEARTS - 1 }), 0);
    assert.equal(nextTempo({ ...quick, slow: true }), 0);
    const lost = wait(go(round(level)), (x) => x.phase === "result");
    assert.deepEqual([nextLevel(lost), nextTempo({ ...lost, tempo: 5 }), nextTempo(lost)], [1, 3, 0], "a loss starts at level 1, and slower");
    // A newcomer's second a hit is no ease, and enough to win while things are new.
    const steady = play(round(level), 0.95);
    assert.ok(steady.result!.won, `level ${level}`);
    assert.equal(wonWithEase(steady), false, `level ${level}`);
  }
  // Quick only because the wall was slow: no speeding up either.
  assert.equal(nextTempo(play(round(2, 1, true), 0.15)), 0);
});

test("each level up to the first quick one brings exactly one new thing, and Jai names it before", () => {
  const traits = (level: number) => {
    const screens = makeScreens(level, mulberry32(3));
    return {
      หมุน: screens.slice(1).some((s) => s.fresh),
      ป๊อปอัป: screens.some((s) => s.popup),
      แมว: screens.some((s) => s.cat),
      กลางคัน: screens.some((s) => s.decoy),
      สองรอบ: screens.filter((s) => s.popup).length > 1,
      ไม่รอ: level > CALM_LEVELS,
    };
  };
  for (let from = 1; from <= 12; from += 1) {
    const line = nextLine(from);
    const [had, has] = [traits(from), traits(from + 1)];
    const fresh = (Object.keys(has) as (keyof typeof has)[]).filter((key) => has[key] && !had[key]);
    assert.equal(fresh.length, from <= CALM_LEVELS ? 1 : 0, `${from}: ${fresh}`);
    for (const key of fresh) assert.ok(line.includes(key), `${from}: ${line}`);
    assert.equal(bringsNew(from), JSON.stringify(had) !== JSON.stringify(has));
  }
  assert.equal(FIT_TEXT.chip(9, 1, 4), "ระดับ 9 · จอ 1/4");
  assert.equal(FIT_TEXT.chip(10, 1, 4), "ระดับ 10 · 1/4");
});

/** Plays with the lesson as the game does: the clock stands while a step shows. */
function learn(level: number, seed: number, seen: readonly string[], act: (s: FitState, step: string | null) => FitState | "next" | null) {
  let s = newRound(level, mulberry32(seed), false);
  let lesson: Lesson<FitState> = lessonAfter(LESSON, { seen, now: null }, s);
  const shown: string[] = [];
  if (level > 1) s = start(s);
  for (let i = 0; i < 60 * 120 && s.phase !== "result"; i += 1) {
    lesson = lessonAfter(LESSON, lesson, s);
    const step = stepNow(LESSON, lesson);
    if (step && shown.at(-1) !== step.id) shown.push(step.id);
    const next = act(s, step?.id ?? null);
    if (next === "next") lesson = { seen: [...lesson.seen, step!.id], now: null };
    else s = next ?? tick(s, step ? 0 : 1 / 60);
  }
  return { s, shown, seen: lesson.seen };
}
const work = (s: FitState): FitState | null => {
  if (s.phase === "ready") return hit(s, 0);
  if (s.phase !== "run" || s.slam) return null;
  const row = ROWS.findIndex((_, i) => popupCovers(s, i) || (catOn(s) !== i && fitOf(i, s.shapes[i], lineOf(s)) !== "exact"));
  return row < 0 ? null : hit(s, row);
};

test("lesson: block, fit, wall, then one sentence for each new thing the first time it comes", () => {
  const button = new Set(LESSON.filter((s) => s.next).map((s) => s.id));
  const act = (s: FitState, step: string | null) => (step && button.has(step) ? "next" : work(s));
  const first = learn(1, 1, [], act);
  assert.deepEqual(first.shown, ["block", "fit", "wall", "count"]);
  assert.ok(first.s.result!.won);
  let { seen } = first;
  for (const [level, step] of [[2, "turn"], [3, "popup"], [4, "cat"], [5, "flip"], [6, null], [7, "noWait"]] as const) {
    // A slower hand than the test's, so every surprise has its moment.
    let rest = 0;
    const round = learn(level, 5, seen, (s, at) => {
      if (at && button.has(at)) return "next";
      rest = at ? 0 : rest - 1;
      if (rest > 0) return null;
      rest = 18;
      return work(s);
    });
    assert.deepEqual(round.shown, step ? [step] : [], `level ${level}`);
    ({ seen } = round);
  }
  assert.deepEqual(learn(1, 1, seen, act).shown, [], "nothing is taught twice");
});

test("lesson: a hit too many is put right in words, a crushed block is explained, skipping leaves the later things", () => {
  let s = newRound(1, mulberry32(1), false);
  let lesson = lessonAfter(LESSON, { seen: [], now: null }, s);
  for (const row of [0, 0]) {
    s = hit(s, row);
    lesson = lessonAfter(LESSON, lesson, s);
  }
  const step = stepNow(LESSON, lesson)!;
  assert.equal(step.id, "fit");
  assert.equal((step.say as (x: FitState) => string)(s), FIT_GUIDE.small);
  assert.equal(step.at!(s), 0);
  const hurt = learn(1, 1, ["block", "fit", "wall", "count"], (x, at) => (at === "hurt" ? "next" : x.phase === "ready" ? hit(x, 0) : x.waits ? hit(x, 1) : null));
  assert.deepEqual(hurt.shown, ["hurt"]);
  // Later on: the first hit on a block that had its tick is explained too, once.
  const spoilt = learn(1, 1, ["block", "fit", "wall", "count", "hurt"], (x, at) => (at === "tooMuch" ? "next" : x.phase === "ready" ? hit(x, 0) : x.hits === 1 ? hit(x, 0) : null));
  assert.deepEqual(spoilt.shown, ["tooMuch"]);
  const skipped = lessonSkip(LESSON, lesson);
  assert.equal(skipped.now, null);
  assert.ok(["block", "fit", "wall"].every((id) => skipped.seen.includes(id)) && !skipped.seen.includes("popup"));
});

test("sound: each thing that happens has one, and it climbs as the page comes to fit", () => {
  const event = (fits: number) => ({ kind: "hit", row: 0, from: 12, to: 7, fit: "exact", close: false, fits }) as const;
  const top = (fits: number) => Math.max(...soundOf(event(fits)).slice(3).map((n) => n.f));
  for (let n = 2; n <= ROW_COUNT; n += 1) assert.ok(top(n) > top(n - 1));
  assert.ok(soundOf({ kind: "land", fits: ["exact"], clean: true, lost: false, bonus: 0 }).length > 0);
  assert.ok(soundOf({ kind: "cat", row: 1 }).length > 0);
  for (const n of soundOf(event(5))) assert.ok(n.g <= 0.1 && n.d <= 0.4);
});

test("layout: every row is at least 44 px high in both directions, and the result keeps a picture", () => {
  const views: [number, number, number][] = [
    [390, 844, 3], [390, 844, 2], [390, 664, 3], [412, 780, 2.625], [360, 740, 3], [360, 640, 2], [320, 568, 2],
    [844, 390, 3], [844, 390, 2], [740, 360, 3], [768, 1024, 2], [1024, 768, 1], [1280, 800, 1], [1366, 650, 1], [1920, 1080, 1],
  ];
  for (const [w, h, dpr] of views) {
    const low = h <= 480;
    const room = (below: number) => (low ? { w: w - Math.min(380, w / 2) - 8, h: h - 60 } : { w: w - 16, h: h - below });
    const layout = layoutFor({ w, h }, dpr);
    const css = fitScale(room(h < 620 ? 264 : 288), layout, dpr) / dpr;
    assert.ok(layout.rowH * css >= MIN_TAP - 0.1, `${w}x${h}@${dpr}: ${layout.rowH * css}`);
    assert.ok(layout.y + ROW_COUNT * layout.rowH < layout.h);
    if (w < 600 && h > 600) assert.ok(resultLayoutFor({ w, h }, dpr).h <= layout.h, `${w}x${h}`);
  }
});

/** The darkroom's rules: light, tray, the cat at the door and the verdict. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DARKROOM_GUIDE, DARKROOM_HINTS, DARKROOM_PHOTO_NAMES, DARKROOM_SUBJECTS, DARKROOM_TEXT, DARKROOM_VERDICTS } from "../../data/games/darkroom.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { lessonAfter, lessonNext, stepNow, type Lesson } from "../../town/games/guide.ts";
import {
  DARK_SECONDS,
  DEV_FOG,
  DEV_READY,
  DEV_WAITS,
  DOOR_GUARD,
  FIRST,
  FULL_BLACK,
  LEAK_SECONDS,
  LIGHT_AT,
  LIGHT_GREEN,
  LIGHT_MAX,
  TESTS,
  cancelHold,
  choose,
  countPhotos,
  density,
  developReady,
  developed,
  hangOn,
  hasPhoto,
  joinWalls,
  lightReady,
  lightZone,
  newDarkroom,
  paceOf,
  paperFor,
  photoOf,
  press,
  readWall,
  release,
  rock,
  stopsOf,
  swapPhoto,
  testStops,
  tick,
  wallValue,
  type DarkroomState,
} from "../../town/games/darkroom/logic.ts";
import { LESSON, levelOf } from "../../town/games/darkroom/lesson.ts";
import { DARKROOM_PHOTOS, PHOTO_H, PHOTO_W, TEST_H, TEST_W } from "../../town/games/darkroom/photos.ts";

const FPS = 60;
const run = (s: DarkroomState, seconds: number) => {
  let next = s;
  for (let i = 0; i < Math.round(seconds * FPS); i += 1) next = tick(next, 1 / FPS);
  return next;
};

interface Play {
  /** Real seconds of light; left out, the middle of the green zone. */
  light?: number;
  /** Real seconds between taps on the tray. */
  beat?: number;
  /** Taps beyond the green zone's first. */
  extra?: number;
  shutDoor?: boolean;
}

/** One sheet from the test prints to the verdict, as a player would do it. */
function play(start: DarkroomState, rand: () => number, { light, beat = 0.7, extra = 0, shutDoor = true }: Play = {}): DarkroomState {
  let s = start.step === "film" ? press(start, rand) : start;
  s = press(choose(s, s.ideal), rand);
  assert.equal(s.step, "expose");
  s = release(run(press(s, rand), (light ?? LIGHT_AT[s.pick!]) / paceOf(s)));
  s = run(s, 0.55);
  assert.equal(s.step, "develop");
  for (let more = extra; !developReady(s) || more-- > 0; ) {
    s = rock(s);
    for (let t = 0; t < beat; t += 1 / FPS) {
      if (shutDoor && s.leak.phase === "open") s = press(s, rand);
      s = tick(s, 1 / FPS);
    }
  }
  s = press(run(s, DOOR_GUARD), rand);
  assert.equal(s.step, "dark");
  return run(s, DARK_SECONDS + 0.05);
}

/** `level` 4 has everything in it: own lamp, own clock, the cat and the quick needle. */
const fresh = (seed = 3, level = 1) => {
  const rand = mulberry32(seed);
  return { rand, s: newDarkroom(DARKROOM_PHOTOS.length, rand, false, readWall(null), level) };
};

/** At the tray of a print on this level. */
function atTray(level: number, seed = 3) {
  const { rand, s } = fresh(seed, level);
  const lit = press(press(choose(s.step === "film" ? press(s, rand) : s, s.ideal), rand), rand);
  const tray = run(release(run(lit, LIGHT_AT[s.ideal] / paceOf(s))), 0.55);
  assert.equal(tray.step, "develop");
  return { rand, s: tray };
}

test("photos: public files with a name each, the cat first, test corner inside the picture", { skip: existsSync(new URL("../../../public/gallery", import.meta.url)) ? false : "private files are not in the showcase copy" }, () => {
  assert.equal(DARKROOM_PHOTO_NAMES.length, DARKROOM_PHOTOS.length);
  assert.equal(DARKROOM_SUBJECTS.length, DARKROOM_PHOTOS.length);
  for (const { file, test: corner } of DARKROOM_PHOTOS) {
    assert.ok(existsSync(new URL(`../../../public/gallery/${file}.webp`, import.meta.url)), file);
    assert.ok(corner.x + TEST_W <= PHOTO_W && corner.y + TEST_H <= PHOTO_H, file);
  }
  for (let seed = 0; seed < 20; seed += 1) {
    const { s } = fresh(seed);
    assert.equal(photoOf(s), 0);
    assert.deepEqual([...s.photos].sort(), DARKROOM_PHOTOS.map((_, i) => i));
    assert.ok(s.ideal >= 0 && s.ideal < TESTS);
  }
});

test("tone: stays in 0..1, more light is darker, the shadows come up before the faint tones", () => {
  for (const light of [0, 0.1, 0.5, 0.9, 1]) {
    for (const stops of [-3, -1, 0, 1, 3]) {
      for (const dev of [0, 10, 30, 60, 95]) {
        const d = density(light, stops, dev, dev > 64 ? 1 : 0);
        assert.ok(d >= 0 && d <= 1, `${light} ${stops} ${dev}`);
      }
      assert.ok(density(light, stops + 0.5, 60) >= density(light, stops, 60));
    }
  }
  assert.equal(density(0.02, 0, 0), 0, "blank paper at first");
  assert.ok(density(0.05, 0, 12) > 0.1 && density(0.9, 0, 12) === 0);
  assert.ok(developed(DEV_READY) > 0.96 && developed(30) < 0.85, "30 s looks done under the red lamp but is not");
});

test("every film: its own test print, light and lift in the green, is perfect at every level", () => {
  for (const level of [0, 1, 2, 3, 4, 9]) {
    const seen = new Set<number>();
    for (let seed = 0; seed < 12; seed += 1) {
      const { s, rand } = fresh(seed, level);
      seen.add(s.ideal);
      const done = play(s, rand);
      assert.deepEqual([done.result?.verdict, done.result?.fault, done.result?.score], ["perfect", null, 100], `level ${level}, ideal ${s.ideal}`);
    }
    assert.deepEqual([...seen].sort(), level === 0 ? [1] : [0, 1, 2]);
  }
});

test("a wrong test print goes no further, at any level", () => {
  for (const level of [0, 1, 4]) {
    const { s, rand } = fresh(5, level);
    const strip = s.step === "film" ? press(s, rand) : s;
    assert.equal(press(strip, rand), strip, "none chosen");
    for (let i = 0; i < TESTS; i += 1) assert.equal(press(choose(strip, i), rand).step, i === s.ideal ? "expose" : "strip");
  }
});

test("every single fault has its own name and hint", () => {
  const verdict = (options: Play, level: number = FIRST.lamp) => {
    const { s, rand } = fresh(3, level);
    const { result } = play({ ...s, ideal: 1 }, rand, options);
    if (result?.fault) assert.ok(DARKROOM_HINTS[result.fault] && DARKROOM_VERDICTS[result.fault]);
    return [result?.verdict, result?.fault];
  };
  assert.deepEqual(verdict({ light: LIGHT_MAX - 0.1 }), ["bad", "over"]);
  assert.deepEqual(verdict({ extra: 1 }), ["perfect", null], "one tap too many is still in the green");
  assert.deepEqual(verdict({ extra: 4 }), ["bad", "late"]);
  assert.deepEqual(verdict({ extra: 9 }, 0), ["perfect", null], "the first print cannot go too far");
  assert.deepEqual(verdict({ beat: 0.15 }), ["perfect", null], "tapping fast harms nothing");
  assert.deepEqual(verdict({ beat: 5, shutDoor: false }), ["bad", "leak"]);
});

test("the light: letting go early only stops the needle; up to `lamp` it stops itself in the green", () => {
  const { s, rand } = fresh(3, FIRST.tray);
  const zone = lightZone(choose({ ...s, ideal: 1 }, 1));
  const lit = press(press(choose({ ...s, ideal: 1 }, 1), rand), rand);
  assert.ok(lit.lit);
  const early = release(run(lit, 0.8));
  assert.deepEqual([early.step, early.lit, early.tooSoon], ["expose", false, true]);
  assert.ok(Math.abs(early.exposed - 0.8) < 0.02, "the light so far stays");
  const more = run(press(early, rand), zone.from - 0.8 + 0.2);
  assert.ok(lightReady(more));
  assert.equal(release(more).step, "slide");
  const held = run(lit, LIGHT_MAX);
  assert.ok(held.step !== "expose" && Math.abs(held.exposed - zone.to) < 1e-9);
  const cancelled = cancelHold(run(lit, 2));
  assert.deepEqual([cancelled.step, cancelled.lit], ["expose", false]);
  assert.equal(choose(lit, 0), lit, "no other test print once the lamp is on");
  const own = fresh(3, FIRST.lamp);
  assert.ok(run(press(press(choose({ ...own.s, ideal: 1 }, 1), own.rand), own.rand), zone.to + 0.5).lit, "then the player lets go alone");
});

test("the green zone of the light: right anywhere in it, spoiled only well past it, and wide enough for a person", () => {
  for (let i = 0; i < TESTS; i += 1) {
    for (const off of [-LIGHT_GREEN, 0, LIGHT_GREEN]) assert.ok(stopsOf(LIGHT_AT[i] + off, i) < 1e-9);
    assert.ok(stopsOf(LIGHT_AT[i] + LIGHT_GREEN + 0.4, i) > 0.5);
  }
  assert.ok(LIGHT_GREEN * 2 >= 1, "wider than seeing and letting go");
  assert.ok(LIGHT_AT[TESTS - 1] + LIGHT_GREEN < LIGHT_MAX - 0.5, "one can also be too late");
});

test("the tray: the needle moves only with taps, a few of them, and taps in time climb the scale", () => {
  for (const level of [0, 1, 4]) {
    const { s } = atTray(level);
    assert.equal(run(s, 20).dev, 0);
    let tray = rock(s);
    assert.equal(tray.streak, 1);
    assert.equal(rock(run(tray, 0.7)).streak, 2);
    assert.notEqual(rock(tray).side, tray.side, "a tap always tips it over");
    // The needle keeps up with the finger: quick taps never pile up behind it.
    let quick = tray;
    for (let i = 0; i < 3; i += 1) quick = rock(run(quick, 0.25));
    quick = run(quick, 0.25);
    assert.ok(quick.dev === quick.devTo && run(quick, 3).dev === quick.dev);
    let taps = 1;
    for (tray = run(tray, 2); !developReady(tray); taps += 1) {
      const next = run(rock(tray), 2);
      assert.ok(next.dev > tray.dev && run(next, 5).dev === next.dev);
      tray = next;
    }
    assert.ok(taps >= 4 && taps <= 6, `level ${level}: ${taps} taps`);
    assert.ok(tray.dev <= DEV_FOG - 5, "and then there is room to stop");
  }
});

test("the cat: from its own level on, once a sheet, with time enough; the button shuts the door and lifts nothing by accident", () => {
  for (let level = 0; level < FIRST.cat; level += 1) assert.equal(fresh(3, level).s.leak.at, null);
  assert.ok(LEAK_SECONDS >= 2.5, "time to see it, read it and press");
  for (let seed = 0; seed < 12; seed += 1) {
    const { s, rand } = atTray(FIRST.cat, seed);
    let next = s;
    for (let i = 0; next.leak.phase === "waiting"; i += 1) next = tick(i % 40 === 0 ? rock(next) : next, 1 / FPS);
    assert.ok(!developReady(next), "never while the print must come out");
    const open = next;
    next = press(run(open, 0.4), rand);
    assert.deepEqual([next.step, next.leak.phase], ["develop", "shut"]);
    next = { ...next, dev: DEV_WAITS, devTo: DEV_WAITS };
    for (let t = 0; t < DOOR_GUARD - 0.1; t += 0.1) {
      assert.equal(press(next, rand), next, `${t} s after shutting`);
      next = run(next, 0.1);
    }
    assert.equal(press(run(next, 0.2), rand).step, "dark", "then it lifts again");
    const late = run(open, LEAK_SECONDS + 0.1);
    assert.equal(late.leak.phase, "spoiled");
    assert.equal(press(late, rand).step, "develop");
  }
});

test("after a fault the whole job again with the same film; after a pass the next photo and the next new thing", () => {
  const { s, rand } = fresh();
  const failed = press(play(s, rand, { extra: 5 }), rand);
  assert.deepEqual([failed.step, photoOf(failed), failed.ideal, failed.level], ["strip", photoOf(s), s.ideal, s.level]);
  assert.deepEqual([failed.exposed, failed.pick, failed.dev], [0, null, 0]);
  const passed = press(play(s, rand), rand);
  assert.deepEqual([passed.step, passed.level], ["strip", s.level + 1]);
  assert.notEqual(photoOf(passed), photoOf(s));
  assert.equal(passed.hanging.length, 1);
  let all = fresh(3, 0).s;
  const printed: number[] = [];
  for (let i = 0; i < DARKROOM_PHOTOS.length; i += 1) {
    printed.push(photoOf(all));
    all = press(play(all, rand), rand);
  }
  assert.equal(new Set(printed).size, DARKROOM_PHOTOS.length, "six good prints are six photos");
  assert.equal(new Set(Object.values(FIRST)).size, Object.keys(FIRST).length, "one new thing to a print");
  assert.deepEqual([photoOf(swapPhoto(s, 4)), swapPhoto(s, 4).photos.length], [4, DARKROOM_PHOTOS.length]);
});

test("slow mode slows the lamp and the tray, not the rules", () => {
  const { s, rand } = fresh();
  const lit = press(press(choose({ ...s, ideal: 2 }, 2), rand), rand);
  assert.ok(run({ ...lit, slow: true }, 2).exposed < run(lit, 2).exposed * 0.7);
});

test("reading the prints: on every photo the right one has real black and clean whites, the paler is grey, the darker is lost", () => {
  // Darkest and brightest 5 % of the six test corners, as measured from the files.
  const corners = [[0.022, 0.985], [0.101, 0.967], [0.187, 0.83], [0.27, 0.86], [0.184, 0.982], [0.018, 0.985]];
  assert.equal(corners.length, DARKROOM_PHOTOS.length);
  for (const [dark, bright] of corners) {
    const paper = paperFor([...Array(10).fill(dark), ...Array(80).fill((dark + bright) / 2), ...Array(10).fill(bright)]);
    for (let ideal = 0; ideal < TESTS; ideal += 1) {
      const tone = (light: number, i: number) => density(light, testStops(i, ideal), 60, 0, paper);
      assert.ok(tone(dark, ideal) > 0.92 && tone(bright, ideal) < 0.12, "black and white");
      const middle = (dark + bright) / 2;
      for (let i = 0; i < TESTS; i += 1) {
        if (i < ideal) assert.ok(tone(dark, i) < 0.45, `paler: ${tone(dark, i)}`);
        if (i > ideal) assert.ok(tone(middle, i) > 0.9, `darker: ${tone(middle, i)}`);
      }
    }
  }
  assert.ok(FULL_BLACK > 0.9);
});

test("the wall: kept in one number that never shrinks, missing photos first, golden frames after that", () => {
  const nothing = readWall(null);
  assert.deepEqual(nothing, { hung: 0, gold: 0, score: 0 });
  const one = hangOn(nothing, { photo: 0, verdict: "pass", score: 81 });
  const two = hangOn(one, { photo: 3, verdict: "perfect", score: 96 });
  const poor = hangOn(two, { photo: 5, verdict: "bad", score: 40 });
  assert.deepEqual(readWall(wallValue(poor)), { hung: 0b1001, gold: 0b1000, score: 96 });
  assert.ok(wallValue(two) > wallValue(one) && wallValue(one) > 0);
  assert.equal(wallValue(poor), wallValue(two));
  assert.deepEqual(joinWalls(one, two), two);
  assert.equal(countPhotos(two.hung), 2);
  const back = newDarkroom(DARKROOM_PHOTOS.length, mulberry32(4), false, two);
  assert.ok(back.photos.slice(0, 4).every((p) => !hasPhoto(two.hung, p)));
  assert.deepEqual(back.photos.slice(4), [0, 3], "the plain frame before the golden one");
  const { s, rand } = fresh();
  assert.ok(hasPhoto(play(s, rand).wall.gold, photoOf(s)));
  const allButOne = { hung: 63, gold: 63 & ~(1 << 4), score: 90 };
  assert.equal(photoOf(press(play({ ...s, wall: allButOne }, rand), rand)), 4, "the last plain frame comes round next");
});

/** Jai's lesson beside a game, as useGuide runs it. */
function led(level: number) {
  const { rand, s } = fresh(3, level);
  let state = s;
  let lesson: Lesson<DarkroomState> = lessonAfter(LESSON, { seen: [], now: null }, state);
  const words = () => {
    const step = stepNow(LESSON, lesson);
    return step && (typeof step.say === "string" ? step.say : step.say(state));
  };
  const at = () => stepNow(LESSON, lesson)?.at?.(state) ?? null;
  const to = (next: DarkroomState) => {
    state = next;
    lesson = lessonAfter(LESSON, lesson, state);
  };
  return {
    words,
    at,
    get id() {
      return stepNow(LESSON, lesson)?.id ?? null;
    },
    get state() {
      return state;
    },
    get seen() {
      return lesson.seen;
    },
    press: () => to(press(state, rand)),
    release: () => to(release(state)),
    pick: (i: number) => to(choose(state, i)),
    tap: () => to(rock(state)),
    next: () => (lesson = lessonNext(LESSON, lesson, state)),
    /** Time passes; a step that does not run holds the clock. */
    wait: (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * FPS); i += 1) {
        const step = stepNow(LESSON, lesson);
        to(tick(state, step && !step.runs ? 0 : 1 / FPS));
      }
    },
  };
}

test("lesson: the first print waits at every step, a wrong print is explained, nothing can fail", () => {
  const jai = led(0);
  assert.deepEqual([jai.id, jai.at()], ["film", "main"]);
  jai.wait(30);
  jai.press();
  assert.equal(jai.words(), DARKROOM_GUIDE.pick);
  jai.press();
  assert.equal(jai.state.step, "strip", "no print chosen, nothing happens");
  for (const [i, why] of [[0, DARKROOM_GUIDE.pale], [2, DARKROOM_GUIDE.dark]] as const) {
    jai.pick(i);
    assert.equal(jai.words(), why);
    jai.press();
    assert.equal(jai.state.step, "strip", "a wrong print goes no further");
  }
  jai.pick(1);
  assert.deepEqual([jai.id, jai.words(), jai.at()], ["use", DARKROOM_GUIDE.use, "main"]);
  jai.pick(0);
  assert.equal(jai.words(), DARKROOM_GUIDE.pale, "changing one's mind is explained too");
  jai.pick(1);
  jai.press();
  assert.deepEqual([jai.id, jai.at()], ["light", "main"]);
  jai.wait(30);
  assert.equal(jai.state.exposed, 0, "no light until the button is held");
  jai.press();
  jai.wait(1);
  assert.equal(jai.at(), "bar");
  jai.release();
  assert.deepEqual([jai.words(), jai.at()], [DARKROOM_GUIDE.more, "main"]);
  jai.press();
  jai.wait(20);
  assert.deepEqual([jai.id, jai.state.step, jai.state.dev], ["rock", "develop", 0], "the lamp stopped itself; the tray waits");
  jai.wait(30);
  jai.press();
  assert.deepEqual([jai.state.step, jai.state.dev], ["develop", 0], "a white sheet cannot be lifted");
  jai.tap();
  assert.deepEqual([jai.id, jai.words()], ["again", DARKROOM_GUIDE.again]);
  jai.wait(1.2);
  assert.ok(developed(jai.state.dev) > 0.35, "the first tap shows something");
  const { dev } = jai.state;
  jai.wait(30);
  assert.equal(jai.state.dev, dev, "it comes only with a tap");
  for (let i = 0; i < 9; i += 1) {
    jai.tap();
    jai.wait(1);
  }
  assert.deepEqual([jai.id, jai.at(), jai.state.dev], ["lift", "main", DEV_WAITS]);
  jai.wait(60);
  assert.ok(developReady(jai.state) && jai.state.dev < DEV_FOG && DEV_READY < DEV_WAITS && DEV_WAITS < DEV_FOG);
  jai.press();
  jai.wait(2);
  assert.deepEqual([jai.state.result?.verdict, jai.id], ["perfect", null]);
  assert.equal(levelOf(jai.seen), FIRST.tray);
});

test("lesson: the cat's door can be shut while Jai holds the clock", () => {
  let met = 0;
  for (let seed = 0; seed < 20; seed += 1) {
    const { rand, s } = fresh(seed, FIRST.cat);
    if (s.leak.at === null) continue;
    let state: DarkroomState = { ...s, step: "develop", leak: { ...s.leak, phase: "open", t: 0 } };
    const lesson = lessonAfter(LESSON, { seen: LESSON.filter((x) => x.id !== "cat").map((x) => x.id), now: null }, state);
    assert.equal(stepNow(LESSON, lesson)?.id, "cat");
    state = press(tick(state, 0), rand);
    assert.equal(stepNow(LESSON, lessonAfter(LESSON, lesson, state)), null);
    met += 1;
  }
  assert.ok(met > 0);
});

test("lesson: afterwards one new thing to a print, said with the clock stopped, before it matters", () => {
  assert.equal(levelOf([]), 0);
  assert.equal(levelOf(["film", "pick"]), 0, "a lesson left halfway starts over");
  const opening = LESSON.filter((s) => !s.when).map((s) => s.id);
  assert.equal(levelOf([...opening, "tray", "cat"]), FIRST.cat, "a visitor who comes back goes on from there");
  const later = LESSON.filter((s) => s.when);
  for (const level of Object.values(FIRST)) {
    const { s } = fresh(3, level);
    const steps = later.filter((step) =>
      [{ ...s, step: "expose" as const }, { ...s, step: "slide" as const }, { ...s, step: "develop" as const, leak: { ...s.leak, phase: s.leak.at === null ? ("waiting" as const) : ("open" as const) } }].some((at) => step.when!(at)),
    );
    assert.deepEqual(steps.filter((step) => step.id !== "cat" || level === FIRST.cat).map((step) => step.id), [Object.entries(FIRST).find(([, at]) => at === level)?.[0]]);
  }
  for (const say of Object.values(DARKROOM_GUIDE)) assert.ok(say.length <= 70, say);
  assert.doesNotMatch(JSON.stringify([DARKROOM_GUIDE, DARKROOM_TEXT, DARKROOM_HINTS]), /แว่น|ซีก|วินาที/, "no word of the old puzzle");
});

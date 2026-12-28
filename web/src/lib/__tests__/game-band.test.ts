/** The inn's mini-game: song, wishes, clock, sound and layout. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BAND_WISHES, rowName } from "../../data/games/band.ts";
import { PUNY_ROW8 } from "../../town/freeMove.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { contrastRatio, parseHex } from "../contrast.ts";
import { MIN_TAP, fitScale, hotspotBox } from "../../town/games/shell.ts";
import {
  EMPTY,
  FIRST_SONG,
  FIRST_WISHES,
  GRID_ROWS,
  GUESTS,
  NOTES,
  STEPS,
  TEMPOS,
  WISHES,
  askGuest,
  changed,
  dancers,
  encore,
  inParty,
  isOn,
  moveCell,
  newBand,
  newWishes,
  paint,
  playable,
  putCell,
  randomSong,
  setSong,
  stepSeconds,
  tick,
  PARTY_STEPS,
  type BandState,
  type Song,
  type WishId,
  type Wishes,
} from "../../town/games/band/logic.ts";
import { CELLS, INKS, TUNE_TILES, JAI_TURNS, LOW_CELL, layoutFor, listLayoutFor, rowHeight, rowsOf } from "../../town/games/band/renderer.ts";
import { leastEdits } from "../../town/games/band/least.ts";
import { ROOTS, TUNE_MIDI, bassMidi, beatNotes, cellNotes } from "../../town/games/band/sfx.ts";

/** "x..x...." for a row of hits, "0.2.4..." for the melody. */
const hits = (text: string) => [...text.padEnd(STEPS, ".")].map((c) => c === "x");
const song = (parts: Partial<Record<"drum" | "shaker" | "bass" | "tune", string>>): Song => ({
  drum: hits(parts.drum ?? ""),
  shaker: hits(parts.shaker ?? ""),
  bass: hits(parts.bass ?? ""),
  tune: [...(parts.tune ?? "").padEnd(STEPS, ".")].map((c) => (c === "." ? null : Number(c))),
});

const progress = (id: WishId, s: Song) => {
  const { have, need } = Object.values(WISHES).flat().find((w) => w.id === id)!.progress(s);
  return `${have}/${need}`;
};

test("wishes: each one at its limits", () => {
  const cases: [WishId, Parameters<typeof song>[0], string][] = [
    ["drum15", { drum: "x..." }, "1/2"],
    ["drum15", { drum: "x...x" }, "2/2"],
    ["drum4", { drum: "xxx" }, "3/4"],
    ["drum4", { drum: "x.x.x.x" }, "4/4"],
    ["drumRoll", { drum: "xx.xx" }, "2/3"],
    ["drumRoll", { drum: ".....xxx" }, "3/3"],
    ["drumSpread", { drum: "x.x.x" }, "3/3"],
    ["drumSpread", { drum: "x.xx.x" }, "2/3"],
    ["shakeEven", { shaker: "x.x.x" }, "0/2"],
    ["shakeEven", { shaker: ".x.....x" }, "2/2"],
    ["shake4", { shaker: "xxxx" }, "4/4"],
    ["shakeBack", { shaker: "..x..x" }, "1/2"],
    ["shakeBack", { shaker: "..x...x" }, "2/2"],
    ["shakeApart", { shaker: "x.x.x" }, "3/3"],
    ["shakeApart", { shaker: "x.x.x", drum: "x" }, "2/3"],
    ["climb", { tune: "0.24" }, "2/3"],
    ["climb", { tune: "4024" }, "3/3"],
    ["climb", { tune: "0224" }, "2/3"],
    ["fall", { tune: "..420" }, "3/3"],
    ["fall", { tune: "0123" }, "1/3"],
    ["wide", { tune: "0123" }, "1/2"],
    ["wide", { tune: "5......0" }, "2/2"],
    ["tune5", { tune: "0000" }, "4/5"],
    ["tune5", { tune: "01234" }, "5/5"],
    ["rest3", {}, "0/3"],
    ["rest3", { tune: "012344" }, "2/3"],
    ["rest3", { tune: "01234" }, "3/3"],
    ["endQuiet", {}, "0/1"],
    ["endQuiet", { tune: "0" }, "1/1"],
    ["endQuiet", { tune: "0", shaker: ".......x" }, "0/1"],
    ["hush2", { tune: "0", drum: "xxxxxxx" }, "1/2"],
    ["hush2", { tune: "0", drum: "xxxxxx" }, "2/2"],
    ["few3", { tune: "0123" }, "0/1"],
    ["few3", { tune: "012" }, "1/1"],
    ["few3", {}, "0/1"],
    ["bassDrum", { bass: "xxx", drum: "x" }, "2/3"],
    ["bassDrum", { bass: "xx", drum: "xx" }, "2/3"],
    ["bassDrum", { bass: "xxx", drum: "xx" }, "3/3"],
    ["bassApart", { bass: "xxx", drum: "...x" }, "3/3"],
    ["bassApart", { bass: "xxx", drum: "x" }, "2/3"],
    ["bassWalk", { bass: "x.x.x" }, "3/4"],
    ["bassWalk", { bass: "x.x.x.x" }, "4/4"],
    ["oneAll", { drum: "x", bass: "x", tune: "2" }, "3/4"],
    ["oneAll", { drum: "x", bass: "x", tune: "2", shaker: "x" }, "4/4"],
  ];
  for (const [id, parts, want] of cases) assert.equal(progress(id, song(parts)), want, `${id} ${JSON.stringify(parts)}`);
  for (const wish of Object.values(WISHES).flat()) assert.ok(BAND_WISHES[wish.id], wish.id);
});

// ------------------------------------------------------------------ every evening has an answer

const mixes = Array.from({ length: 4 ** 5 }, (_, i): Wishes => GUESTS.map((_g, g) => Math.floor(i / 4 ** g) % 4));

test("wishes: every mix the guests may ask for can be granted, and the ones left out cannot", () => {
  for (const w of mixes) assert.equal(Number.isFinite(leastEdits(EMPTY, w)), playable(w), `${w}`);
  assert.equal(mixes.filter((w) => !playable(w)).length, 148);
});

test("the fewest changes: what trying everything finds, no more and no less", () => {
  const cells = GRID_ROWS.flatMap((row) => Array.from({ length: STEPS }, (_, step) => ({ row, step })));
  /** Can these wishes be granted by changing `depth` cells or fewer? */
  const within = (s: Song, w: Wishes, depth: number, from = 0): boolean => {
    if (dancers(s, w).every(Boolean)) return true;
    if (depth === 0) return false;
    for (let i = from; i < cells.length; i += 1) {
      const { row, step } = cells[i];
      if (within(paint(s, row, step, !isOn(s, row, step)), w, depth - 1, i + 1)) return true;
    }
    return false;
  };
  const rand = mulberry32(21);
  let checked = 0;
  while (checked < 60) {
    const w = mixes[Math.floor(rand() * mixes.length)];
    if (!playable(w)) continue;
    const s = randomSong(rand, w);
    const least = leastEdits(s, w);
    if (least > 4) continue;
    checked += 1;
    if (least <= 3) assert.ok(within(s, w, least), `${w}: ${least} is enough`);
    assert.ok(!within(s, w, Math.min(least - 1, 3)), `${w}: fewer than ${least} is not`);
  }
  assert.equal(leastEdits(FIRST_SONG, FIRST_WISHES), 9);
});

test("clashes: the notes in a guest's way are named, and only those", () => {
  const clashes = (id: WishId, s: Song) =>
    Object.values(WISHES).flat().find((w) => w.id === id)!.clashes(s).map(({ row, step }) => `${row}${step + 1}`);
  const five = song({ shaker: "x.x.xxx", drum: "x...xx" });
  assert.equal(progress("shakeApart", five), "2/3");
  assert.deepEqual(clashes("shakeApart", five), ["shaker1", "shaker5", "shaker6"]);
  assert.deepEqual(clashes("bassApart", song({ bass: "xx", drum: ".x" })), ["bass2"]);
  assert.deepEqual(clashes("drumSpread", song({ drum: "x.xx.x" })), ["drum3", "drum4"]);
  assert.deepEqual(clashes("endQuiet", song({ tune: ".......2", bass: ".......x" })), ["28", "bass8"]);
  assert.deepEqual(clashes("shakeApart", song({ shaker: "xxx" })), []);
  assert.deepEqual(clashes("climb", five), []);
});

test("evenings: the first is easy, each new one changes every wish and sits people down", () => {
  assert.ok(playable(FIRST_WISHES));
  assert.deepEqual(dancers(FIRST_SONG, FIRST_WISHES), [false, false, false, false, false]);
  const rand = mulberry32(4);
  for (let round = 0; round < 40; round += 1) {
    const tuneful = randomSong(rand, FIRST_WISHES);
    let wishes: Wishes = FIRST_WISHES;
    for (let houses = 1; houses < 6; houses += 1) {
      const next = newWishes(rand, wishes, tuneful, houses);
      assert.ok(playable(next));
      next.forEach((w, g) => assert.notEqual(w, wishes[g]));
      assert.ok(dancers(tuneful, next).filter((d) => !d).length >= 2);
      if (houses === 1) assert.ok(next.every((w) => w < 3), "nothing tricky on the second song");
      wishes = next;
    }
  }
});

test("dice: always a tune, never a full house by itself, usually one or two guests", () => {
  const rand = mulberry32(8);
  let pleased = 0;
  for (let i = 0; i < 400; i += 1) {
    const s = randomSong(rand, FIRST_WISHES);
    const up = dancers(s, FIRST_WISHES).filter(Boolean).length;
    assert.ok(up < GUESTS.length && s.tune.some((n) => n !== null));
    pleased += up;
  }
  assert.ok(pleased / 400 > 0.5 && pleased / 400 < 3, `${pleased / 400}`);
});

// ------------------------------------------------------------------ playing

const winning = song({ drum: "x...x", shaker: ".x.x", bass: "x.x.x", tune: "024" });

test("grid: one note a step, cells go on and off, the arrows reach all of it", () => {
  let s = paint(EMPTY, 2, 3, true);
  s = paint(s, 4, 3, true);
  assert.equal(s.tune[3], 4);
  assert.ok(!isOn(s, 2, 3));
  assert.equal(paint(s, 4, 3, true), s, "no change, no new song");
  assert.equal(paint(s, 4, 3, false).tune[3], null);
  for (const row of GRID_ROWS) assert.ok(isOn(paint(EMPTY, row, 7, true), row, 7));
  let at: BandState = newBand();
  const all = GRID_ROWS.map((_, i) => i);
  const seen = new Set<string>();
  for (let i = 0; i < GRID_ROWS.length * STEPS; i += 1) {
    seen.add(`${at.row},${at.step}`);
    at = moveCell(at, 1, i % STEPS === STEPS - 1 ? 1 : 0, all);
  }
  assert.equal(seen.size, GRID_ROWS.length * STEPS);
});

test("playing about before the first song costs nothing: dice, clear and a note taken back are free", () => {
  let state = newBand();
  for (const seed of [1, 2, 3]) state = setSong(state, randomSong(mulberry32(seed), state.wishes));
  assert.ok(!state.full);
  state = setSong(state, EMPTY);
  state = putCell(putCell(state, 0, 0, true), 0, 0, false);
  state = setSong(state, winning);
  assert.ok(state.full);
  assert.equal(state.edits, changed(newBand().song, winning));
  const at = state.edits;
  assert.equal(setSong(state, EMPTY).edits, at, "and nothing after the party moves it");
});

test("a full house: once, with a party, and the encore keeps the tune", () => {
  let state = newBand();
  let edits = 0;
  for (const [r, row] of GRID_ROWS.entries()) {
    for (let step = 0; step < STEPS; step += 1) {
      if (!isOn(winning, row, step) || isOn(state.song, row, step)) continue;
      const before = state;
      state = putCell(state, r, step, true);
      edits += 1;
      if (!state.full) assert.ok(!dancers(state.song, state.wishes)[state.asked] || before.asked === state.asked);
    }
  }
  assert.ok(state.full && state.playing && inParty(state));
  assert.equal(state.houses, 1);
  assert.equal(state.edits, edits);
  const tapped = putCell(state, 0, 7, true);
  assert.equal(tapped.houses, 1, "more notes do not count the same evening twice");
  assert.ok(!inParty({ ...state, beat: state.partyFrom + PARTY_STEPS }));
  const next = encore(state, mulberry32(1));
  assert.equal(next.song, state.song);
  assert.ok(!next.full && next.edits === 0);
  assert.ok(!dancers(next.song, next.wishes)[next.asked], "it asks for someone still sitting");
  assert.equal(encore(newBand(), mulberry32(1)).wishes, FIRST_WISHES, "no encore before the house is full");
  // What counts is how far the tune ends from the one they heard, not the taps on the way.
  const cleared = setSong({ ...next }, EMPTY);
  assert.equal(cleared.edits, 9 + 1);
  assert.equal(changed(winning, winning), 0);
  assert.equal(changed(winning, paint(winning, 4, 0, true)), 1, "a note moved on its step is one change");
  // Clearing the grid is allowed at any time: everyone just sits down.
  assert.deepEqual(dancers(setSong(newBand(), EMPTY).song, FIRST_WISHES), GUESTS.map(() => false));
  assert.equal(askGuest(state, 3).asked, 3);
});

test("clock: the same beats at 30, 60 and 120 frames a second, and a stop keeps the place", () => {
  for (let tempo = 0; tempo < TEMPOS.length; tempo += 1) {
    const counts = [30, 60, 120].map((fps) => {
      let state: BandState = { ...newBand(), tempo };
      const heard: number[] = [];
      for (let i = 0; i < fps * 8; i += 1) {
        state = tick(state, 1 / fps, (s, late) => {
          heard.push(s.beat);
          assert.ok(late >= 0 && late < 1 / fps + 1e-9);
        });
      }
      heard.forEach((beat, i) => assert.equal(beat, i + 1, "no beat lost or doubled"));
      return state.beat;
    });
    const expected = Math.floor(8 / stepSeconds(tempo) + 1e-6);
    for (const n of counts) assert.ok(Math.abs(n - expected) <= 1, `${counts} for ${expected}`);
  }
  const stopped = { ...newBand(), beat: 5, into: 0.1, playing: false };
  assert.equal(tick(stopped, 1, () => assert.fail("silent")), stopped);
  assert.equal(tick({ ...stopped, playing: true }, 0.01, () => {}).beat, 5);
});

// ------------------------------------------------------------------ sound

test("sound: every beat stays quiet enough, in range and in key", () => {
  const rand = mulberry32(12);
  const scale = new Set([0, 2, 4, 5, 7, 9, 11]);
  let loudest = 0;
  for (let i = 0; i < 200; i += 1) {
    const s = i === 0 ? winning : randomSong(rand, FIRST_WISHES);
    const full = i % 2 === 0;
    const state: BandState = { ...newBand(), song: s, full, partyFrom: 0 };
    for (let beat = 0; beat < 32; beat += 1) {
      const notes = beatNotes(state, beat);
      loudest = Math.max(loudest, notes.filter((n) => !n.at).reduce((sum, n) => sum + n.g, 0));
      for (const n of notes) {
        assert.ok(n.d <= 0.4 && n.g > 0 && n.g <= 0.1);
        if (n.wave !== "noise") assert.ok(n.f >= 60 && n.f <= 2700);
      }
    }
  }
  assert.ok(loudest < 0.62, `${loudest}`);
  for (let beat = 0; beat < 32; beat += 1) assert.ok(scale.has(bassMidi(beat) % 12), "the bass stays in C major");
  for (const root of ROOTS) assert.ok(root >= 45, "a phone's speaker can play it");
  for (let note = 0; note < NOTES; note += 1) assert.ok(cellNotes(note as 0, 0).length > 0);
  assert.equal(new Set([0, 1, 2, 3, 4, 5].map((n) => cellNotes(n as 0, 0)[0].f)).size, NOTES);
});

test("sound: each guest who dances is heard, and the last one missing is announced", () => {
  const lone = (parts: Parameters<typeof song>[0], wishes: Wishes) => {
    const state = { ...newBand(), song: song(parts), wishes };
    return Array.from({ length: 32 }, (_, b) => beatNotes(state, b).length).reduce((a, b) => a + b, 0);
  };
  // The same drums please the warrior with one wish and not with another.
  assert.ok(lone({ drum: "x...x" }, [0, 0, 0, 0, 0]) > lone({ drum: "x...x" }, [1, 0, 0, 0, 0]));
  const four = { ...newBand(), song: { ...winning, shaker: EMPTY.shaker } };
  assert.equal(dancers(four.song, four.wishes).filter(Boolean).length, 4);
  assert.ok(beatNotes(four, 7).some((n) => n.wave === "noise"), "a roll before the last guest");
});

test("melody: the rows are 1 2 3 5 6 8 of the major pentatonic, the high root on top, each in tune with its own name and colour", () => {
  assert.deepEqual(TUNE_MIDI.map((midi) => midi - TUNE_MIDI[0]), [0, 2, 4, 7, 9, 12]);
  assert.equal(GRID_ROWS[0], NOTES - 1);
  const notes = Array.from({ length: NOTES }, (_, n) => n as 0);
  assert.equal(new Set(notes.map(rowName)).size, NOTES);
  assert.equal(new Set(notes.map((n) => TUNE_TILES[n].join())).size, NOTES);
  for (const n of notes) for (const { f } of cellNotes(n, 0)) assert.ok(Math.abs(f - 440 * 2 ** ((TUNE_MIDI[n] - 69) / 12)) < 0.01);
  assert.equal(TUNE_MIDI.length, NOTES);
  // The sixth note counts like the others: it climbs, it is the highest, it is one change.
  assert.equal(progress("climb", song({ tune: "345" })), "3/3");
  assert.equal(progress("wide", song({ tune: "0.4" })), "1/2");
  assert.equal(leastEdits(song({ tune: "0.4" }), FIRST_WISHES.map((w, g) => (GUESTS[g] === "mage" ? 1 : w))) - leastEdits(song({ tune: "0.5" }), FIRST_WISHES.map((w, g) => (GUESTS[g] === "mage" ? 1 : w))), 1);
  const rand = mulberry32(3);
  assert.ok(Array.from({ length: 60 }, () => randomSong(rand, FIRST_WISHES)).some((s) => s.tune.includes(NOTES - 1)), "the dice throw it too");
});

// ------------------------------------------------------------------ layout

test("Jai only dances in directions his sheet is dressed for", () => {
  for (const facing of JAI_TURNS) assert.equal(PUNY_ROW8[facing] % 2, 0, facing);
});

test("the signs that name an empty row stand out on every kind of cell", () => {
  for (const kind of ["tune", "shaker", "bass", "drum"] as const) {
    for (const [where, fill] of Object.entries(CELLS)) {
      const ratio = contrastRatio(parseHex(INKS[kind].ghost), parseHex(fill));
      assert.ok(ratio >= 3, `${kind} on ${where}: ${ratio}`);
    }
  }
});

test("layout: all six notes in sight at once, cells of 44 px, a little lower only where the window is", () => {
  const views: [number, number, number][] = [
    [390, 844, 3], [390, 844, 2], [390, 664, 3], [412, 780, 2.625], [360, 740, 3], [360, 640, 2], [320, 568, 2],
    [844, 390, 3], [740, 360, 3], [768, 1024, 2], [1024, 768, 1], [800, 1280, 2], [1280, 800, 1], [1366, 650, 1], [1920, 1080, 1],
  ];
  const roomy = new Set([768, 1024, 800, 1280, 1920]);
  for (const [w, h, dpr] of views) {
    for (const choose of [layoutFor, listLayoutFor]) {
      const layout = choose({ w, h }, dpr);
      assert.equal(choose({ w, h }, dpr), layout, "one object per window size");
      const low = h <= 480;
      const room = low ? { w: w - Math.min(380, w / 2), h: h - 60 } : { w, h: h - (layout.list ? 270 : 222) };
      const css = fitScale(room, layout, dpr) / dpr;
      const name = `${w}x${h}@${dpr}: ${css}`;
      for (const tab of ["tune", "beat"] as const) {
        const rowH = rowHeight(layout, tab);
        assert.ok(layout.cellW * css >= (w < 412 && w !== 390 && w !== 360 ? 40 : 43.9), name);
        // Six notes to reach: in the smallest picture a cell may be a little lower, never the notes fewer.
        assert.ok(rowH * css >= (tab === "beat" && layout.tabs ? 43.9 : LOW_CELL - 0.1), name);
        if (roomy.has(w)) assert.ok(rowH * css >= 43.9, name);
        const last = { x: layout.grid.x + 7 * layout.cellW, y: layout.grid.y + (rowsOf(layout, tab).length - 1) * rowH };
        assert.ok(last.x + layout.cellW <= layout.w && last.y + rowH <= layout.h, name);
        const box = hotspotBox({ ...last, w: layout.cellW, h: rowH }, layout, css, LOW_CELL);
        assert.ok(box.w >= 39.9 && box.h >= LOW_CELL - 0.1);
      }
    }
  }
  assert.ok(listLayoutFor({ w: 390, h: 844 }, 3).list && !listLayoutFor({ w: 390, h: 844 }, 3).tabs);
  assert.ok(!listLayoutFor({ w: 320, h: 568 }, 2).list, "no room: one wish at a time");
  assert.ok(!layoutFor({ w: 390, h: 844 }, 3).tabs && !layoutFor({ w: 360, h: 740 }, 3).tabs);
  assert.ok(layoutFor({ w: 844, h: 390 }, 3).tabs);
  assert.equal(MIN_TAP, 44);
});

test("a mouse click in the window never leaves Space on what was clicked: guests on the picture, side buttons, tabs", () => {
  const shell = readFileSync(new URL("../../components/town/games/GameShell.tsx", import.meta.url), "utf8");
  const spots = shell.slice(shell.indexOf("data-spot="));
  assert.match(spots, /onMouseDown=\{\(e\) => \{\s*if \([^\n]*\) e\.preventDefault\(\);/, "spots keep the main button focused");
  assert.ok(!/onMouseDown=\{spot\.tab === false \? /.test(shell), "and not only the cells: a guest clicked once took every Space after it");
});

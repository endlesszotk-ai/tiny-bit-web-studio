/** Jai's guided first song in the inn. */
import test from "node:test";
import assert from "node:assert/strict";
import { BAND_GUIDE } from "../../data/games/band.ts";
import { lessonAfter, lessonNext, lessonSkip, stepNow, type Lesson } from "../../town/games/guide.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { FIRST_WISHES, GRID_ROWS, GUESTS, dancers, isOn, newBand, putCell, randomSong, setSong, tick, type BandState } from "../../town/games/band/logic.ts";
import { layoutFor, listLayoutFor, type Tab } from "../../town/games/band/renderer.ts";
import { LESSON, nextCell, tabFor, targetRect } from "../../town/games/band/lesson.ts";

const NONE: Lesson<BandState> = { seen: [], now: null };
const touch = (s: BandState, cell: { row: (typeof GRID_ROWS)[number]; step: number }) => putCell(s, GRID_ROWS.indexOf(cell.row), cell.step, true);
const sayOf = (s: BandState, lesson: Lesson<BandState>): string => {
  const step = stepNow(LESSON, lesson)!;
  return typeof step.say === "string" ? step.say : step.say(s);
};
/** Letters that take room on a line: Thai marks above and below do not. */
const width = (text: string) => text.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, "").length;

/** Does what is pointed at until only the player's own part is left; every sentence on the way. */
function follow(state: BandState): { state: BandState; lesson: Lesson<BandState>; said: string[]; touches: Record<string, number> } {
  let lesson = lessonAfter(LESSON, NONE, state);
  const said: string[] = [];
  const touches: Record<string, number> = {};
  for (let i = 0; i < 20 && lesson.now && lesson.now.id !== "alone"; i += 1) {
    const step = stepNow(LESSON, lesson)!;
    said.push(sayOf(state, lesson));
    if (step.next) {
      lesson = lessonNext(LESSON, lesson, state);
      continue;
    }
    const at = step.at!(state) as { row: (typeof GRID_ROWS)[number]; step: number };
    assert.equal(isOn(state.song, at.row, at.step), false, "never points at a note that is there");
    touches[step.id] = (touches[step.id] ?? 0) + 1;
    state = touch(state, at);
    lesson = lessonAfter(LESSON, lesson, state);
  }
  return { state, lesson, said, touches };
}

test("lesson: from the first song, one touch for the drum, two for the shaker, three for the tune, then the last guest alone", () => {
  const { state, lesson, said, touches } = follow(newBand());
  assert.deepEqual(touches, { drum: 1, shaker: 2, tune: 3 });
  assert.equal(lesson.now?.id, "alone");
  assert.equal(dancers(state.song, state.wishes).filter(Boolean).length, GUESTS.length - 1);
  assert.ok(said.includes(BAND_GUIDE.tuneUpCat), "the cat gets up with the first note, and Jai says why");
  assert.ok(!said.includes(BAND_GUIDE.tuneUp));
  // The last one is the player's: any change of the song takes the words away.
  assert.equal(stepNow(LESSON, lesson)?.next, undefined, "no second thing to press beside the row");
  assert.equal(lessonAfter(LESSON, lesson, touch(state, { row: "bass", step: 0 })).now, null);
});

test("lesson: whatever the dice put there, the pointed cells make that guest dance in at most three touches", () => {
  const rand = mulberry32(11);
  for (let i = 0; i < 400; i += 1) {
    const start = setSong(newBand(), randomSong(rand, FIRST_WISHES));
    for (const id of ["warrior", "archer", "mage"] as const) {
      const guest = GUESTS.indexOf(id);
      let state = start;
      let n = 0;
      while (!dancers(state.song, state.wishes)[guest]) {
        const cell = nextCell(state, guest);
        assert.ok(cell && (n += 1) <= 3, `${id}: ${JSON.stringify(state.song)}`);
        state = touch(state, cell);
      }
    }
    const { lesson } = follow(start);
    assert.ok(lesson.now === null || lesson.now.id === "alone");
  }
});

test("lesson: the music plays on while Jai talks, and it can be skipped at every step", () => {
  const state = newBand();
  assert.ok(LESSON.every((step) => step.runs));
  assert.ok(tick(state, 1, () => undefined).beat > state.beat);
  for (let i = 0; i < LESSON.length; i += 1) {
    const over = lessonSkip(LESSON, { seen: LESSON.slice(0, i).map((s) => s.id), now: { id: LESSON[i].id, from: state } });
    assert.equal(over.now, null);
    assert.equal(lessonAfter(LESSON, over, state), over, "and nothing more comes");
  }
});

test("lesson: every sentence fits three lines beside Jai on a 360 px phone", () => {
  // 26 letters a line, measured in the browser at 360x740 (2026-12-25).
  const { state, lesson, said } = follow(newBand());
  const more = [BAND_GUIDE.loopSilent, BAND_GUIDE.tuneUp, sayOf(state, lesson)];
  for (const text of [...said, ...more]) assert.ok(width(text) <= 72, `${width(text)}: ${text}`);
});

test("lesson: what is pointed at stands on the picture, on the tab that shows it", () => {
  for (const make of [layoutFor, listLayoutFor]) {
    for (const [w, h] of [[390, 500], [360, 430], [320, 320], [420, 300], [1280, 600]] as const) {
      const layout = make({ w, h }, 2);
      let state = newBand();
      let lesson = lessonAfter(LESSON, NONE, state);
      while (lesson.now) {
        const step = stepNow(LESSON, lesson)!;
        const target = step.at!(state)!;
        assert.notEqual(target, "main");
        if (target === "main") return;
        const tab: Tab = tabFor(target) ?? "beat";
        const r = targetRect(layout, tab, target);
        assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.x + r.w <= layout.w + 0.01 && r.y + r.h <= layout.h + 0.01, `${step.id} at ${w}x${h}: ${JSON.stringify(r)}`);
        if (step.id === "alone") break;
        if (!step.next) state = touch(state, target as { row: (typeof GRID_ROWS)[number]; step: number });
        lesson = step.next ? lessonNext(LESSON, lesson, state) : lessonAfter(LESSON, lesson, state);
      }
    }
  }
});

/** Jai's drill before the first Bug Hunt. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLASS_STATS } from "../../town/bugHunt/classKit.ts";
import { DRILL, DRILL_TEXT, newDrill, type DrillState } from "../../town/bugHunt/lesson.ts";
import { lessonAfter, lessonNext, lessonSkip, stepNow, type Lesson } from "../../town/games/guide.ts";

const start: Lesson<DrillState> = { seen: [], now: null };

test("drill: walk, attack, dash, dodge, charge, each done once, then the bugs wait for a press", () => {
  let state = newDrill(true, 2);
  let lesson = lessonAfter(DRILL, start, state);
  const does = (change: Partial<DrillState>) => {
    state = { ...state, ...change };
    lesson = lessonAfter(DRILL, lesson, state);
    return lesson.now?.id;
  };
  assert.equal(does({ walked: 1 }), "walk", "a nudge is no walk");
  assert.equal(does({ dashes: 1 }), "walk", "each thing in its turn");
  assert.equal(does({ walked: 2 }), "attack");
  assert.equal(does({ swings: 1 }), "dash");
  const dash = DRILL.find(({ id }) => id === "dash")!.say as (s: DrillState) => string;
  assert.notEqual(dash({ ...state, walled: true }), dash(state), "facing a wall: told to walk away before pressing");
  for (const touch of [true, false]) assert.match(dash({ ...state, touch, walled: true }), touch ? /แดช/ : /Shift/);
  assert.equal(does({ dashes: 2 }), "dodge");
  assert.equal(does({ dodges: 1 }), "charge");
  assert.equal(does({ swings: 2, early: true }), "charge", "let go too early: hold on");
  assert.equal(does({ charges: 1 }), "ready");
  assert.equal(does({ swings: 9, dashes: 9, charges: 9, walked: 99 }), "ready", "never by the clock or by playing on");
  assert.equal(lessonNext(DRILL, lesson, state).now, null);
});

test("drill: it can be skipped at every step", () => {
  for (const { id } of DRILL) {
    const at: Lesson<DrillState> = { seen: DRILL.slice(0, DRILL.findIndex((s) => s.id === id)).map((s) => s.id), now: { id, from: newDrill(false, 2) } };
    const over = lessonSkip(DRILL, at);
    assert.equal(over.now, null);
    assert.equal(lessonAfter(DRILL, over, newDrill(false, 2)).now, null);
  }
});

test("drill: keys only for who has keys, the hero's own hold, short enough to read at a glance", () => {
  for (const touch of [true, false]) {
    for (const { chargeSeconds } of Object.values(CLASS_STATS)) {
      const state = newDrill(touch, chargeSeconds, true);
      const words = DRILL.map((step) => (typeof step.say === "string" ? step.say : step.say(state)));
      for (const text of words) assert.ok(text.length <= 62, text);
      assert.equal(/ X | C |Shift|ลูกศร/.test(words.join(" ")), !touch);
      assert.ok(words[4].includes(`${chargeSeconds} วิ`));
      assert.ok(DRILL_TEXT.early(chargeSeconds).includes(`${chargeSeconds} วิ`));
    }
  }
  assert.match(DRILL_TEXT.ready(true), /โล่/);
  assert.doesNotMatch(DRILL_TEXT.ready(false), /โล่/, "only who has shields hears of them");
  assert.equal(stepNow(DRILL, lessonAfter(DRILL, start, newDrill(true, 2)))?.at?.(newDrill(true, 2)), "stick");
});

test("drill: no bug comes while it is on, and a loss starts the whole hunt over", () => {
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /questFighting\(questRef\.current\) && !frozen && !drillOnRef\.current\) \{\s*const qnow[\s\S]{0,300}startWave1/);
  assert.match(scene, /const again = questRef\.current === "victory";/);
});

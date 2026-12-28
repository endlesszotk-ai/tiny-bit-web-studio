/**
 * Habit definitions and moveAt invariants for the lantern festival fishing game.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FISH } from "../../town/games/fishing/fish.ts";
import {
  HABIT_BEATS,
  HABITS_OF,
  WARN_SECONDS,
  isFight,
  moveAt,
  type Habit,
  type Move,
} from "../../town/games/fishing/habits.ts";

const ALL_HABITS: readonly Habit[] = ["steady", "dart", "dive", "leap", "bluff"];
const ALL_MOVES: readonly Move[] = ["calm", "run", "dart", "dive", "leap", "tired"];

test("every fish has habits, all five habits are used, and tier 1 uses only steady or dart", () => {
  const used = new Set<Habit>();
  for (const fish of FISH) {
    const habits = HABITS_OF[fish.id];
    assert.ok(Array.isArray(habits) && habits.length > 0, `${fish.id} has no habits`);
    for (const h of habits) {
      assert.ok(ALL_HABITS.includes(h), `${fish.id} has unknown habit ${h}`);
      used.add(h);
      if (fish.tier === 1) {
        assert.ok(h === "steady" || h === "dart", `tier 1 fish ${fish.id} uses ${h}`);
      }
    }
  }
  for (const h of ALL_HABITS) {
    assert.ok(used.has(h), `habit ${h} is not used by any fish`);
    assert.ok(HABIT_BEATS[h].length > 0, `habit ${h} has no beats`);
  }
});

test("moveAt always returns a valid move over 60s; warn precedes every fight and never occurs during one", () => {
  const dt = 1 / 60;
  const cases: readonly { name: string; habits: readonly Habit[]; rest: number; fight: number }[] = [
    ...ALL_HABITS.map((h) => ({ name: h, habits: [h], rest: 1.8, fight: 1.1 })),
    { name: "moondragon", habits: HABITS_OF.moondragon, rest: 1.1, fight: 1.0 },
    { name: "lanternfish", habits: HABITS_OF.lanternfish, rest: 1.1, fight: 1.0 },
  ];

  for (const c of cases) {
    let prevFight = false;
    let prevWarn = false;
    for (let stepIdx = 0; stepIdx <= 60 * 60; stepIdx += 1) {
      const t = stepIdx * dt;
      const cur = moveAt(c.habits, c.rest, c.fight, t);
      assert.ok(ALL_MOVES.includes(cur.move), `${c.name} invalid move at t=${t}`);
      assert.ok(Number.isFinite(cur.since) && cur.since >= 0, `${c.name} invalid since at t=${t}`);
      const fighting = isFight(cur.move);
      if (fighting) {
        assert.equal(cur.warn, false, `${c.name} warned during fight (${cur.move}) at t=${t}`);
        if (stepIdx > 0 && !prevFight) {
          assert.equal(prevWarn, true, `${c.name} entered fight (${cur.move}) at t=${t} without warning`);
        }
      }
      prevFight = fighting;
      prevWarn = cur.warn;
    }
  }
});

test("moveAt runs two habits in order and warns within WARN_SECONDS before the next fight", () => {
  const rest = 1.1;
  const fight = 1.0;
  const pair: readonly Habit[] = ["dive", "leap"];
  // dive: calm (1.375), dive (1.35) => 2.725
  // leap: calm (0.88), leap (0.5), calm (0.385), leap (0.5) => 2.265
  assert.equal(moveAt(pair, rest, fight, 0.1).move, "calm");
  assert.equal(moveAt(pair, rest, fight, 1.375 - WARN_SECONDS / 2).warn, true);
  assert.equal(moveAt(pair, rest, fight, 1.5).move, "dive");
  assert.equal(moveAt(pair, rest, fight, 2.8).move, "calm");
  assert.equal(moveAt(pair, rest, fight, 3.7).move, "leap");
  assert.equal(moveAt(pair, rest, fight, 4.2).move, "calm");
  assert.equal(moveAt(pair, rest, fight, 4.6).move, "leap");
  // Loops back to dive's calm after 4.99s.
  assert.equal(moveAt(pair, rest, fight, 5.1).move, "calm");
});

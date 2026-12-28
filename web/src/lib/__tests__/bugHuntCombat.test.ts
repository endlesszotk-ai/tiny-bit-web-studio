import assert from "node:assert/strict";
import test from "node:test";
import { COFFEE_AFTER_BEAT, COFFEE_ARRIVE_BEAT, COFFEE_RUN_SPEED, HEARTS_MAX, HIT_INVULN, coffeeDue, healHeart, newHearts, pendingChargeAction, releaseDuringDash } from "../../town/bugHunt/combat.ts";
import { fightDiag } from "../../town/bugHunt/diag.ts";
import { createFreeHero } from "../../town/freeMove.ts";

test("charge release: queued during a dash, fired otherwise", () => {
  assert.equal(releaseDuringDash(true), "queue");
  assert.equal(releaseDuringDash(false), "fire");
});

test("pending charge: fires on land, drops on stop or defeat, keeps while running", () => {
  assert.equal(pendingChargeAction({ kind: "land" }, false), "fire");
  assert.equal(pendingChargeAction({ kind: "stop" }, false), "drop");
  assert.equal(pendingChargeAction({ kind: "run", want: "left" }, false), "keep");
  assert.equal(pendingChargeAction(null, false), "keep");
  assert.equal(pendingChargeAction({ kind: "land" }, true), "drop");
});

test("healHeart: +1 heart, capped, grants safety, never revives", () => {
  assert.deepEqual(healHeart({ left: 1, safeUntil: 0 }, 5), { left: 2, safeUntil: 5 + HIT_INVULN });
  assert.equal(healHeart({ left: HEARTS_MAX, safeUntil: 0 }, 5).left, HEARTS_MAX);
  assert.equal(healHeart({ left: 1, safeUntil: 20 }, 5).safeUntil, 20);
  assert.deepEqual(healHeart({ left: 0, safeUntil: 0 }, 5), { left: 0, safeUntil: 0 });
});

test("coffeeDue: only the first drop to the last heart", () => {
  assert.equal(coffeeDue(2, 1, false), true);
  assert.equal(coffeeDue(2, 1, true), false);
  assert.equal(coffeeDue(3, 2, false), false);
  assert.equal(coffeeDue(1, 0, false), false);
});

test("scene: coffee state resets with the fight and uses Jai's line", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const reset = scene.slice(scene.indexOf("const resetCombat"), scene.indexOf("const startQuest"));
  assert.match(reset, /coffeeGivenRef\.current = false/);
  assert.match(reset, /coffeeRef\.current = null/);
  assert.match(scene, /JAI_COFFEE_LINE/);
});

test("coffee constants: a calm cutscene run and short beats", () => {
  assert.ok(COFFEE_RUN_SPEED > 0 && COFFEE_RUN_SPEED < 14, "calmer than Jai's rush (14)");
  for (const beat of [COFFEE_ARRIVE_BEAT, COFFEE_AFTER_BEAT]) assert.ok(beat > 0 && beat < 1);
});

test("scene: the coffee is a cutscene with a normal Jai text box (Owner, 2026-12-19)", async () => {
  const { readFileSync } = await import("node:fs");
  const scene = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  assert.ok(scene.includes("cutscene: Boolean(coffeeRef.current)"), "the cutscene freezes the fight");
  assert.ok(scene.includes("text: JAI_COFFEE_LINE"), "the line is a text box");
  assert.ok(!scene.includes('setQuestNotice("จ๋าย: " + JAI_COFFEE_LINE)'), "no floating notice any more");
  const close = scene.slice(scene.indexOf("const closeDialog"), scene.indexOf("// ------------------------------------------------------- Jai's welcome"));
  assert.ok(close.includes("coffee") && close.includes('"fly"'), "closing the coffee box sends the cup");
});

test("?diag=1 describes the fight as JSON and needs no world", () => {
  const hero = createFreeHero({ x: 18, y: 14 }, "down");
  const idle = JSON.parse(fightDiag("town", 0, hero, newHearts(), null));
  assert.deepEqual(idle.hero, { x: 18, y: 14, facing: "down" });
  assert.equal(idle.boss, null);
  assert.deepEqual(idle.bugs, []);
  assert.equal(idle.hearts, newHearts().left);
});

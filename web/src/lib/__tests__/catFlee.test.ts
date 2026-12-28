import assert from "node:assert/strict";
import test from "node:test";
import { CAT_WANDER } from "../../town/townLogic.ts";
import { CAT_FLEE_SPEED, catFleeDir } from "../../town/bugHunt/catFlee.ts";

const zone = { x0: 0, y0: 0, x1: 10, y1: 10 };
const open = () => false;

test("no bug within 3 tiles: the cat does not flee", () => {
  assert.equal(catFleeDir({ x: 5, y: 5 }, [{ x: 9, y: 5 }], zone, open), null);
  assert.equal(catFleeDir({ x: 5, y: 5 }, [], zone, open), null);
});

test("a bug on the left sends the cat right, a bug above sends it down", () => {
  assert.equal(catFleeDir({ x: 5, y: 5 }, [{ x: 3, y: 5 }], zone, open), "right");
  assert.equal(catFleeDir({ x: 5, y: 5 }, [{ x: 5, y: 3 }], zone, open), "down");
});

test("a blocked escape tile picks the other best free tile", () => {
  const blocked = (x: number, y: number) => x === 6 && y === 5;
  const dir = catFleeDir({ x: 5, y: 5 }, [{ x: 3, y: 5 }], zone, blocked);
  assert.ok(dir === "up" || dir === "down");
  assert.equal(dir, "up");
});

test("a cornered cat never runs toward the bug", () => {
  // Cat in the corner (0,0), bug at (2,0): left/up are outside the zone, right is closer.
  assert.equal(catFleeDir({ x: 0, y: 0 }, [{ x: 2, y: 0 }], zone, open), "down");
  // Bug on the only open side with the other way walled off.
  const walled = (x: number, y: number) => x === 0 && y === 1;
  assert.equal(catFleeDir({ x: 0, y: 0 }, [{ x: 2, y: 0 }], zone, walled), null);
});

test("never leaves the zone", () => {
  for (const cat of [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }]) {
    for (const bug of [{ x: 1, y: 1 }, { x: 9, y: 9 }, { x: 1, y: 9 }, { x: 9, y: 1 }]) {
      const dir = catFleeDir(cat, [bug], zone, open);
      if (!dir) continue;
      const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      const x = cat.x + v[0];
      const y = cat.y + v[1];
      assert.ok(x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1);
    }
  }
});

test("fleeing is twice the stroll speed", () => {
  assert.equal(CAT_FLEE_SPEED, 2 * CAT_WANDER.speed);
});

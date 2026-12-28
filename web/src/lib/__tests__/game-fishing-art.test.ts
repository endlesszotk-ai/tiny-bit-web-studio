/**
 * Pixel art, layout geometry, renderer safety, and SFX checks for the lantern
 * festival fishing mini-game (docs/FESTIVAL_FISHING_DESIGN.md sections 2-5).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FISH, NEW_FISH_BOOK, type FishTrip } from "../../town/games/fishing/fish.ts";
import { FISH_ART, FISH_COLORS } from "../../town/games/fishing/fishArt.ts";
import {
  CAST_SECONDS,
  CLOSE_AIM_DIST,
  REVEAL_SECONDS,
  newFishing,
  press,
  step,
  type FishingState,
} from "../../town/games/fishing/logic.ts";
import {
  drawFishing,
  layoutOf,
  pickRect,
  type FishingPick,
} from "../../town/games/fishing/renderer.ts";
import { SFX } from "../../town/games/fishing/sfx.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import type { Layer } from "../../town/games/layer.ts";

const TRIP: FishTrip = { season: "spring", time: "day", afterFestival: false };
const STAGES = [
  { w: 144, h: 146 },
  { w: 160, h: 226 },
  { w: 340, h: 150 },
  { w: 720, h: 146 },
  { w: 720, h: 240 },
] as const;

test("FISH_ART has all 12 distinct fish within 22x10 with valid colours", () => {
  assert.equal(FISH.length, 12);
  const seen = new Set<string>();
  for (const f of FISH) {
    const art = FISH_ART[f.id];
    assert.ok(art, `missing art for ${f.id}`);
    assert.ok(art.w >= 1 && art.w <= 22, `${f.id} width ${art.w}`);
    assert.ok(art.h >= 1 && art.h <= 10, `${f.id} height ${art.h}`);
    assert.equal(art.rows.length, art.h);
    for (const row of art.rows) {
      assert.equal(row.length, art.w, `${f.id} row width mismatch`);
      for (const ch of row) {
        if (ch !== ".") {
          assert.ok(FISH_COLORS[ch], `${f.id} unknown colour key ${ch}`);
        }
      }
    }
    const sig = art.rows.join("\n");
    assert.ok(!seen.has(sig), `duplicate fish art for ${f.id}`);
    seen.add(sig);
  }
});

test("layoutOf and pickRect stay integer and inside every stage size", () => {
  for (const stage of STAGES) {
    const L = layoutOf(stage);
    const ints = [
      L.cx,
      L.far,
      L.near,
      L.laneW,
      L.laneL,
      L.lane,
      L.ringR,
      L.hero.x,
      L.hero.y,
      L.bueng.x,
      L.bueng.y,
      L.hand.x,
      L.hand.y,
      L.rodTip.x,
      L.rodTip.y,
      L.land.x,
      L.land.y,
      L.bar.x,
      L.bar.y,
      L.bar.w,
      L.bar.h,
      L.laneX(0),
      L.laneX(0.5),
      L.laneX(1),
    ];
    for (const v of ints) {
      assert.ok(Number.isInteger(v), `non-integer layout value ${v} at ${stage.w}x${stage.h}`);
    }

    assert.ok(L.far >= 0 && L.far < L.lane && L.lane < L.near && L.near < stage.h);
    assert.ok(L.bar.x >= 0 && L.bar.x + L.bar.w <= stage.w);
    assert.ok(L.bar.y > L.near && L.bar.y + L.bar.h <= stage.h, `tension bar overlaps near at ${stage.w}x${stage.h}`);

    // Tier 4 shadow (33x11, half width ~16, tail extends ~3 px past rx) at 0.15 and 0.85 stays inside width.
    const leftEdge = L.laneX(0.15) - 16;
    const rightEdge = L.laneX(0.85) + 19;
    assert.ok(leftEdge >= 0, `tier 4 shadow left overflow ${leftEdge} at ${stage.w}x${stage.h}`);
    assert.ok(rightEdge <= stage.w, `tier 4 shadow right overflow ${rightEdge} > ${stage.w}`);

    // All 6 picker slots are integers and inside the stage.
    for (let i = 0; i < 6; i += 1) {
      const r = pickRect(stage, i);
      assert.ok(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h));
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= stage.w && r.y + r.h <= stage.h);
    }
  }
});

test("visual ring distance matches logic close check within 1 px", () => {
  for (const stage of STAGES) {
    const L = layoutOf(stage);
    for (const shadow of [0.15, 0.5, 0.85]) {
      for (let i = 0; i <= 100; i += 1) {
        const aim = i / 100;
        const logicClose = Math.abs(aim - shadow) <= CLOSE_AIM_DIST;
        const distPx = Math.abs(L.laneX(aim) - L.laneX(shadow));
        const visualClose = distPx <= L.ringR;
        if (logicClose !== visualClose) {
          assert.ok(
            Math.abs(distPx - L.ringR) <= 1,
            `mismatch > 1px at ${stage.w}x${stage.h} shadow=${shadow} aim=${aim}: dist=${distPx} ringR=${L.ringR}`,
          );
        }
      }
    }
  }
});

function makeFakeCtx() {
  const nonIntRects: string[] = [];
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(w) || !Number.isInteger(h)) {
        nonIntRects.push(`fillRect(${x}, ${y}, ${w}, ${h})`);
      }
    },
    drawImage() {
      // no-op for headless rendering test
    },
    getContext() {
      return ctx;
    },
  };
  return { ctx, nonIntRects };
}

function makeFakeArt() {
  const stub = { width: 16, height: 16 };
  return {
    img: {
      bush_green: stub,
      bush_flowers_pink: stub,
      flowers_mixed: stub,
      lamp_post: { width: 48, height: 24 },
      "puny:Warrior-Blue": stub,
      "puny:Character-Base": stub,
      "small:OldMan3": { width: 64, height: 64 },
    },
    winter: { bush_green: stub },
    steam: {},
  };
}

test("drawFishing renders every phase, day/night/winter, reduced motion, and picking with integer fillRect calls", () => {
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const { ctx, nonIntRects } = makeFakeCtx();
  // Provide minimal document stub for offscreen picture caching during draw.
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement() {
        return { width: 0, height: 0, getContext: () => ctx };
      },
    },
  });
  try {
    const art = makeFakeArt();
    const layer: Layer = (target, _key, _w, _h, paint) => paint(target);
    const rand = mulberry32(123);
    const base = newFishing(NEW_FISH_BOOK, TRIP, { shadow: 0.5 });
    const floated = press(base, rand);
    const fish = { id: "lanternfish" as const, tier: 4 as const, cm: 88 };
    const moves = ["calm", "run", "dart", "dive", "leap", "tired"] as const;
    const tensions = [0.15, 0.55, 0.9] as const;
    const reelStates: FishingState[] = [];
    for (const move of moves) {
      for (const warn of [false, true]) {
        for (const tension of tensions) {
          reelStates.push({
            ...floated,
            phase: "reel",
            fish,
            progress: 0.4,
            tension,
            fighting: move !== "calm" && move !== "tired",
            move,
            moveFor: 0.25,
            warn,
          });
        }
      }
    }
    const caughtStates: FishingState[] = [];
    for (const tier of [1, 2, 3, 4] as const) {
      const sample = FISH.find((f) => f.tier === tier)!;
      const limit = REVEAL_SECONDS[tier];
      for (const t of [0, limit * 0.5, limit]) {
        caughtStates.push({
          ...floated,
          phase: "caught",
          fish: { id: sample.id, tier, cm: sample.cm[0] },
          t,
        });
      }
    }
    const states: FishingState[] = [
      { ...base, aim: 0.5 }, // aim close
      { ...base, aim: 0.0 }, // aim far
      { ...floated, t: 0.2 }, // float air arc
      { ...floated, t: Math.max(CAST_SECONDS + 0.05, floated.waitSeconds - 0.1) }, // float waiting
      { ...floated, nibbles: 1, nibbleAt: [CAST_SECONDS + 0.1], t: CAST_SECONDS + 0.2 }, // nibble
      { ...step(floated, floated.waitSeconds + 0.01) }, // bite
      ...reelStates,
      ...caughtStates,
      { ...floated, phase: "lost", fish, loss: "early" },
      { ...floated, phase: "lost", fish, loss: "late" },
      { ...floated, phase: "lost", fish, loss: "snap" },
    ];
    const picks: (FishingPick | null)[] = [
      null,
      { bucket: [{ id: "minnow", cm: 5 }, { id: "barb", cm: 18 }], fresh: { id: "goldfish", cm: 22 }, cursor: -1 },
      { bucket: [{ id: "minnow", cm: 5 }], fresh: { id: "snowcarp", cm: 55 }, cursor: 2 },
    ];
    const renderStages = [
      { w: 144, h: 146 },
      { w: 720, h: 240 },
    ] as const;

    for (const stage of renderStages) {
      for (const season of ["spring", "winter"] as const) {
        for (const night of [false, true]) {
          for (const reduced of [false, true]) {
            for (const state of states) {
              for (const picking of picks) {
                Reflect.apply(drawFishing, undefined, [
                  ctx,
                  {
                    state,
                    stage,
                    art,
                    heroIndex: 0,
                    season,
                    night,
                    fx: { now: 1.2, phaseAt: 1.0 },
                    layer,
                    picking,
                  },
                  3.5,
                  reduced,
                ]);
              }
            }
          }
        }
      }
    }
    assert.deepEqual(nonIntRects, []);
  } finally {
    if (prevDocument === undefined) {
      Reflect.deleteProperty(globalThis, "document");
    } else {
      Object.defineProperty(globalThis, "document", prevDocument);
    }
  }
});

test("SFX defines all required sounds within duration <= 0.4s and gain <= 0.1", () => {
  const required = [
    "cast",
    "plop",
    "nibble",
    "bite",
    "red",
    "splash",
    "dive",
    "leap",
    "rise",
    "caught",
    "rare",
    "lost",
    "keep",
    "release",
  ] as const;
  for (const name of required) {
    const notes = SFX[name];
    assert.ok(Array.isArray(notes) && notes.length > 0, `missing SFX.${name}`);
    for (const note of notes) {
      assert.ok(note.d <= 0.4, `SFX.${name} note duration ${note.d} > 0.4`);
      assert.ok(note.g <= 0.1, `SFX.${name} note gain ${note.g} > 0.1`);
    }
  }
});

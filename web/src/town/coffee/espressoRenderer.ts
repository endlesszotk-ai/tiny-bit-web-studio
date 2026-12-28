/**
 * The pixel-art stage of the espresso mini-game, drawn in code on a
 * STAGE_W x STAGE_H canvas in the look of the walk-in rooms: dark outlines,
 * three tones per material, light from the top-left. No text on the canvas.
 */
import {
  BRASS,
  CREAM,
  OAK,
  OUTLINE,
  SHADOW,
  STEEL,
  STONE,
  box,
  rect,
  sparkle,
  spoke,
  steppedEllipse,
  type Ctx,
} from "../games/kitArt.ts";
import {
  CLOSE_G,
  GRIND_MAX,
  GRIND_MIN,
  LEVEL_ZONE,
  LOCK_ZONE,
  OVERFLOW_G,
  TAMP_ZONE,
  TARGET_G,
  channeling,
  latteFor,
  lockAt,
  tampAt,
  type CoffeeState,
  type LatteArt,
  type Roast,
  type Shot,
} from "./espresso.ts";

export const STAGE_W = 160;
/** On a wide screen the picture shows the counter to both sides as well. */
export const STAGE_WIDE = 320;
export const STAGE_H = 120;

/** Moments the state does not remember: seconds since the last tap and bang. */
export interface StageFx {
  tapSide: "left" | "right";
  sinceTap: number;
  sinceBang: number;
}

const RED = "#b04a3e";
const COFFEE = "#6a4234";
const COFFEE_LIGHT = "#8f5f40";
const COFFEE_DARK = "#472b2c";
const CREMA = "#c98b45";
const AMBER = "#d99b59";
const GREEN = "#5c7a52";
const GREEN_LIT = "#a6d68c";
/** Squares of the leveller's ring still to come: at least 3:1 against the ones already passed. */
const RING_WAITING = "#5f4e3f";
const RING_ZONE = "#4a6642";
const BEANS: Readonly<Record<Roast, readonly [string, string]>> = {
  light: ["#a9713f", "#d09a62"],
  medium: [COFFEE, COFFEE_LIGHT],
  dark: ["#3a2224", COFFEE],
};

const COUNTER_Y = 98;
const NO_FX: StageFx = { tapSide: "left", sinceTap: Infinity, sinceBang: Infinity };

/** A stable pseudo-random whole number below `n`, for grain and beans. */
const scatter = (i: number, n: number) => ((i * 73 + 41) * 37) % n;

/** `side` is how far the picture reaches past the middle 160 px on each side. */
function backdrop(ctx: Ctx, side: number) {
  // Reaches past the edges, so the shake never shows a gap.
  const left = -side - 4;
  const width = STAGE_W + side * 2 + 8;
  const from = -Math.ceil(side / 24) * 24;
  rect(ctx, "#e9dcc0", left, -4, width, STAGE_H + 8);
  for (let y = 16; y < COUNTER_Y; y += 16) rect(ctx, "#d8c7a4", left, y, width, 1);
  for (let row = 0; row * 16 < COUNTER_Y; row += 1) {
    for (let x = from + (row % 2 ? 4 : 16); x < STAGE_W + side; x += 24) rect(ctx, "#d8c7a4", x, row * 16, 1, 16);
  }
  rect(ctx, OUTLINE, left, COUNTER_Y, width, 1);
  rect(ctx, "#d9a86c", left, COUNTER_Y + 1, width, 2);
  rect(ctx, OAK[0], left, COUNTER_Y + 3, width, STAGE_H - COUNTER_Y + 1);
  rect(ctx, OAK[2], left, COUNTER_Y + 11, width, 1);
  for (let x = 12 - Math.ceil(side / 40) * 40; x < STAGE_W + side; x += 40) {
    rect(ctx, OAK[2], x, COUNTER_Y + 3, 1, 8);
    rect(ctx, OAK[2], x + 20, COUNTER_Y + 12, 1, 10);
  }
}

function cup(ctx: Ctx, x: number, y: number) {
  box(ctx, CREAM, x + 10, y + 2, 5, 5);
  box(ctx, CREAM, x, y, 12, 9);
  rect(ctx, COFFEE, x + 1, y + 1, 10, 1);
}

function shelf(ctx: Ctx, x: number, y: number, w: number) {
  rect(ctx, SHADOW, x + 2, y + 5, w - 2, 3);
  box(ctx, OAK, x, y, w, 5);
  box(ctx, BRASS, x + 5, y + 4, 3, 6);
  box(ctx, BRASS, x + w - 8, y + 4, 3, 6);
}

/** A glass jar of one roast. */
function jar(ctx: Ctx, x: number, y: number, roast: Roast) {
  const [bean, beanLight] = BEANS[roast];
  box(ctx, ["#cfe6ee", "#ffffff", "#8fb0bc"], x, y, 16, 20);
  rect(ctx, bean, x + 2, y + 6, 12, 12);
  for (let i = 0; i < 14; i += 1) {
    rect(ctx, i % 3 ? beanLight : OUTLINE, x + 2 + scatter(i, 11), y + 6 + scatter(i * 3 + 5, 11), 2, 1);
  }
  rect(ctx, "#ffffff", x + 3, y + 5, 1, 10);
  box(ctx, OAK, x + 1, y - 3, 14, 5);
}

const ROASTS: readonly Roast[] = ["light", "medium", "dark"];

/** The bar to the left and right of the middle picture: cups, a plant, the shop's three roasts. */
function sideCounter(ctx: Ctx, roast: Roast) {
  shelf(ctx, -72, 30, 58);
  for (let i = 0; i < 3; i += 1) cup(ctx, -68 + i * 18, 21);
  shelf(ctx, -72, 62, 58);
  for (let i = 0; i < 2; i += 1) {
    cup(ctx, -68 + i * 18, 53);
    cup(ctx, -68 + i * 18, 44);
  }
  // A plant in a clay pot.
  box(ctx, ["#b96f63", "#d08d80", "#8f4f46"], -28, 48, 11, 14);
  for (const [x, y, w] of [[-34, 40, 8], [-29, 34, 7], [-23, 37, 9], [-27, 43, 12]] as const) {
    rect(ctx, OUTLINE, x - 1, y - 1, w + 2, 7);
    rect(ctx, GREEN, x, y, w, 5);
    rect(ctx, "#7f9a6c", x, y, w - 3, 2);
  }
  // Milk jug and a folded cloth on the counter.
  rect(ctx, SHADOW, -62, COUNTER_Y + 1, 48, 3);
  box(ctx, STEEL, -56, 78, 18, 23);
  box(ctx, STEEL, -40, 83, 7, 11);
  rect(ctx, CREAM[1], -53, 80, 12, 2);
  box(ctx, CREAM, -30, 95, 20, 6);
  rect(ctx, RED, -26, 97, 12, 1);
  // The three roasts; the one in the hopper has a brass tag.
  shelf(ctx, 172, 42, 62);
  for (const [i, kind] of ROASTS.entries()) {
    jar(ctx, 174 + i * 20, 22, kind);
    if (kind === roast) box(ctx, BRASS, 179 + i * 20, 33, 7, 6);
  }
  // Paper cups and a small lamp's glow.
  rect(ctx, SHADOW, 180, COUNTER_Y + 1, 46, 3);
  for (let i = 0; i < 4; i += 1) box(ctx, CREAM, 184, 70 + i * 6, 15, 9);
  box(ctx, OAK, 208, 86, 18, 14);
  rect(ctx, COFFEE_DARK, 211, 89, 12, 3);
  for (const x of [211, 215, 219]) rect(ctx, CREAM[1], x, 80, 2, 10);
}

/** The portafilter seen from the side: basket, wooden handle and two spouts. */
function portafilter(ctx: Ctx, x: number, y: number, w: number) {
  box(ctx, STEEL, x, y, w, 10);
  box(ctx, STEEL, x + w - 1, y + 2, 6, 5);
  box(ctx, OAK, x + w + 4, y + 1, 26, 7);
  box(ctx, STEEL, x + 6, y + 9, 5, 5);
  box(ctx, STEEL, x + w - 11, y + 9, 5, 5);
}

function drawGrinder(ctx: Ctx, grind: number, roast: Roast) {
  const [bean, beanLight] = BEANS[roast];
  rect(ctx, SHADOW, 50, COUNTER_Y, 66, 3);
  box(ctx, STONE, 60, 58, 40, 36);
  box(ctx, STEEL, 52, 90, 56, 10);
  // Hopper with beans.
  box(ctx, ["#cfe6ee", "#ffffff", "#8fb0bc"], 60, 6, 40, 24);
  for (let i = 0; i < 38; i += 1) {
    const x = 63 + scatter(i, 32);
    const y = 14 + scatter(i * 3 + 5, 13);
    rect(ctx, OUTLINE, x, y, 4, 3);
    rect(ctx, i % 3 ? bean : beanLight, x + 1, y, 2, 2);
  }
  rect(ctx, "#ffffff", 63, 9, 2, 16);
  box(ctx, BRASS, 58, 3, 44, 5);
  box(ctx, STEEL, 54, 28, 52, 36);
  rect(ctx, RED, 56, 30, 48, 3);
  // Dial: 270 degrees from the finest grind to the coarsest.
  const cx = 80;
  const cy = 48;
  const angleOf = (n: number) => ((-225 + ((n - GRIND_MIN) / (GRIND_MAX - GRIND_MIN)) * 270) * Math.PI) / 180;
  steppedEllipse(ctx, OUTLINE, cx, cy, 14, 14);
  steppedEllipse(ctx, CREAM[0], cx, cy, 12, 12);
  for (let n = GRIND_MIN; n <= GRIND_MAX; n += 1) spoke(ctx, COFFEE_DARK, cx, cy, angleOf(n), 11, 11, () => 1);
  spoke(ctx, RED, cx, cy, angleOf(grind), 0, 9, () => 2);
  box(ctx, BRASS, cx - 2, cy - 2, 5, 5);
  // Spout and the portafilter catching the grounds.
  box(ctx, STONE, 73, 63, 14, 7);
  portafilter(ctx, 65, 80, 30);
  steppedEllipse(ctx, COFFEE, 80, 80, 12, 4);
  rect(ctx, COFFEE_LIGHT, 74, 77, 5, 1);
}

function drawSpread(ctx: Ctx, state: CoffeeState, reduced: boolean, fx: StageFx) {
  const side = fx.tapSide === "left" ? -1 : 1;
  const nudge = !reduced && state.bed.taps > 0 && fx.sinceTap < 0.14 ? side * 2 : 0;
  const x = 33 + nudge;
  const rim = 68;
  rect(ctx, SHADOW, 40, COUNTER_Y, 90, 3);
  box(ctx, STEEL, x + 20, 90, 9, 10);
  box(ctx, STEEL, x + 65, 90, 9, 10);
  box(ctx, STEEL, x + 92, 72, 8, 9);
  box(ctx, OAK, x + 98, 70, 26, 13);
  // Cut-away basket: steel walls, dark inside.
  box(ctx, STEEL, x, rim, 94, 24);
  rect(ctx, COFFEE_DARK, x + 4, rim + 1, 86, 19);
  // Powder, in 2 px columns: a mound plus the slope of the tilt.
  const { peak, tilt } = state.bed;
  for (let i = 0; i < 43; i += 1) {
    const u = (i - 21) / 21;
    const top = Math.round(rim - peak * 20 * (1 - u * u) - tilt * 8 * u);
    const cx = x + 4 + i * 2;
    rect(ctx, OUTLINE, cx, top - 1, 2, 1);
    rect(ctx, COFFEE, cx, top, 2, rim + 20 - top);
    rect(ctx, COFFEE_LIGHT, cx, top, 2, 2);
    for (let g = 0; g < 3; g += 1) {
      const gy = top + 3 + scatter(i * 5 + g, 17);
      if (gy < rim + 19) rect(ctx, g === 0 ? COFFEE_DARK : COFFEE_LIGHT, cx + (g % 2), gy, 1, 1);
    }
  }
  box(ctx, STEEL, x - 2, rim - 2, 6, 6);
  box(ctx, STEEL, x + 90, rim - 2, 6, 6);
  if (!reduced && state.bed.taps > 0 && fx.sinceTap < 0.22) {
    const fall = Math.round(fx.sinceTap * 60);
    for (let i = 0; i < 9; i += 1) {
      rect(ctx, COFFEE, 80 - side * (10 + scatter(i, 28)), 38 + scatter(i * 7, 18) + fall, 2, 2);
    }
  }
}

function drawLevel(ctx: Ctx, angle: number) {
  const cx = 80;
  const cy = 58;
  steppedEllipse(ctx, OUTLINE, cx, cy, 40, 40);
  steppedEllipse(ctx, STEEL[0], cx, cy, 38, 38);
  steppedEllipse(ctx, STEEL[1], cx - 1, cy - 2, 36, 36);
  steppedEllipse(ctx, STEEL[2], cx, cy, 34, 34);
  steppedEllipse(ctx, COFFEE, cx, cy, 32, 32);
  for (let i = 0; i < 90; i += 1) {
    const x = scatter(i, 44) - 22;
    const y = scatter(i * 3 + 11, 44) - 22;
    rect(ctx, i % 2 ? COFFEE_LIGHT : COFFEE_DARK, cx + x, cy + y, 1, 1);
  }
  const turn = ((angle - 90) * Math.PI) / 180;
  const blades = [0, 1, 2].map((i) => turn + (i * 2 * Math.PI) / 3);
  for (const a of blades) spoke(ctx, OUTLINE, cx, cy, a, 3, 27, (r) => 4 + Math.floor(r / 6));
  for (const a of blades) spoke(ctx, BRASS[0], cx, cy, a, 3, 27, (r) => 2 + Math.floor(r / 6));
  for (const a of blades) spoke(ctx, BRASS[1], cx, cy, a, 3, 25, () => 1);
  steppedEllipse(ctx, OUTLINE, cx, cy, 8, 8);
  steppedEllipse(ctx, BRASS[0], cx, cy, 6, 6);
  rect(ctx, BRASS[1], cx - 3, cy - 4, 4, 2);
  // Ring gauge: one block every 10 degrees; the good range may run into a second turn.
  const [from, to] = LEVEL_ZONE;
  for (let i = 0; i < 36; i += 1) {
    const first = i * 10;
    const second = first + 360;
    const zoneDegrees = first >= from ? first : second < to ? second : null;
    const a = ((first + 5 - 90) * Math.PI) / 180;
    const size = zoneDegrees === null ? 4 : 6;
    let color = angle >= second + 10 ? RED : angle >= first + 10 ? AMBER : RING_WAITING;
    if (zoneDegrees !== null) color = angle >= zoneDegrees + 10 ? GREEN_LIT : RING_ZONE;
    const x = Math.round(cx + Math.cos(a) * 48 - size / 2);
    const y = Math.round(cy + Math.sin(a) * 48 - size / 2);
    rect(ctx, OUTLINE, x - 1, y - 1, size + 2, size + 2);
    rect(ctx, color, x, y, size, size);
  }
}

function drawTamp(ctx: Ctx, state: CoffeeState) {
  const force = tampAt(state.phase);
  const rim = 80;
  rect(ctx, SHADOW, 36, COUNTER_Y, 74, 3);
  box(ctx, STEEL, 38, rim, 68, 18);
  box(ctx, OAK, 8, rim + 3, 31, 9);
  rect(ctx, OUTLINE, 42, rim, 60, 5);
  rect(ctx, COFFEE, 43, rim, 58, 4);
  rect(ctx, COFFEE_LIGHT, 43, rim, 58, 1);
  // Once pressed, the tamper rests on the coffee.
  const bottom = state.note === null ? Math.round(50 + force * 28) : rim + 5;
  box(ctx, STEEL, 47, bottom - 9, 50, 9);
  box(ctx, BRASS, 66, bottom - 15, 12, 7);
  box(ctx, OAK, 68, bottom - 27, 8, 13);
  steppedEllipse(ctx, OUTLINE, 72, bottom - 30, 12, 8);
  steppedEllipse(ctx, OAK[0], 72, bottom - 30, 10, 6);
  rect(ctx, OAK[1], 66, bottom - 34, 7, 2);
  // Force gauge: empty at the bottom, full at the top.
  const top = 18;
  const height = 70;
  const yOf = (value: number) => Math.round(top + (1 - value) * height);
  box(ctx, CREAM, 132, top - 2, 12, height + 4);
  const zoneTop = yOf(TAMP_ZONE[1]);
  const zoneHeight = yOf(TAMP_ZONE[0]) - zoneTop;
  rect(ctx, GREEN, 133, zoneTop, 10, zoneHeight);
  for (const y of [zoneTop, zoneTop + zoneHeight - 1]) {
    rect(ctx, OUTLINE, 129, y, 18, 1);
    rect(ctx, OUTLINE, 147, y - 1, 3, 3);
  }
  const y = yOf(force);
  for (let i = 0; i < 6; i += 1) rect(ctx, OUTLINE, 121 + i * 2, y - 6 + i, 2, 13 - i * 2);
  for (let i = 0; i < 5; i += 1) rect(ctx, AMBER, 122 + i * 2, y - 4 + i, 2, 9 - i * 2);
  rect(ctx, AMBER, 132, y - 1, 12, 3);
}

function drawLock(ctx: Ctx, state: CoffeeState, reduced: boolean) {
  box(ctx, STEEL, 46, -2, 68, 28);
  rect(ctx, RED, 48, 8, 64, 4);
  rect(ctx, BRASS[1], 52, 17, 2, 2);
  rect(ctx, BRASS[1], 106, 17, 2, 2);
  box(ctx, STONE, 60, 25, 40, 10);
  box(ctx, STEEL, 64, 34, 32, 5);
  const locked = state.note === "good" || state.note === "near";
  const bang = state.note === "bang";
  const offset = locked ? 0 : Math.round(lockAt(state.phase) * 40);
  const y = locked ? 38 : 50;
  const x = 62 + offset;
  if (bang) {
    // Hanging askew: each 6 px slice sits a little lower than the last.
    for (let i = 0; i < 6; i += 1) box(ctx, STEEL, x + i * 6, y - 8 + i * 2, 8, 12);
  } else {
    box(ctx, STEEL, x, y, 36, 12);
    rect(ctx, STEEL[2], x + 3, y + 4, 30, 1);
  }
  // The handle points towards the player.
  const handleY = y + (bang ? 8 : 11);
  box(ctx, STEEL, x + 13, handleY, 10, 7);
  box(ctx, OAK, x + 12, handleY + 6, 12, 22);
  box(ctx, BRASS, x + 13, handleY + 26, 10, 4);
  if (bang) {
    const flash = !reduced && state.settle < 0.6 ? 2 : 0;
    sparkle(ctx, RED, 56 - flash + offset, 38);
    sparkle(ctx, BRASS[0], 104 + flash + offset, 44);
    sparkle(ctx, RED, 96 + offset, 32 - flash);
  }
  // Alignment gauge on the counter.
  const half = 60;
  box(ctx, CREAM, 80 - half - 2, 104, half * 2 + 4, 10);
  const zone = Math.round(LOCK_ZONE * half);
  rect(ctx, GREEN, 80 - zone, 105, zone * 2, 8);
  rect(ctx, OUTLINE, 80 - zone, 101, 1, 15);
  rect(ctx, OUTLINE, 80 + zone - 1, 101, 1, 15);
  const pointer = Math.round(80 + lockAt(state.phase) * half);
  box(ctx, BRASS, pointer - 3, 101, 7, 16);
}

function drawShot(ctx: Ctx, state: CoffeeState, clock: number, reduced: boolean) {
  box(ctx, STEEL, 34, -2, 92, 36);
  rect(ctx, RED, 36, 10, 88, 5);
  for (const x of [42, 114]) box(ctx, BRASS, x, 20, 6, 6);
  box(ctx, STONE, 62, 33, 36, 8);
  portafilter(ctx, 64, 40, 32);
  // Scale under the glass.
  rect(ctx, SHADOW, 52, COUNTER_Y + 1, 58, 3);
  box(ctx, STEEL, 54, 92, 52, 8);
  rect(ctx, "#2f4a3a", 72, 94, 16, 4);
  rect(ctx, GREEN_LIT, 75, 95, 10, 2);

  const floor = 91;
  // Half pixels are whole ones in the close-up.
  const level = Math.round((Math.min(state.grams, OVERFLOW_G) / OVERFLOW_G) * 44) / 2;
  const surface = floor - level;
  const channeled = channeling(state.faults) > 0;
  const flow = state.step === "shot" && state.grams > 0;
  if (flow) {
    const color = channeled ? COFFEE_LIGHT : COFFEE_DARK;
    for (const [i, x] of [72, 86].entries()) {
      for (let y = 54; y < surface; y += 2) {
        const wobble = channeled && !reduced ? (Math.floor(clock * 14 + y / 4 + i) % 3) - 1 : 0;
        rect(ctx, color, x + wobble, y, 2, 2);
      }
      if (channeled) {
        const step = reduced ? 1 : Math.floor(clock * 10 + i * 2) % 4;
        rect(ctx, color, x + (i ? 4 + step : -3 - step), 56 + step * 3, 1, 2);
      }
    }
  }
  if (state.step === "drip" && state.grams > 0) {
    const fall = reduced ? 0.5 : (state.phase * 2.5) % 1;
    for (const [i, x] of [72, 86].entries()) {
      const y = Math.round(54 + ((fall + i * 0.5) % 1) * Math.max(0, surface - 57));
      rect(ctx, COFFEE_DARK, x, y, 2, 3);
    }
  }
  if (level > 0) {
    rect(ctx, COFFEE, 65, surface, 30, level);
    rect(ctx, COFFEE_LIGHT, 66, surface, 3, level);
    rect(ctx, channeled ? "#d9a86c" : CREMA, 65, surface, 30, Math.min(3, level));
  }
  // Clear glass: only its edges and a highlight.
  rect(ctx, OUTLINE, 63, 66, 2, 26);
  rect(ctx, OUTLINE, 95, 66, 2, 26);
  rect(ctx, OUTLINE, 64, floor, 32, 2);
  rect(ctx, "#ffffff", 67, 69, 1, 17);
  rect(ctx, "#8fb0bc", 93, 69, 1, 20);
  const mark = floor - Math.round((TARGET_G / OVERFLOW_G) * 22);
  rect(ctx, RED, 92, mark, 9, 1);
  rect(ctx, RED, 101, mark - 1, 3, 3);
}

/** Milk pictures, 2 px per character. */
const LATTE_ART: Readonly<Record<LatteArt, readonly string[]>> = {
  heart: [
    "......................",
    "....#####....#####....",
    "..#########.########..",
    "..##################..",
    "..##################..",
    "...################...",
    ".....############.....",
    ".......########.......",
    ".........####.........",
    "..........##..........",
  ],
  tulip: [
  "....#####.....#####....",
  "..#########.#########..",
  "..###################..",
  "....###############....",
  ".#.....#########.....#.",
  "####......###......####",
  ".######....#....######.",
  "...#######...#######...",
  "......###########......",
  ".........#####.........",
  ],
  swan: [
    "....####...............",
    "...##..##..............",
    ".####...#.......#......",
    "........#....###.......",
    ".......##..#####.##....",
    ".....###.#######.####..",
    "....############.####..",
    "....################...",
    ".....##############....",
    "........########.......",
  ],
};

function latteArt(ctx: Ctx, art: LatteArt) {
  for (const [row, line] of LATTE_ART[art].entries()) {
    for (let col = 0; col < line.length; col += 1) {
      if (line[col] === "#") rect(ctx, CREAM[1], 57 + col * 2, 42 + row * 2, 2, 2);
    }
  }
}

function drawResult(ctx: Ctx, result: Shot, shots: number, clock: number, reduced: boolean) {
  const perfect = result.verdict === "perfect";
  const slow = result.verdict === "fail" && result.time === "slow";
  const fast = result.verdict === "fail" && result.time === "fast";
  steppedEllipse(ctx, SHADOW, 82, 94, 58, 18);
  steppedEllipse(ctx, OUTLINE, 80, 88, 58, 22);
  steppedEllipse(ctx, CREAM[2], 80, 88, 56, 20);
  steppedEllipse(ctx, CREAM[0], 80, 86, 54, 16);
  // Handle, body narrowing to the foot, then the rim.
  box(ctx, CREAM, 112, 56, 20, 22);
  box(ctx, CREAM, 114, 61, 11, 12);
  steppedEllipse(ctx, OUTLINE, 80, 78, 32, 16);
  steppedEllipse(ctx, CREAM[2], 80, 76, 30, 14);
  for (let y = 54; y < 78; y += 2) {
    const half = 40 - Math.round(((y - 54) / 24) ** 2 * 9);
    rect(ctx, OUTLINE, 80 - half, y, half * 2, 2);
    rect(ctx, CREAM[0], 81 - half, y, half * 2 - 2, 2);
    rect(ctx, CREAM[1], 84 - half, y, 4, 2);
    rect(ctx, CREAM[2], 70 + half, y, 9, 2);
  }
  steppedEllipse(ctx, OUTLINE, 80, 52, 41, 22);
  steppedEllipse(ctx, CREAM[1], 80, 52, 39, 20);
  steppedEllipse(ctx, CREAM[2], 80, 52, 35, 18);

  const low = result.yield === "low";
  const cy = low ? 58 : 52;
  const rx = low ? 29 : 34;
  const ry = low ? 10 : 16;
  const surface = slow ? "#2b1a1c" : fast ? "#a8774a" : CREMA;
  const centre = slow ? "#3a2224" : fast ? "#c29a68" : perfect ? "#9c6234" : COFFEE;
  // Stopped before the first drop: the cup stays empty.
  if (result.grams === 0) return;
  steppedEllipse(ctx, slow ? "#170d12" : surface, 80, cy, rx, ry);
  steppedEllipse(ctx, fast ? surface : centre, 80, cy, rx - (fast ? 10 : 5), ry - (low ? 2 : 4));
  if (fast) steppedEllipse(ctx, centre, 76, cy, 10, 4);
  if (!perfect) rect(ctx, fast ? CREAM[2] : COFFEE_LIGHT, 62, cy - 4, 10, 2);
  if (result.yield === "high") {
    steppedEllipse(ctx, COFFEE, 48, 92, 18, 6);
    steppedEllipse(ctx, COFFEE, 100, 98, 12, 4);
    rect(ctx, COFFEE, 43, 62, 3, 22);
    rect(ctx, COFFEE_LIGHT, 43, 62, 1, 18);
  }
  if (perfect) {
    latteArt(ctx, latteFor(shots));
    const twinkle = reduced ? 0 : Math.floor(clock * 4) % 3;
    for (const [i, [x, y]] of [[30, 34], [128, 30], [112, 14], [46, 16]].entries()) {
      if (reduced || (twinkle + i) % 3 !== 0) sparkle(ctx, BRASS[2], x, y);
    }
  }
}

export function drawStage(
  ctx: CanvasRenderingContext2D,
  state: CoffeeState,
  clock: number,
  reduced: boolean,
  fx: StageFx = NO_FX,
  width: number = STAGE_W,
): void {
  const side = (width - STAGE_W) / 2;
  ctx.save();
  ctx.translate(side, 0);
  if (!reduced && fx.sinceBang < 0.3) ctx.translate(Math.floor(fx.sinceBang * 30) % 2 ? 2 : -2, 0);
  // The last grams are seen from close by: glass, spouts and scale, twice the size.
  if ((state.step === "shot" || state.step === "drip") && state.grams >= CLOSE_G) {
    ctx.translate(-80, -84);
    ctx.scale(2, 2);
  }
  backdrop(ctx, side);
  if (side > 0) sideCounter(ctx, state.roast);
  switch (state.step) {
    case "grind":
      drawGrinder(ctx, state.grind, state.roast);
      break;
    case "spread":
      drawSpread(ctx, state, reduced, fx);
      break;
    case "level":
      drawLevel(ctx, state.angle);
      break;
    case "tamp":
      drawTamp(ctx, state);
      break;
    case "lock":
      drawLock(ctx, state, reduced);
      break;
    case "ready":
    case "shot":
    case "drip":
      drawShot(ctx, state, clock, reduced);
      break;
    case "result":
      if (state.result) drawResult(ctx, state.result, state.shots, clock, reduced);
      break;
  }
  ctx.restore();
}

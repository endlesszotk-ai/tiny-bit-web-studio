/**
 * Jai's fortune-teller tent (ซุ้มพ่อหมอ): an original canvas tent drawn
 * here in code in the warm Starter Village palette (terracotta, cream, amber,
 * muted green), with a pennant, star and card motifs, and an open curtain door.
 * The stump beside it is the pack's own prop (townMap).
 */
import { hexRgba, type Pixels } from "./townDecor.ts";

export const TENT_W = 48;
export const TENT_H = 40;
/** Centre of the open flap in sprite px (pixels 23 and 24 are its middle). */
export const TENT_DOOR_PX = 23.5;
/** Apex and foot rows of the canvas, and of the door opening. */
export const TENT_APEX_Y = 5;
export const TENT_BASE_Y = 35;
export const TENT_DOOR_TOP = 16;

const C = {
  outline: "#2b1b16",
  cream: "#f4ebd8",
  creamShade: "#e3d8c3",
  creamLo: "#cbb999",
  terra: "#b96f63",
  terraHi: "#d08775",
  terraLo: "#8f4f46",
  amber: "#d99b59",
  amberHi: "#f0c47a",
  amberLo: "#a87138",
  green: "#758c69",
  greenLo: "#56694c",
  inside: "#3a2622",
  insideLo: "#261816",
  insideNight: "#d99b59",
  insideNightHi: "#f4cc7c",
  pole: "#6a4234",
  poleHi: "#8f5f40",
  peg: "#5e3a26",
};

const MID = TENT_W / 2;

/** Half width of the canvas at row y (0 above the apex). */
export function tentHalfWidth(y: number): number {
  if (y < TENT_APEX_Y || y > TENT_BASE_Y) return 0;
  return 1 + ((y - TENT_APEX_Y) * 22) / (TENT_BASE_Y - TENT_APEX_Y);
}

/** Half width of the door opening at row y (0 above its top). */
export function tentDoorHalfWidth(y: number): number {
  if (y < TENT_DOOR_TOP || y > TENT_BASE_Y - 1) return 0;
  return 0.5 + ((y - TENT_DOOR_TOP) * 6.5) / (TENT_BASE_Y - 1 - TENT_DOOR_TOP);
}

const inCanvas = (x: number, y: number) => Math.abs(x + 0.5 - MID) <= tentHalfWidth(y);

/** The fortune-teller tent; at night the inside glows with warm lantern light. */
export function tentSprite(night: boolean): Pixels {
  const px: Pixels = { data: new Uint8ClampedArray(TENT_W * TENT_H * 4), width: TENT_W, height: TENT_H };
  const set = (x: number, y: number, hex: string, alpha = 255) => {
    if (x < 0 || y < 0 || x >= TENT_W || y >= TENT_H) return;
    const [r, g, b] = hexRgba(hex);
    const i = (y * TENT_W + x) * 4;
    px.data[i] = r;
    px.data[i + 1] = g;
    px.data[i + 2] = b;
    px.data[i + 3] = alpha;
  };

  // Soft shadow on the grass.
  for (let y = TENT_BASE_Y; y <= TENT_BASE_Y + 3; y += 1) {
    const hw = 22 - (y - TENT_BASE_Y) * 3;
    for (let x = 0; x < TENT_W; x += 1) if (Math.abs(x + 0.5 - MID) <= hw) set(x, y, "#1c2a14", 70);
  }

  // Pegs at the two corners.
  for (const x of [0, 1, 46, 47]) set(x, TENT_BASE_Y + 1, C.peg);

  // Canopy: alternating terracotta and cream panels with a muted green & amber hem.
  for (let y = TENT_APEX_Y; y <= TENT_BASE_Y; y += 1) {
    const hw = tentHalfWidth(y);
    for (let x = 0; x < TENT_W; x += 1) {
      if (!inCanvas(x, y)) continue;
      const edge = !inCanvas(x - 1, y) || !inCanvas(x + 1, y) || !inCanvas(x, y - 1) || y === TENT_BASE_Y;
      if (edge) {
        set(x, y, C.outline);
        continue;
      }
      const left = x < MID;
      const norm = (x + 0.5 - MID) / hw;
      const stripe = Math.floor((norm + 1) * 3); // 0..5 across the tent
      const isTerra = stripe % 2 === 0;
      let col: string;
      if (y === TENT_BASE_Y - 1) {
        col = left ? C.green : C.greenLo;
      } else if (y === TENT_BASE_Y - 2) {
        col = (x % 2 === 0) ? C.amberHi : C.amber;
      } else if (y === TENT_BASE_Y - 3) {
        col = left ? C.amber : C.amberLo;
      } else if (isTerra) {
        col = left ? C.terra : C.terraLo;
      } else {
        col = left ? C.cream : C.creamShade;
        if (!left && x >= MID + hw - 3) col = C.creamLo;
      }
      set(x, y, col);
    }
  }

  // Small four-point amber star above the curtain opening.
  for (const [dx, dy, col] of [
    [0, -2, C.amberHi],
    [0, -1, C.amberHi],
    [-1, 0, C.amber],
    [0, 0, C.cream],
    [1, 0, C.amber],
    [0, 1, C.amberHi],
    [0, 2, C.amber],
  ] as const) {
    set(24 + dx, 12 + dy, col);
  }

  // Small tarot card motif on the left panel.
  for (let y = 23; y <= 29; y += 1) {
    for (let x = 9; x <= 13; x += 1) {
      const border = y === 23 || y === 29 || x === 9 || x === 13;
      set(x, y, border ? C.cream : C.terraLo);
    }
  }
  set(11, 25, C.amberHi);
  set(10, 26, C.amber);
  set(11, 26, C.cream);
  set(12, 26, C.amber);
  set(11, 27, C.amber);

  // Small star motif on the right panel.
  for (const [x, y, col] of [
    [35, 23, C.amberHi],
    [35, 24, C.amberHi],
    [33, 25, C.amber],
    [34, 25, C.amberHi],
    [35, 25, C.cream],
    [36, 25, C.amberHi],
    [37, 25, C.amber],
    [35, 26, C.amberHi],
    [35, 27, C.amber],
  ] as const) {
    set(x, y, col);
  }

  // The door: open terracotta curtains folded back, dark inside by day (warm amber at night).
  for (let y = TENT_DOOR_TOP; y < TENT_BASE_Y; y += 1) {
    const hw = tentDoorHalfWidth(y);
    for (let x = 0; x < TENT_W; x += 1) {
      const d = Math.abs(x + 0.5 - MID);
      if (d <= hw) {
        const deep = y < TENT_DOOR_TOP + 4 || d > hw - 1;
        set(x, y, night ? (deep ? C.insideNight : C.insideNightHi) : deep ? C.insideLo : C.inside);
      } else if (d <= hw + 2) {
        set(x, y, d <= hw + 1 ? C.terraHi : C.terraLo);
      }
    }
  }
  // Amber tie-backs holding the curtains open.
  for (const x of [MID - 9, MID - 8, MID + 7, MID + 8]) set(x, 27, C.amberHi);

  // Central pole and small pennant flag at the apex.
  for (let y = 0; y <= TENT_APEX_Y; y += 1) {
    set(MID - 1, y, y === 0 ? C.poleHi : C.pole);
    set(MID, y, y === 0 ? C.poleHi : C.pole);
  }
  for (const [x, y, col] of [
    [25, 1, C.amberHi],
    [26, 1, C.amber],
    [27, 1, C.amber],
    [25, 2, C.terra],
    [26, 2, C.terraHi],
    [27, 2, C.amberHi],
    [28, 2, C.amber],
    [29, 2, C.amberLo],
    [25, 3, C.terraLo],
    [26, 3, C.terra],
    [27, 3, C.terraLo],
  ] as const) {
    set(x, y, col);
  }
  return px;
}

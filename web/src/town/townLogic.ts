/**
 * Lab town: pure game logic (movement, NPC wander, interaction, time of day,
 * season, debug query, pixel scale). No React or DOM.
 */
import {
  isPierTile,
  isTownTileSolid,
  TOWN_BUILDINGS,
  TOWN_COLS,
  TOWN_FISH_TANK,
  TOWN_FOUNTAIN,
  TOWN_POND,
  TOWN_QUEST_BOARD,
  TOWN_ROWS,
  TOWN_TILE,
  QUEST_BOARD_GUIDE_ID,
  doorApproach,
  type TilePoint,
  type TownBuilding,
} from "./townMap.ts";
import { NOTICE_BOARD } from "./bugHunt/questState.ts";

export type Dir = "up" | "down" | "left" | "right";

export const DIR_VEC: Record<Dir, TilePoint> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Tiles per second while walking (grid walk with smooth interpolation). */
export const WALK_SPEED = 6;
export const NPC_WALK_SPEED = 2.5;

export interface Walker {
  /** Tile the walker stands on (or is leaving). */
  tile: TilePoint;
  /** Tile being walked to, or null when standing. */
  target: TilePoint | null;
  /** 0..1 progress from tile to target. */
  progress: number;
  facing: Dir;
  /** Accumulated walk time, drives the walk-cycle frame. */
  walkClock: number;
}

export function createWalker(tile: TilePoint, facing: Dir = "down"): Walker {
  return { tile: { ...tile }, target: null, progress: 0, facing, walkClock: 0 };
}

/** Sub-tile position in tiles, for drawing. */
export function walkerPosition(w: Walker): { x: number; y: number } {
  if (!w.target) return { x: w.tile.x, y: w.tile.y };
  return {
    x: w.tile.x + (w.target.x - w.tile.x) * w.progress,
    y: w.tile.y + (w.target.y - w.tile.y) * w.progress,
  };
}

/** Tiles a walker occupies for collision (both ends while moving). */
export function occupiedTiles(w: Walker): TilePoint[] {
  return w.target ? [w.tile, w.target] : [w.tile];
}

/**
 * Tiles held by moving characters that others may not walk into (Jai and
 * the cats are solid; Owner, 2026-12-17).
 */
export function solidTiles(walkers: readonly Walker[]): TilePoint[] {
  return walkers.flatMap((w) => occupiedTiles(w));
}

export type BlockedFn = (x: number, y: number) => boolean;

/**
 * Advance one walker by dt seconds. `wantDir` is the held direction (or
 * null). A walker that arrives on a tile with the direction still held keeps
 * walking without a stop frame. Bumping into a wall turns to face it and
 * keeps that facing (fixes the old world's facing-reset on wall bump).
 */
export function stepWalker(
  w: Walker,
  wantDir: Dir | null,
  dt: number,
  blocked: BlockedFn,
  speed: number = WALK_SPEED,
): Walker {
  const next: Walker = { ...w, tile: { ...w.tile }, target: w.target ? { ...w.target } : null };
  let remaining = dt * speed;

  while (remaining > 0) {
    if (next.target) {
      const need = 1 - next.progress;
      if (remaining < need) {
        next.progress += remaining;
        next.walkClock += remaining / speed;
        remaining = 0;
        break;
      }
      next.walkClock += need / speed;
      remaining -= need;
      next.tile = next.target;
      next.target = null;
      next.progress = 0;
    }
    if (!wantDir) break;
    next.facing = wantDir;
    const v = DIR_VEC[wantDir];
    const tx = next.tile.x + v.x;
    const ty = next.tile.y + v.y;
    if (blocked(tx, ty)) break;
    next.target = { x: tx, y: ty };
  }

  if (!next.target && !wantDir) next.walkClock = 0;
  return next;
}

/** Walk-cycle frame 0..3 (0 and 2 are the standing pose). */
export function walkFrame(w: Walker, framesPerTile = 2): number {
  if (!w.target && w.walkClock === 0) return 0;
  const tilesWalked = w.walkClock * WALK_SPEED;
  return Math.floor(tilesWalked * framesPerTile) % 4;
}

// ---------------------------------------------------------------- interaction

export type InteractionTarget =
  | { kind: "building"; building: TownBuilding }
  | { kind: "fountain" }
  | { kind: "pond"; now?: true }
  | { kind: "tank" }
  | { kind: "quest-board" }
  | { kind: "notice-board" }
  | { kind: "jai" }
  | { kind: "cat"; index: number }
  | { kind: "folk"; index: number };

/** Maps an index from the stray-cats list (without the follower) back to the full cats list. */
export function catIndexAll(strayIndex: number, follower: number | null): number {
  if (follower === null || strayIndex < follower) return strayIndex;
  return strayIndex + 1;
}

/**
 * A door's action zone: 3 tiles wide and 2 deep, from the door's approach
 * tile (one to each side of it, and the row below).
 */
export function doorZone(b: TownBuilding, t: TilePoint): boolean {
  const a = doorApproach(b);
  return Math.abs(t.x - a.x) <= 1 && (t.y === a.y || t.y === a.y + 1);
}

/**
 * What the player interacts with. First the tile they face (Jai, a cat, a
 * townsperson, the fountain, a board); else whatever is near, whichever way
 * they face: a board on any of the 8 tiles around it, or a door whose zone
 * they stand in (Owner, 2026-12-24: "ปรับโซนประตูของแต่ละอาคารให้เพิ่มระยะในการกดแอคชั่นเปิดได้หน่อย").
 */
export function findInteraction(
  player: Walker,
  jaiTiles: TilePoint[],
  catTiles: TilePoint[][] = [],
  folkTiles: TilePoint[][] = [],
): InteractionTarget | null {
  if (player.target) return null;
  const v = DIR_VEC[player.facing];
  const fx = player.tile.x + v.x;
  const fy = player.tile.y + v.y;
  if (jaiTiles.some((t) => t.x === fx && t.y === fy)) return { kind: "jai" };
  const cat = catTiles.findIndex((ts) => ts.some((t) => t.x === fx && t.y === fy));
  if (cat >= 0) return { kind: "cat", index: cat };
  const folk = folkTiles.findIndex((ts) => ts.some((t) => t.x === fx && t.y === fy));
  if (folk >= 0) return { kind: "folk", index: folk };
  const f = TOWN_FOUNTAIN;
  if (fx >= f.x && fx < f.x + f.w && fy >= f.y && fy < f.y + f.h) return { kind: "fountain" };
  const tk = TOWN_FISH_TANK;
  if (fy === tk.y && fx >= tk.x && fx < tk.x + tk.w) return { kind: "tank" };
  const { x, y } = player.tile;
  if (isPierTile(x, y) || (x === 12 && y === 23 && player.facing === "left")) return { kind: "pond", now: true };
  const pd = TOWN_POND;
  if (fx >= pd.x && fx < pd.x + pd.w && fy >= pd.y && fy < pd.y + pd.h && !isPierTile(fx, fy)) return { kind: "pond" };
  if (fx === NOTICE_BOARD.x && fy === NOTICE_BOARD.y) return { kind: "notice-board" };
  const q = TOWN_QUEST_BOARD;
  if (fy === q.y && fx >= q.x && fx < q.x + q.w) return { kind: "quest-board" };
  if (Math.abs(x - NOTICE_BOARD.x) <= 1 && Math.abs(y - NOTICE_BOARD.y) <= 1) return { kind: "notice-board" };
  if (Math.abs(y - q.y) <= 1 && x >= q.x - 1 && x <= q.x + q.w) return { kind: "quest-board" };
  const building = TOWN_BUILDINGS.find((b) => doorZone(b, player.tile));
  return building ? { kind: "building", building } : null;
}

/**
 * Someone close by whom A may talk to without facing their tile exactly
 * (Owner, 2026-12-26: talking to people needs a wider range). Jai and
 * townsfolk count on the 8 tiles around, or two tiles ahead; cats only on the
 * 8 around. People come before cats; the nearest wins, then the one more ahead.
 */
export function findNearby(
  player: Walker,
  jaiTiles: TilePoint[],
  catTiles: TilePoint[][] = [],
  folkTiles: TilePoint[][] = [],
): InteractionTarget | null {
  if (player.target) return null;
  const v = DIR_VEC[player.facing];
  type Near = { target: InteractionTarget; dist: number; ahead: number };
  const nearest = (found: Near | null, target: InteractionTarget, tiles: TilePoint[], reachAhead: boolean): Near | null => {
    let best = found;
    for (const t of tiles) {
      const dx = t.x - player.tile.x;
      const dy = t.y - player.tile.y;
      const dist = dx * dx + dy * dy;
      const ahead = dx * v.x + dy * v.y;
      const beside = Math.max(Math.abs(dx), Math.abs(dy)) <= 1;
      if (!beside && !(reachAhead && dist <= 4 && ahead > 0)) continue;
      if (!best || dist < best.dist || (dist === best.dist && ahead > best.ahead)) best = { target, dist, ahead };
    }
    return best;
  };
  let person = nearest(null, { kind: "jai" }, jaiTiles, true);
  for (let index = 0; index < folkTiles.length; index += 1) person = nearest(person, { kind: "folk", index }, folkTiles[index], true);
  if (person) return person.target;
  let cat: Near | null = null;
  for (let index = 0; index < catTiles.length; index += 1) cat = nearest(cat, { kind: "cat", index }, catTiles[index], false);
  return cat?.target ?? null;
}

/**
 * What the action button acts on: what `findInteraction` returns, except that
 * Jai or a townsperson close by comes before the fountain.
 */
export function actionTarget(
  player: Walker,
  jaiTiles: TilePoint[],
  catTiles: TilePoint[][] = [],
  folkTiles: TilePoint[][] = [],
): InteractionTarget | null {
  const first = findInteraction(player, jaiTiles, catTiles, folkTiles);
  const near = findNearby(player, jaiTiles, catTiles, folkTiles);
  if ((first?.kind === "fountain" || (first?.kind === "pond" && !first.now)) && (near?.kind === "jai" || near?.kind === "folk")) return near;
  return first ?? near;
}

// ----------------------------------------------------- guide auto-walk

/**
 * Shortest walk (breadth-first, 4 directions) from `start` to `goal`, as the
 * list of tiles to step on, start excluded. Empty when already there; null
 * when the goal cannot be reached.
 */
export function findPath(start: TilePoint, goal: TilePoint, blocked: BlockedFn): TilePoint[] | null {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (blocked(goal.x, goal.y)) return null;
  const k = (x: number, y: number) => `${x},${y}`;
  const prev = new Map<string, string | null>([[k(start.x, start.y), null]]);
  const queue: TilePoint[] = [start];
  while (queue.length) {
    const p = queue.shift()!;
    for (const d of ["up", "right", "down", "left"] as Dir[]) {
      const nx = p.x + DIR_VEC[d].x;
      const ny = p.y + DIR_VEC[d].y;
      const nk = k(nx, ny);
      if (prev.has(nk) || blocked(nx, ny)) continue;
      prev.set(nk, k(p.x, p.y));
      if (nx === goal.x && ny === goal.y) {
        const path: TilePoint[] = [];
        let cur: string | null = nk;
        while (cur && cur !== k(start.x, start.y)) {
          const [cx, cy] = cur.split(",").map(Number);
          path.unshift({ x: cx, y: cy });
          cur = prev.get(cur) ?? null;
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Where the guide walks the hero: a building's door approach, or the tile below the quest board. */
export function guideGoal(buildingId: string): TilePoint | null {
  if (buildingId === QUEST_BOARD_GUIDE_ID) return { ...TOWN_QUEST_BOARD.approach };
  if (buildingId === "bughunt") return { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y + 1 };
  const b = TOWN_BUILDINGS.find((x) => x.id === buildingId);
  return b ? doorApproach(b) : null;
}

export interface AutoWalk {
  buildingId: string;
  /** Tiles still to step on, in order. */
  path: TilePoint[];
  /** Seconds spent unable to step (someone in the way). */
  stuck: number;
}

/**
 * Direction to hold this frame for an auto-walk, and the path with the
 * tiles already reached dropped. Planned from where the walker will stand
 * next (its target while moving), so a turn happens exactly on the tile.
 */
export function autoWalkStep(w: Walker, path: TilePoint[]): { dir: Dir | null; path: TilePoint[] } {
  const from = w.target ?? w.tile;
  let rest = path;
  const i = rest.findIndex((p) => p.x === from.x && p.y === from.y);
  if (i >= 0) rest = rest.slice(i + 1);
  const next = rest[0];
  if (!next) return { dir: null, path: rest };
  const dx = next.x - from.x;
  const dy = next.y - from.y;
  let dir: Dir | null = null;
  if (dx === 1 && dy === 0) dir = "right";
  else if (dx === -1 && dy === 0) dir = "left";
  else if (dx === 0 && dy === 1) dir = "down";
  else if (dx === 0 && dy === -1) dir = "up";
  return { dir, path: rest };
}

// ------------------------------------------------------------------ NPC (Jai)

export interface WanderState {
  walker: Walker;
  /** Seconds until the next decision. */
  wait: number;
  /** Planned steps left in the current direction. */
  stepsLeft: number;
  dir: Dir | null;
  /** Paused while talking to the player. */
  paused: boolean;
}

export interface WanderZone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const DIRS: Dir[] = ["up", "down", "left", "right"];

/**
 * An NPC wanders inside a zone: wait (Jai 1.5–4 s), then walk 1–3 tiles
 * (cats up to 5) in a random free direction. `rand` is injected so tests
 * are deterministic.
 */
export interface WanderTuning {
  speed: number;
  /** Pause between walks: min + rand * spread seconds. */
  waitMin: number;
  waitSpread: number;
  maxSteps: number;
}

export const JAI_WANDER: WanderTuning = { speed: NPC_WALK_SPEED, waitMin: 1.5, waitSpread: 2.5, maxSteps: 3 };
/** Cats: slower, longer naps, longer strolls. */
export const CAT_WANDER: WanderTuning = { speed: 1.6, waitMin: 2, waitSpread: 5, maxSteps: 5 };

export function stepWander(
  s: WanderState,
  dt: number,
  zone: WanderZone,
  blocked: BlockedFn,
  rand: () => number,
  tuning: WanderTuning = JAI_WANDER,
): WanderState {
  const speed = tuning.speed;
  if (s.paused) {
    return { ...s, walker: stepWalker(s.walker, null, dt, blocked, speed) };
  }
  const inZone = (x: number, y: number) => x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
  let { wait, stepsLeft, dir } = s;
  let walker = s.walker;

  if (walker.target) {
    // Finish the current tile; NPCs walk one tile at a time.
    walker = stepWalker(walker, null, dt, blocked, speed);
    if (!walker.target && stepsLeft > 0) walker = { ...walker, walkClock: s.walker.walkClock + dt };
    return { ...s, walker, wait, stepsLeft, dir };
  }

  if (stepsLeft <= 0) {
    wait -= dt;
    if (wait > 0) return { ...s, wait, dir: null };
    dir = DIRS[Math.floor(rand() * DIRS.length) % DIRS.length];
    stepsLeft = 1 + Math.floor(rand() * tuning.maxSteps);
    wait = tuning.waitMin + rand() * tuning.waitSpread;
  }

  if (!dir) return { ...s, wait, stepsLeft: 0 };
  const v = DIR_VEC[dir];
  const tx = walker.tile.x + v.x;
  const ty = walker.tile.y + v.y;
  // Outside the zone (after running to his house) any step that brings the
  // NPC closer to it is allowed, so he drifts back and wanders again.
  const gap = (x: number, y: number) =>
    Math.max(zone.x0 - x, 0, x - zone.x1) + Math.max(zone.y0 - y, 0, y - zone.y1);
  const allowed = inZone(tx, ty) || gap(tx, ty) < gap(walker.tile.x, walker.tile.y);
  if (!allowed || blocked(tx, ty)) {
    // Look that way, then wait for the next decision.
    return { ...s, walker: { ...walker, facing: dir, walkClock: 0 }, wait, stepsLeft: 0, dir: null };
  }
  walker = { ...walker, facing: dir, target: { x: tx, y: ty }, progress: 0 };
  return { ...s, walker, wait, stepsLeft: stepsLeft - 1, dir };
}

/**
 * Where Jai stops when the hero knocks on his door: a free tile beside the
 * hero (never the door), the one he can reach in the fewest steps, with the
 * path there. `path` is null when no free tile beside the hero can be
 * reached; `goal` is then still a free tile beside the hero (he fades in
 * there) or null when every side is taken.
 */
export function rushSpot(
  hero: TilePoint,
  jai: TilePoint,
  blocked: BlockedFn,
): { goal: TilePoint; path: TilePoint[] | null } | null {
  const sides: Dir[] = ["left", "right", "down", "up"];
  let best: { goal: TilePoint; path: TilePoint[] | null } | null = null;
  for (const d of sides) {
    const t = { x: hero.x + DIR_VEC[d].x, y: hero.y + DIR_VEC[d].y };
    const here = t.x === jai.x && t.y === jai.y;
    if (!here && blocked(t.x, t.y)) continue;
    const path = here ? [] : findPath(jai, t, blocked);
    if (!best) best = { goal: t, path };
    else if (path && (!best.path || path.length < best.path.length)) best = { goal: t, path };
  }
  return best;
}

/**
 * Advance a walker along a path at any speed, turning exactly on each tile:
 * dt is cut into slices that cross at most one tile edge each.
 */
export function followPath(
  w: Walker,
  path: TilePoint[],
  dt: number,
  blocked: BlockedFn,
  speed: number,
): { walker: Walker; path: TilePoint[]; dir: Dir | null } {
  const slice = 0.9 / speed;
  let walker = w;
  let rest = path;
  let dir: Dir | null = null;
  for (let left = dt; left > 1e-9; left -= slice) {
    const step = autoWalkStep(walker, rest);
    rest = step.path;
    dir = step.dir;
    const before = walker;
    walker = stepWalker(walker, step.dir, Math.min(slice, left), blocked, speed);
    if (!walker.target && !before.target && (!step.dir || !rest.length)) break;
  }
  return { walker, path: rest, dir };
}

/** Turn an NPC to face the player standing next to it. */
export function faceToward(npc: Walker, other: TilePoint): Walker {
  const dx = other.x - npc.tile.x;
  const dy = other.y - npc.tile.y;
  let facing: Dir = npc.facing;
  if (Math.abs(dx) >= Math.abs(dy)) facing = dx > 0 ? "right" : dx < 0 ? "left" : facing;
  else facing = dy > 0 ? "down" : "up";
  return { ...npc, facing };
}

// --------------------------------------------------------- time and season

export type TimeOfDay = "dawn" | "day" | "evening" | "night";
export type Season = "spring" | "summer" | "autumn" | "winter";

/** Visitor's local hour → time of day. */
export function timeOfDayForHour(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 7) return "dawn";
  if (hour >= 7 && hour < 17) return "day";
  if (hour >= 17 && hour < 19) return "evening";
  return "night";
}

/**
 * Month (0 = January) → season. Default proposal, to confirm with the Owner:
 * snow in December and January (year end), spring Feb–Apr, summer May–Aug,
 * autumn Sep–Nov.
 */
export function seasonForMonth(month: number): Season {
  if (month === 11 || month === 0) return "winter";
  if (month >= 1 && month <= 3) return "spring";
  if (month >= 4 && month <= 7) return "summer";
  return "autumn";
}

export interface TownDebug {
  time: TimeOfDay | null;
  season: Season | null;
  /** `?diag=1` draws the frame-loop readout (Owner 2026-12-22: tablet flicker). */
  diag: boolean;
}

const TIMES: TimeOfDay[] = ["dawn", "day", "evening", "night"];
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

/** Reads `?time=night&season=winter&diag=1` (review only). Unknown values are ignored. */
export function parseTownDebug(search: string): TownDebug {
  const params = new URLSearchParams(search);
  const t = params.get("time");
  const s = params.get("season");
  return {
    time: t && (TIMES as string[]).includes(t) ? (t as TimeOfDay) : null,
    season: s && (SEASONS as string[]).includes(s) ? (s as Season) : null,
    diag: params.get("diag") === "1",
  };
}

export interface Tint {
  /** CSS colour drawn over the scene with multiply. */
  color: string;
  /** 0..1 strength. */
  alpha: number;
  /** Lamps and lit windows glow. */
  lightsOn: boolean;
}

export function tintFor(time: TimeOfDay): Tint {
  switch (time) {
    case "dawn":
      return { color: "#f2b8a2", alpha: 0.3, lightsOn: false };
    case "day":
      return { color: "#ffffff", alpha: 0, lightsOn: false };
    case "evening":
      return { color: "#e0855c", alpha: 0.4, lightsOn: true };
    case "night":
      return { color: "#2a3470", alpha: 0.62, lightsOn: true };
  }
}

// ------------------------------------------------------------ pixel scaling

/** Below this short side (CSS px) a screen is a phone; at or above, a tablet or computer. */
export const PHONE_SHORT_SIDE_CSS = 600;

/** Largest canvas a touch device redraws each frame (Owner 2026-12-22: tablet flicker, suspected GPU load). */
export const MAX_TOUCH_CANVAS_PIXELS = 3_000_000;

/**
 * Canvas pixels per CSS px. A touch screen caps its ratio at 2 and stays
 * within the pixel budget by dividing its device pixel ratio by a whole
 * number, so each canvas pixel still covers exactly k x k device pixels and
 * the art stays crisp.
 */
export function canvasPixelRatio(cssW: number, cssH: number, devicePixelRatio: number, touch: boolean): number {
  const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (!touch) return ratio;
  const pixels = cssW * cssH * ratio * ratio;
  const budgetDivisor = pixels <= MAX_TOUCH_CANVAS_PIXELS ? 1 : Math.ceil(Math.sqrt(pixels / MAX_TOUCH_CANVAS_PIXELS));
  const capDivisor = Math.ceil(ratio / 2);
  const divisor = Math.max(budgetDivisor, capDivisor);
  return divisor === 1 ? ratio : ratio / divisor;
}

/**
 * Whether large canvases redrawing each frame should be CPU-backed
 * (Owner 2026-12-26: tablet flicker again, `gpu lost 1`).
 */
export function canvasOnCpu(cssW: number, cssH: number, devicePixelRatio: number, touch: boolean): boolean {
  if (!touch) return false;
  const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(cssW, cssH) >= PHONE_SHORT_SIDE_CSS || cssW * cssH * ratio * ratio > MAX_TOUCH_CANVAS_PIXELS;
}

/**
 * Integer scale in device pixels so pixel art stays crisp, chosen so at
 * least `minTilesAcross` tiles fit across the shorter useful side
 * (width on portrait phones, height-limited view on desktop).
 *
 * Tablets keep the landscape scale when held upright (Owner, 2026-12-17:
 * portrait should show the map at the same size as landscape), so turning
 * the screen never zooms in. Pass `cssShortSide` (the shorter side of the
 * viewport in CSS px) for that; phones held upright keep the closer view.
 */
export function computePixelScale(
  deviceWidth: number,
  deviceHeight: number,
  tile: number,
  minTilesAcross = { portrait: 11, landscape: 22 },
  cssShortSide = 0,
): number {
  const portrait = deviceHeight > deviceWidth;
  if (!portrait || cssShortSide >= PHONE_SHORT_SIDE_CSS) {
    // Landscape rule on the long and short sides, whichever way it is held.
    const long = Math.max(deviceWidth, deviceHeight);
    const short = Math.min(deviceWidth, deviceHeight);
    const byLong = Math.floor(long / (minTilesAcross.landscape * tile));
    // Keep at least ~12 tiles on the short side.
    const byShort = Math.floor(short / (12 * tile));
    return Math.max(1, Math.min(byLong, byShort));
  }
  return Math.max(1, Math.floor(deviceWidth / (minTilesAcross.portrait * tile)));
}

/** Short-side tile targets for the town's default zoom (Owner, 2026-12-28). */
const TOWN_SHORT_SIDE_TILES = {
  phone: { portrait: 13, landscape: 12 },
  other: { portrait: 16.5, landscape: 17.25 },
} as const;

/** True on iPad, including iPadOS desktop-mode Safari reporting Macintosh. */
export function isIPad(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/**
 * Integer pixel scale for the 42x29 town (Owner, 2026-12-28): after the town
 * grew, upright phones and sideways tablets looked too zoomed in. Aims for an
 * upright-iPad view on tablets and desktops, slightly closer on phones so
 * details stay readable, and never shows more than 1.5 tiles past the map.
 */
export function townPixelScale(deviceWidth: number, deviceHeight: number, cssShortSide: number, ipad = false): number {
  // Owner, 2026-12-28: upright iPad keeps the view from before W-48.
  if (ipad && deviceHeight > deviceWidth) {
    return computePixelScale(deviceWidth, deviceHeight, TOWN_TILE, undefined, cssShortSide);
  }
  const short = Math.min(deviceWidth, deviceHeight);
  const portrait = deviceHeight > deviceWidth;
  const phone = cssShortSide < (portrait ? PHONE_SHORT_SIDE_CSS : 500);
  const tiles = (phone ? TOWN_SHORT_SIDE_TILES.phone : TOWN_SHORT_SIDE_TILES.other)[portrait ? "portrait" : "landscape"];
  const fit = Math.floor(short / (tiles * TOWN_TILE));
  const cover = Math.max(
    Math.ceil(deviceWidth / ((TOWN_COLS + 1.5) * TOWN_TILE)),
    Math.ceil(deviceHeight / ((TOWN_ROWS + 1.5) * TOWN_TILE)),
  );
  return Math.max(1, fit, cover);
}

/**
 * How far (world px) to move the camera's centre down so the player sits in
 * the middle of the part of the screen that the touch pad leaves free.
 * `coverCss` is how many CSS px of the bottom the pad covers.
 */
export function padCameraBias(coverCss: number, dpr: number, scale: number): number {
  if (!(coverCss > 0) || !(scale > 0)) return 0;
  return (coverCss * (dpr > 0 ? dpr : 1)) / scale / 2;
}

/**
 * World px to lift the camera view near the bottom of the town on portrait
 * touch screens: 64 on the fishing pier spot (pier tiles or (12, 23)) so it
 * rises clear of the pad, and 24 on any other tile with tileY >= 22 so the
 * hero at the pond's shore and the south road stays above the pad.
 */
export function pierCameraLift(tileX: number, tileY: number): number {
  if (isPierTile(tileX, tileY) || (tileX === 12 && tileY === 23)) return 64;
  return tileY >= 22 ? 24 : 0;
}

/**
 * Seconds since the last frame, from 0 to 0.05. Never negative: after a room the first
 * frame can carry a time from before the loop restarted, and running time backwards threw
 * the camera off the map (blank town, seen live 2026-12-24).
 */
export function frameSeconds(now: number, last: number): number {
  return Math.min(0.05, Math.max(0, (now - last) / 1000));
}

/** Camera top-left in world px, centred on the target, clamped to the map. */
export function cameraFor(
  centerX: number,
  centerY: number,
  viewW: number,
  viewH: number,
  worldW: number,
  worldH: number,
): { x: number; y: number } {
  const clamp = (v: number, size: number, world: number) =>
    world <= size ? (world - size) / 2 : Math.min(Math.max(v - size / 2, 0), world - size);
  return { x: Math.round(clamp(centerX, viewW, worldW)), y: Math.round(clamp(centerY, viewH, worldH)) };
}

/** Static map collision plus extra blocked tiles (actors). */
export function makeBlocked(extra: TilePoint[]): BlockedFn {
  return (x, y) => isTownTileSolid(x, y) || extra.some((t) => t.x === x && t.y === y);
}

// ---------------------------------------------------------------- name tags

/** Tiles within which townsfolk and Jai show their name tags (Owner, 2026-12-26). */
export const NAME_TAG_TILES = 3;

export function nameTagShown(hero: { x: number; y: number }, who: { x: number; y: number }): boolean {
  return Math.hypot(hero.x - who.x, hero.y - who.y) <= NAME_TAG_TILES;
}

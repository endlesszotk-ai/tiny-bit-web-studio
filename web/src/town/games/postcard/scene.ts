/**
 * The living corner of town in front of the postcard camera: a hero who poses,
 * cats who stroll, chase and come to sit, Jai who runs past or sneaks in, a
 * letter with wings and the wind. Pure: time from `stepScene`, dice from
 * `rand`. Positions are tiles, as in the town.
 */
import { attackPoseCol, type HeroClass } from "../../townAttack.ts";
import { boxBlocked, createFreeHero, heroTile, steerToward, stepFreeHero, type FreeHero } from "../../freeMove.ts";
import { findPath, type Dir, type Season } from "../../townLogic.ts";
import { TOWN_SPAWN, TOWN_TILE, isTownTileSolid, reachableFrom, type TilePoint } from "../../townMap.ts";
import type { CatCoat } from "../../townCast.ts";

/** What the camera sees, in tiles: 168 x 112 px. */
export const FRAME = { w: 168 / TOWN_TILE, h: 112 / TOWN_TILE } as const;

export type SpotId = "post" | "cafe" | "pond" | "inn" | "fountain";
export interface Spot {
  id: SpotId;
  /** The frame's top-left corner, in tiles. */
  x: number;
  y: number;
  hero: TilePoint;
  /** Where something tall in front begins to hide the ground, in tiles; the frame's foot when missing. */
  floor?: number;
}

/** Postcard camera spots for the expanded 42x29 map (Owner, 2026-12-26). */
export const SPOTS: readonly Spot[] = [
  { id: "post", x: 24.5, y: 5, hero: { x: 29, y: 10 } },
  { id: "cafe", x: 24.5, y: 13.75, hero: { x: 29, y: 18 } },
  { id: "pond", x: 3.75, y: 18.5, hero: { x: 12, y: 21 }, floor: 25 },
  { id: "inn", x: 2.5, y: 4.75, hero: { x: 7, y: 10 } },
  { id: "fountain", x: 14.25, y: 12.5, hero: { x: 19, y: 17 } },
];

export type PhotoTime = "day" | "evening" | "night";
export const PHOTO_TIMES: readonly PhotoTime[] = ["day", "evening", "night"];
export const PHOTO_SEASONS: readonly Season[] = ["winter", "spring", "summer", "autumn"];

/** Things worth a frame of film; the order is the bit in the album, so only add at the end. */
export const TAGS = [
  "cat",
  "cats",
  "beside",
  "chase",
  "sneak",
  "dash",
  "letter",
  "pose",
  "night",
  "wind",
  "team",
  "empty",
] as const;
export type TagId = (typeof TAGS)[number];

export const TAG_POINTS: Readonly<Record<TagId, number>> = {
  cat: 5,
  cats: 10,
  beside: 40,
  chase: 40,
  sneak: 35,
  dash: 40,
  letter: 50,
  pose: 15,
  night: 10,
  wind: 20,
  team: 25,
  empty: 10,
};
/** Extra for the very best instant of a passing moment. */
export const PEAK_POINTS = 20;
/** Moments that pass by. */
const PASSING: readonly TagId[] = ["chase", "sneak", "dash", "letter"];
/** From here on the viewfinder turns gold: a moment is in the frame. */
export const HOT_POINTS = 40;

export interface Walker {
  x: number;
  y: number;
  facing: Dir;
  moving: boolean;
  walkClock: number;
  path: readonly TilePoint[];
  speed: number;
}

export interface Cat extends Walker {
  coat: CatCoat;
  mode: "idle" | "stroll" | "visit" | "sit" | "chase" | "flee";
  /** Seconds left of a rest; a startled hop counts up in `hop`. */
  wait: number;
  hop: number;
}

export interface Jai extends Walker {
  act: "dash" | "sneak" | null;
  phase: "go" | "pose" | "leave";
  /** Seconds in this phase. */
  t: number;
}

export type GroundMoment = "chase" | "dash" | "sneak";
export type AirMoment = "letter" | "wind";
export type MomentId = GroundMoment | AirMoment;
const GROUND: readonly GroundMoment[] = ["chase", "dash", "sneak"];
const AIR: readonly AirMoment[] = ["letter", "wind"];
export const MOMENTS: readonly MomentId[] = [...GROUND, ...AIR];

export interface Letter {
  x: number;
  y: number;
  dir: 1 | -1;
  t: number;
}

export interface Scene {
  spot: number;
  time: PhotoTime;
  season: Season;
  hero: FreeHero;
  heroClass: HeroClass;
  heroPath: readonly TilePoint[];
  /** Seconds the hero has stood still, and into the pose (null = not posing). */
  still: number;
  pose: number | null;
  cats: readonly Cat[];
  jai: Jai;
  letter: Letter | null;
  /** Seconds into a gust, or null. */
  wind: number | null;
  /** What runs on the ground now; the air has its own turn, so two moments can meet in one photo. */
  moment: GroundMoment | null;
  last: Readonly<{ ground: GroundMoment | null; air: AirMoment | null }>;
  /** Seconds until the next moment on the ground and in the air. */
  gap: number;
  airGap: number;
  /** Played first, so the wanted moment always turns up. */
  wanted: MomentId | null;
  /** The very first photo: one cat walks in, sits down beside the hero and stays; nothing else happens. */
  first: boolean;
}

export const POSE_SECONDS = 0.7;
const STILL_FOR_CAT = 2;
const CAT_VISIT_SECONDS = 3.5;
const SNEAK_POSE_SECONDS = 3.5;
export const WIND_SECONDS = 4;
const FIRST_GAP = 4.5;
const FIRST_AIR_GAP = 8;
/** A chase runs out of breath after this many tiles. */
const CHASE_TILES = 24;

const REACHABLE = reachableFrom(TOWN_SPAWN);
const open = (x: number, y: number) => REACHABLE.has(`${x},${y}`);
const pickOne = <T>(list: readonly T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/** The lowest line on which something can be seen, in tiles. */
const floorOf = (spot: Spot) => Math.min(spot.floor ?? Infinity, spot.y + FRAME.h);

export const spotOf = (s: Pick<Scene, "spot">): Spot => SPOTS[s.spot];

/** Tiles to stand on that the camera sees, a little inside its edges. */
function framedTiles(spot: Spot): TilePoint[] {
  const out: TilePoint[] = [];
  for (let y = Math.ceil(spot.y + 0.6); y + 1 <= floorOf(spot); y += 1) {
    for (let x = Math.ceil(spot.x + 0.2); x + 1 <= spot.x + FRAME.w; x += 1) if (open(x, y)) out.push({ x, y });
  }
  return out;
}

/** A tile just out of sight on one side from which the frame can be walked into, or null. */
function wingTile(spot: Spot, side: "left" | "right", rand: () => number): TilePoint | null {
  for (let out = 0; out < 3; out += 1) {
    const x = side === "left" ? Math.floor(spot.x) - 1 - out : Math.ceil(spot.x + FRAME.w) + out;
    const rows: TilePoint[] = [];
    for (let y = Math.ceil(spot.y + 1.5); y + 1 <= floorOf(spot); y += 1) if (open(x, y)) rows.push({ x, y });
    if (rows.length) return pickOne(rows, rand);
  }
  return null;
}

const tileOf = (w: { x: number; y: number }): TilePoint => ({ x: Math.round(w.x), y: Math.round(w.y) });
const route = (from: TilePoint, to: TilePoint): TilePoint[] => findPath(from, to, (x, y) => !open(x, y)) ?? [];

/** Through every stop in turn. */
function routeVia(from: TilePoint, stops: readonly TilePoint[]): TilePoint[] {
  const path: TilePoint[] = [];
  let at = from;
  for (const stop of stops) {
    path.push(...route(at, stop));
    at = stop;
  }
  return path;
}

const COATS: readonly CatCoat[] = ["ginger", "tuxedo"];

function settle(spot: number, rand: () => number): Pick<Scene, "spot" | "hero" | "heroPath" | "still" | "pose" | "cats" | "jai" | "letter" | "wind" | "moment" | "gap" | "airGap"> {
  const place = SPOTS[spot];
  const tiles = framedTiles(place).filter((t) => Math.hypot(t.x - place.hero.x, t.y - place.hero.y) > 1.8);
  return {
    spot,
    hero: createFreeHero(place.hero, "down"),
    heroPath: [],
    still: 0,
    pose: null,
    cats: COATS.map((coat) => ({
      ...pickOne(tiles, rand),
      coat,
      facing: rand() < 0.5 ? "left" : "right",
      moving: false,
      walkClock: rand(),
      path: [],
      speed: 1.6,
      mode: "idle",
      wait: 1 + rand() * 3,
      hop: 0,
    })),
    jai: { x: -9, y: -9, facing: "down", moving: false, walkClock: 0, path: [], speed: 0, act: null, phase: "go", t: 0 },
    letter: null,
    wind: null,
    moment: null,
    gap: FIRST_GAP,
    airGap: FIRST_AIR_GAP,
  };
}

export function newScene(
  look: { spot: number; time: PhotoTime; season: Season; heroClass: HeroClass; wanted: MomentId | null },
  rand: () => number,
  first = false,
): Scene {
  const scene: Scene = { ...look, ...settle(look.spot, rand), last: { ground: null, air: null }, first };
  return first ? { ...scene, cats: [guestCat(scene, rand)], gap: Infinity, airGap: Infinity } : scene;
}

/** The first photo's cat: out of sight, on its way to the seat beside the hero. */
function guestCat(s: Scene, rand: () => number): Cat {
  const spot = spotOf(s);
  const from = wingTile(spot, "right", rand) ?? wingTile(spot, "left", rand) ?? spot.hero;
  const seat = seatBeside(spot.hero) ?? spot.hero;
  return { ...s.cats[0], ...from, mode: "visit", speed: 1.5, path: route(from, seat) };
}

const seatBeside = (at: TilePoint) => [1, -1].map((dx) => ({ x: at.x + dx, y: at.y })).find((t) => open(t.x, t.y));

/** Is the first photo's cat in its seat? */
export const guestSits = (s: Scene): boolean => s.first && s.cats[0].mode === "sit";

/** The joke of the first photo: Jai pops up behind the hero. */
export const popUp = (s: Scene): Scene => ({ ...s, jai: { ...s.jai, ...behind(s), act: "sneak", phase: "pose", t: 0, facing: "down", moving: false, path: [] } });

/** The camera moves to the next corner of town. */
export const nextSpot = (s: Scene, rand: () => number): Scene => ({ ...s, ...settle((s.spot + 1) % SPOTS.length, rand) });

const after = <T>(list: readonly T[], item: T): T => list[(list.indexOf(item) + 1) % list.length];
export const nextTime = (s: Scene): Scene => ({ ...s, time: after(PHOTO_TIMES, s.time) });
export const nextSeason = (s: Scene): Scene => ({ ...s, season: after(PHOTO_SEASONS, s.season) });

/** The hero strikes the class's own pose. */
export const strikePose = (s: Scene): Scene =>
  s.pose !== null && s.pose < POSE_SECONDS * 0.6 ? s : { ...s, pose: 0, heroPath: [], still: 0 };

/** Sheet column of the pose, held at its best cell so there is something to catch. */
export function poseCol(s: Scene): number | undefined {
  return s.pose === null ? undefined : attackPoseCol(s.heroClass, Math.min(s.pose, 0.17));
}

/** Walk to the tile under a tap; a tap on a wall goes to the nearest free tile. */
export function walkTo(s: Scene, at: { x: number; y: number }): Scene {
  const tiles = framedTiles(spotOf(s));
  const goal = tiles.reduce((best, t) => (Math.hypot(t.x + 0.5 - at.x, t.y + 0.7 - at.y) < Math.hypot(best.x + 0.5 - at.x, best.y + 0.7 - at.y) ? t : best), tiles[0]);
  return { ...s, heroPath: route(heroTile(s.hero), goal) };
}

// ------------------------------------------------------------------- movement

function walk<W extends Walker>(w: W, dt: number): W {
  if (w.path.length === 0) return w.moving ? { ...w, moving: false } : w;
  let { x, y, facing } = w;
  let path = w.path;
  let left = w.speed * dt;
  while (left > 0 && path.length > 0) {
    const [next] = path;
    const dx = next.x - x;
    const dy = next.y - y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-6) facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    if (d <= left) {
      ({ x, y } = next);
      path = path.slice(1);
      left -= d;
    } else {
      x += (dx / d) * left;
      y += (dy / d) * left;
      left = 0;
    }
  }
  return { ...w, x, y, facing, path, moving: true, walkClock: w.walkClock + dt };
}

const gapBetween = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function stepHero(s: Scene, dt: number, input: { x: number; y: number }): Pick<Scene, "hero" | "heroPath" | "still" | "pose"> {
  const spot = spotOf(s);
  const pose = s.pose === null || s.pose + dt >= POSE_SECONDS ? null : s.pose + dt;
  let { heroPath } = s;
  let go = input;
  if (input.x !== 0 || input.y !== 0) heroPath = [];
  while (heroPath.length > 0 && gapBetween(s.hero, heroPath[0]) < 0.12) heroPath = heroPath.slice(1);
  if (heroPath.length > 0) go = steerToward(s.hero, heroPath[0].x, heroPath[0].y);
  if (pose !== null) go = { x: 0, y: 0 };
  // The hero stays in the picture.
  const blocked = (x: number, y: number) =>
    isTownTileSolid(x, y) || x < spot.x - 0.3 || y < spot.y - 0.5 || x + 1 > spot.x + FRAME.w + 0.3 || y + 1 > spot.y + FRAME.h + 0.2;
  const hero = boxBlocked(s.hero.x, s.hero.y, blocked) ? s.hero : stepFreeHero(s.hero, go, dt, blocked, { speed: 4.6 });
  const resting = go.x === 0 && go.y === 0;
  const still = resting ? s.still + dt : 0;
  // Left alone, the hero turns to the camera.
  return { hero: still > 0.35 && pose === null && hero.facing !== "down" ? { ...hero, facing: "down" } : hero, heroPath, still, pose };
}

function stepCat(cat: Cat, s: Scene, dt: number, rand: () => number): Cat {
  const hop = cat.hop > 0 ? Math.max(0, cat.hop - dt) : 0;
  const near = gapBetween(cat, s.hero);
  const heroRuns = s.still === 0 && s.pose === null;
  const free = cat.mode !== "chase" && cat.mode !== "flee";
  // Walk into a cat, or swing beside it, and it is off with a hop.
  if (free && ((heroRuns && near < 1.05) || (s.pose !== null && s.pose < 0.1 && near < 1.7))) {
    const away = cat.x < s.hero.x ? "left" : "right";
    const out = wingTile(spotOf(s), away, rand) ?? pickOne(framedTiles(spotOf(s)), rand);
    return { ...cat, mode: "flee", hop: 0.3, speed: 5, path: route(tileOf(cat), out) };
  }
  const moved = walk({ ...cat, hop }, dt);
  if (moved.path.length > 0) {
    // The hero wandered off: no lap to sit beside any more.
    return moved.mode === "visit" && heroRuns ? { ...moved, mode: "stroll" } : moved;
  }
  if (cat.mode === "visit") return { ...moved, mode: "sit", wait: s.first ? Infinity : CAT_VISIT_SECONDS, facing: "down" };
  if (cat.mode === "sit" && cat.wait - dt <= 0) return { ...moved, mode: "idle", wait: 0 };
  if (cat.mode === "flee") return { ...moved, mode: "idle", wait: 3 + rand() * 2 };
  if (cat.mode === "chase" || cat.mode === "stroll") return { ...moved, mode: "idle", wait: 1 + rand() * 2.5 };
  const wait = cat.wait - dt;
  if (wait > 0) return { ...moved, wait };
  const tiles = framedTiles(spotOf(s));
  // Now and then a cat strolls out of the picture and back.
  const wing = rand() < 0.35 ? wingTile(spotOf(s), rand() < 0.5 ? "left" : "right", rand) : null;
  return { ...moved, mode: "stroll", speed: 1.6, wait: 0, path: route(tileOf(cat), wing ?? pickOne(tiles, rand)) };
}

/** A patient hero gets company: the nearest idle cat comes over. */
function callCat(cats: readonly Cat[], s: Scene): readonly Cat[] {
  // Every few seconds of standing still, not all the time.
  if (s.still % 7 < STILL_FOR_CAT || s.still % 7 > STILL_FOR_CAT + 0.5 || s.moment === "chase" || cats.some((c) => c.mode === "visit" || c.mode === "sit")) return cats;
  const at = heroTile(s.hero);
  const seat = [-1, 1].map((dx) => ({ x: at.x + dx, y: at.y })).find((t) => open(t.x, t.y));
  const idle = cats.filter((c) => c.mode === "idle" || c.mode === "stroll");
  if (!seat || idle.length === 0) return cats;
  const chosen = idle.reduce((a, b) => (gapBetween(a, s.hero) <= gapBetween(b, s.hero) ? a : b));
  return cats.map((c) => (c === chosen ? { ...c, mode: "visit", speed: 2.6, path: route(tileOf(c), seat) } : c));
}

function stepJai(s: Scene, dt: number): Jai {
  const { jai } = s;
  if (jai.act === null) return jai;
  const moved = walk({ ...jai, t: jai.t + dt }, dt);
  if (jai.act === "dash") return moved.path.length === 0 ? { ...moved, act: null, x: -9, y: -9 } : moved;
  if (jai.phase === "go" && moved.path.length === 0) {
    // Right behind the hero: up he pops, looking straight into the lens.
    const back = behind(s);
    return gapBetween(moved, back) < 0.3 || jai.t > 8 ? { ...moved, phase: "pose", t: 0, facing: "down" } : { ...moved, path: route(tileOf(moved), back) };
  }
  if (jai.phase === "pose") {
    if (jai.t < SNEAK_POSE_SECONDS) return { ...moved, facing: "down" };
    const spot = spotOf(s);
    const out = wingTile(spot, "right", () => 0) ?? wingTile(spot, "left", () => 0) ?? spot.hero;
    return { ...moved, phase: "leave", t: 0, speed: 4.5, path: route(tileOf(moved), out) };
  }
  return jai.phase === "leave" && moved.path.length === 0 ? { ...moved, act: null, x: -9, y: -9 } : moved;
}

/** The free tile behind the hero, or beside. */
function behind(s: Scene): TilePoint {
  const at = heroTile(s.hero);
  const seats = [
    { x: at.x + 1, y: at.y - 1 },
    { x: at.x - 1, y: at.y - 1 },
    { x: at.x, y: at.y - 1 },
    { x: at.x + 1, y: at.y },
    { x: at.x - 1, y: at.y },
  ];
  return seats.find((t) => open(t.x, t.y)) ?? at;
}

// -------------------------------------------------------------------- moments

/** The wanted moment first, else any but the last one. */
function chooseMoment<M extends MomentId>(list: readonly M[], last: M | null, wanted: MomentId | null, rand: () => number): M {
  const asked = list.find((m) => m === wanted);
  return asked ?? pickOne(list.filter((m) => m !== last), rand);
}

function startAir(s: Scene, rand: () => number): Scene {
  const id = chooseMoment(AIR, s.last.air, s.wanted, rand);
  const base: Scene = { ...s, last: { ...s.last, air: id }, wanted: id === s.wanted ? null : s.wanted };
  if (id === "wind") return { ...base, wind: 0 };
  const spot = spotOf(s);
  const dir = rand() < 0.5 ? 1 : -1;
  return { ...base, letter: { x: dir > 0 ? spot.x - 2 : spot.x + FRAME.w + 1, y: spot.y + 2.2 + rand() * 1.2, dir, t: 0 } };
}

function startGround(s: Scene, rand: () => number): Scene {
  const id = chooseMoment(GROUND, s.last.ground, s.wanted, rand);
  const spot = spotOf(s);
  const side = rand() < 0.5 ? "left" : "right";
  const other = side === "left" ? "right" : "left";
  const base: Scene = { ...s, moment: id, last: { ...s.last, ground: id }, wanted: id === s.wanted ? null : s.wanted };
  const tiles = framedTiles(spot);
  if (id === "chase") {
    // Two cats, out along one path, back along another.
    const [first, second] = [...s.cats].sort((a, b) => gapBetween(a, midOf(spot)) - gapBetween(b, midOf(spot)));
    const from = tileOf(first);
    const far = (t: TilePoint) => tiles.reduce((a, b) => (gapBetween(a, t) + rand() * 2 >= gapBetween(b, t) ? a : b));
    const one = far(from);
    const two = far(one);
    const path = routeVia(from, [one, two, pickOne(tiles, rand)]).slice(0, CHASE_TILES);
    return {
      ...base,
      cats: s.cats.map((c) =>
        c === first
          ? { ...c, mode: "chase", speed: 2.8, path, hop: 0.25 }
          : c === second
            ? { ...c, mode: "chase", speed: 3.4, path: [...route(tileOf(c), from), ...path] }
            : c,
      ),
    };
  }
  const start = wingTile(spot, side, rand) ?? wingTile(spot, other, rand);
  if (!start) return { ...base, moment: null, gap: 1 };
  if (id === "sneak") return { ...base, jai: { ...s.jai, ...start, act: "sneak", phase: "go", t: 0, speed: 3, path: route(start, behind(s)) } };
  const cameLeft = start.x < spot.x;
  const exit = wingTile(spot, cameLeft ? "right" : "left", rand);
  const edge = tiles.reduce((a, b) => (cameLeft ? b.x > a.x : b.x < a.x) ? b : a);
  return { ...base, jai: { ...s.jai, ...start, act: "dash", phase: "go", t: 0, speed: 3.2, path: routeVia(start, exit ? [exit] : [edge, start]) } };
}

const midOf = (spot: Spot) => ({ x: spot.x + FRAME.w / 2 - 0.5, y: spot.y + FRAME.h * 0.65 });

const groundClear = (s: Scene): boolean => (s.moment === "chase" ? !s.cats.some((c) => c.mode === "chase") : s.jai.act === null);

/** Holds the leader's tail: the second cat never overtakes. */
function keepChase(cats: readonly Cat[]): readonly Cat[] {
  const chasing = cats.filter((c) => c.mode === "chase");
  if (chasing.length < 2) return cats;
  const [ahead, tail] = chasing[0].path.length <= chasing[1].path.length ? chasing : [chasing[1], chasing[0]];
  const speed = gapBetween(ahead, tail) < 1.5 ? 2.2 : 3.8;
  return cats.map((c) => (c === tail ? { ...c, speed } : c));
}

export function stepScene(s: Scene, dt: number, input: { x: number; y: number }, rand: () => number): Scene {
  if (dt <= 0) return s;
  let next: Scene = { ...s, ...stepHero(s, dt, input) };
  next = { ...next, cats: callCat(keepChase(next.cats.map((c) => stepCat(c, next, dt, rand))), next), jai: stepJai(next, dt) };
  if (next.letter) {
    const { x, y, dir, t } = next.letter;
    const at = { x: x + dir * 1.4 * dt, y, dir, t: t + dt };
    const { x: left } = spotOf(s);
    next = { ...next, letter: at.x < left - 2.5 || at.x > left + FRAME.w + 1.5 ? null : at };
  }
  if (next.wind !== null) next = { ...next, wind: next.wind + dt >= WIND_SECONDS ? null : next.wind + dt };
  // One thing at a time: the ground and the air take turns.
  const inAir = next.letter !== null || next.wind !== null;
  if (next.moment !== null) return groundClear(next) ? { ...next, moment: null, gap: 2 + rand() * 1.5 } : next;
  if (inAir) return next;
  next = { ...next, gap: next.gap - dt, airGap: next.airGap - dt };
  const airFirst = next.wanted !== null && AIR.some((m) => m === next.wanted);
  if (next.airGap <= 0 || (airFirst && next.gap <= 0)) return { ...startAir(next, rand), airGap: 9 + rand() * 6, gap: Math.max(next.gap, 1.5) };
  return next.gap <= 0 ? startGround(next, rand) : next;
}

/** Where the letter flutters, in tiles. */
export const letterAt = (l: Letter) => ({ x: l.x, y: l.y + Math.sin(l.t * 3.2) * 0.7 });

// -------------------------------------------------------------------- the photo

export interface Caught {
  tags: readonly TagId[];
  points: number;
  /** The very best instant of a passing moment. */
  peak: boolean;
}

/**
 * What a photo taken now would show. What an earlier photo already has (`had`)
 * counts nothing, so three frames want three moments.
 */
export function catchNow(s: Scene, had: readonly TagId[] = []): Caught {
  const spot = spotOf(s);
  const seen = (a: { x: number; y: number }, inset = 0) =>
    a.x + 0.5 > spot.x + inset && a.x + 0.5 < spot.x + FRAME.w - inset && a.y + 0.5 > spot.y + 0.3 && a.y + 0.5 < floorOf(spot);
  const tags: TagId[] = [];
  let peak = false;
  const cats = s.cats.filter((c) => seen(c, 0.2));
  if (cats.length === 1) tags.push("cat");
  if (cats.length > 1) tags.push("cats");
  if (cats.some((c) => c.mode === "sit" && gapBetween(c, s.hero) < 1.7)) tags.push("beside");
  const chasing = cats.filter((c) => c.mode === "chase");
  if (chasing.length > 1 && gapBetween(chasing[0], chasing[1]) < 4) {
    tags.push("chase");
    peak ||= gapBetween(chasing[0], chasing[1]) < 2 && chasing.every((c) => seen(c, 1.5));
  }
  const { jai } = s;
  const jaiSeen = jai.act !== null && seen(jai, 0.5);
  if (jaiSeen && jai.act === "sneak" && jai.phase === "pose" && gapBetween(jai, s.hero) < 2.2) {
    tags.push("sneak");
    peak ||= jai.t > 0.35 && jai.t < 1.35;
  }
  if (jaiSeen && jai.act === "dash") {
    tags.push("dash");
    peak ||= Math.abs(jai.x - midOf(spot).x) < 2.2;
  }
  const letterSeen = s.letter !== null && seen(letterAt(s.letter), 0.7);
  if (s.letter !== null && letterSeen) {
    tags.push("letter");
    peak ||= Math.abs(s.letter.x - midOf(spot).x) < 2.2;
  }
  if (s.pose !== null && s.pose < POSE_SECONDS * 0.85) tags.push("pose");
  if (s.time === "night") tags.push("night");
  if (s.wind !== null && s.wind > 0.5 && s.wind < WIND_SECONDS - 0.4) tags.push("wind");
  if (jaiSeen && cats.length > 0) tags.push("team");
  if (cats.length === 0 && !jaiSeen && !letterSeen) tags.push("empty");
  const fresh = tags.filter((t) => !had.includes(t));
  const points = fresh.reduce((sum, t) => sum + TAG_POINTS[t], 0) + (peak && fresh.some((t) => PASSING.includes(t)) ? PEAK_POINTS : 0);
  return { tags, points, peak };
}


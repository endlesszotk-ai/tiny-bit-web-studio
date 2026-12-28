/**
 * Remember the visitor on this device (Owner, 2026-12-17: "ให้จดจำลูกค้าใน
 * เครื่องนี้ไว้ ... กดกลับเมืองก็ต้องกลับไปที่เดิม ไม่ต้องโหลดดิ้งไม่ต้องเลือก
 * ตัวละครไม่ขึ้นข้อความทักทายใหม่").
 *
 * One small record in localStorage only, nothing is sent anywhere: the hero,
 * the tile the hero stands on and its facing, and whether the first-visit
 * greeting (the town map that opens on first spawn) was already shown.
 * The Jai welcome chatbox planned next can reuse `greeted`.
 *
 * The record is versioned. Anything missing, broken, from another version or
 * naming a hero that no longer exists reads as "no save", so the visitor gets
 * the normal first visit. A tile that the map no longer allows (solid or cut
 * off) falls back to the spawn, keeping the hero.
 */
import { HERO_CHOICES } from "./townCast.ts";
import type { Dir8 } from "./freeMove.ts";
import { GAMES, GAME_IDS, betterScore, type GameId, type GameRoom } from "./games/registry.ts";
import { isInteriorId, type InteriorId } from "./interiors.ts";
import { TOWN_SPAWN, isTownTileSolid, reachableFrom, type TilePoint } from "./townMap.ts";

export const TOWN_SAVE_KEY = "tinybit-town-save";
export const TOWN_SAVE_VERSION = 1;
/**
 * Id of the style element that the root layout's inline script adds before
 * the page paints when a save exists: it hides the loading screen and the
 * hero select, so a returning visitor never sees them flash on a refresh.
 * The town removes it when the save turns out unusable.
 */
export const TOWN_RETURN_STYLE_ID = "town-return-style";

export interface TownSave {
  v: typeof TOWN_SAVE_VERSION;
  /** `HERO_CHOICES[].id`. */
  hero: string;
  tile: TilePoint;
  /** 8-way since BH-R4-1, so a diagonal facing survives a reload. */
  facing: Dir8;
  /** The first-visit greeting was shown. */
  greeted: boolean;
}

const DIRS: readonly Dir8[] = ["up", "down", "left", "right", "up-right", "down-right", "down-left", "up-left"];

let reachable: Set<string> | null = null;
function isReachable(t: TilePoint): boolean {
  reachable ??= reachableFrom(TOWN_SPAWN);
  return reachable.has(`${t.x},${t.y}`);
}

function isTile(t: unknown): t is TilePoint {
  if (typeof t !== "object" || t === null) return false;
  const { x, y } = t as Record<string, unknown>;
  return Number.isInteger(x) && Number.isInteger(y);
}

/** The stored text, or null for "no save" (first visit). Never throws. */
export function parseTownSave(raw: string | null | undefined): TownSave | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.v !== TOWN_SAVE_VERSION) return null;
  if (typeof d.hero !== "string" || !HERO_CHOICES.some((h) => h.id === d.hero)) return null;
  if (!isTile(d.tile) || typeof d.facing !== "string" || !DIRS.includes(d.facing as Dir8)) return null;
  if (typeof d.greeted !== "boolean") return null;
  const tileOk = !isTownTileSolid(d.tile.x, d.tile.y) && isReachable(d.tile);
  return {
    v: TOWN_SAVE_VERSION,
    hero: d.hero,
    tile: tileOk ? { x: d.tile.x, y: d.tile.y } : { ...TOWN_SPAWN },
    facing: tileOk ? (d.facing as Dir8) : "up",
    greeted: d.greeted,
  };
}

/** The text to store. */
export function townSaveValue(save: Omit<TownSave, "v">): string {
  return JSON.stringify({
    v: TOWN_SAVE_VERSION,
    hero: save.hero,
    tile: { x: save.tile.x, y: save.tile.y },
    facing: save.facing,
    greeted: save.greeted,
  });
}

/** Rooms whose intro has played (Owner, 2026-12-24); apart from the town save, so its version and validity rules stay as they are. */
export const ROOM_INTRO_KEY = "tinybit-town-rooms";

/**
 * Rooms whose mini-game stamp was earned (the Owner approved the stamps plan
 * 2026-12-24): a JSON array of ids, the gallery's among them.
 */
export const STAMP_KEY = "tinybit-town-stamps";

/** Best score per mini-game: `{ [GameId]: number }`. */
export const BEST_KEY = "tinybit-town-best";

/** "1" once the visitor chose the slow pace, shared by every mini-game. */
export const SLOW_KEY = "tinybit-town-slow";

/** What Jai has already shown in each mini-game: `{ [GameId]: step ids }`. */
export const TAUGHT_KEY = "tinybit-town-taught";

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function idsIn<T extends string>(raw: string | null, isId: (id: string) => id is T): T[] {
  const data = parseJson(raw);
  if (!Array.isArray(data)) return [];
  return [...new Set(data.filter((id): id is T => typeof id === "string" && isId(id)))];
}

/** The stored room ids; anything broken reads as none. Never throws. */
export function parseRoomIntros(raw: string | null): InteriorId[] {
  return idsIn(raw, isInteriorId);
}

/** The stored stamps; anything broken reads as none. Never throws. */
export function parseStamps(raw: string | null): GameRoom[] {
  return idsIn(raw, (id): id is GameRoom => id === "gallery" || isInteriorId(id));
}

/** The text to store once `room`'s stamp is earned too. */
export function stampsValue(earned: readonly GameRoom[], room: GameRoom): string {
  return JSON.stringify([...new Set([...earned, room])]);
}

export type BestScores = Partial<Record<GameId, number>>;

/** The stored best scores; anything broken is left out. Never throws. */
export function parseBest(raw: string | null): BestScores {
  const data = parseJson(raw);
  if (typeof data !== "object" || data === null) return {};
  const scores = data as Record<string, unknown>;
  const best: BestScores = {};
  for (const id of GAME_IDS) {
    const score = Object.hasOwn(scores, id) ? scores[id] : null;
    if (typeof score === "number" && Number.isFinite(score)) best[id] = score;
  }
  return best;
}

/** The text to store after `score` in `id`: the better of the two stays. */
export function bestValue(best: BestScores, id: GameId, score: number): string {
  return JSON.stringify({ ...best, [id]: betterScore(GAMES[id], best[id] ?? null, score) });
}

export type TaughtId = GameId | "fishing";
const TAUGHT_IDS: readonly TaughtId[] = [...GAME_IDS, "fishing"];

export type Taught = Partial<Record<TaughtId, readonly string[]>>;

/** Anything broken reads as nothing taught yet. Never throws. */
export function parseTaught(raw: string | null): Taught {
  const data = parseJson(raw);
  if (typeof data !== "object" || data === null) return {};
  const taught: Taught = {};
  for (const id of TAUGHT_IDS) {
    const steps: unknown = Object.hasOwn(data, id) ? (data as Record<string, unknown>)[id] : null;
    if (Array.isArray(steps)) taught[id] = steps.filter((s) => typeof s === "string");
  }
  return taught;
}

export const taughtValue = (taught: Taught, id: TaughtId, steps: readonly string[]): string => JSON.stringify({ ...taught, [id]: steps });

export function parseSlow(raw: string | null): boolean {
  return raw === "1";
}

/** "1" once ลุงแห้ว has lent his lucky rod. */
export const ROD_KEY = "tinybit-town-rod";

export function parseRod(raw: string | null): boolean {
  return raw === "1";
}

/** The text to store once `id` has played its intro too. */
export function roomIntrosValue(seen: readonly InteriorId[], id: InteriorId): string {
  return JSON.stringify([...new Set([...seen, id])]);
}

/** Index of the saved hero in `HERO_CHOICES` (0 when unknown). */
export function heroIndexOf(id: string): number {
  return Math.max(0, HERO_CHOICES.findIndex((h) => h.id === id));
}

/**
 * The inline script for the root layout's head. It runs before the page
 * paints: when a save exists it adds a style that hides the loading screen
 * and the hero select (`[data-town-first-visit]`), so a refresh opens
 * straight on the town. Any storage error leaves the first visit as it is.
 */
export const TOWN_RETURN_SCRIPT =
  `(function(){try{if(localStorage.getItem(${JSON.stringify(TOWN_SAVE_KEY)})){` +
  `var s=document.createElement("style");s.id=${JSON.stringify(TOWN_RETURN_STYLE_ID)};` +
  `s.textContent="#town-view [data-town-first-visit]{visibility:hidden!important}";` +
  `document.head.appendChild(s)}}catch(e){}})()`;

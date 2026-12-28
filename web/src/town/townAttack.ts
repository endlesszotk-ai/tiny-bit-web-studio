/**
 * Lab town: the hero's B attack (Owner, 2026-12-17: "เพิ่มลูกเล่นให้กดปุ่ม b
 * เพื่อโจมตีได้ ตามอาชีพที่เลือก"). Pure logic, no React or canvas.
 *
 * - Warrior: sword swing on the 1 tile in front.
 * - Archer: an arrow flies up to 3 tiles.
 * - Mage: a fireball flies up to 2 tiles.
 *
 * A shot stops at anything solid on the map. If it reaches Jai he says
 * "เอ๊อะ!" over his head; if a cat is on its way the attack never happens
 * and Jai says "ห้ามตีแมว!!!". Nothing is hurt and nothing changes.
 * The swing and cast poses are the Puny sheets' own frames; the arrow and
 * fireball are drawn by code (townRenderer).
 */
import { isTownTileSolid, type TilePoint } from "./townMap.ts";
import { DIR8_VEC, type Dir8 } from "./freeMove.ts";

export type HeroClass = "warrior" | "archer" | "mage" | "cat";
export type Projectile = "arrow" | "fireball";

export interface AttackSpec {
  /** Tiles in front the attack reaches. */
  range: number;
  /** First of the 4 Puny sheet columns of the pose (sword 4, bow 8, staff 12). */
  col: number;
  /** Seconds the pose plays; the hero stands still meanwhile. */
  pose: number;
  /** When in the pose the hit lands (sword) or the shot leaves (bow, staff). */
  release: number;
  projectile: Projectile | null;
  /** Projectile speed, tiles per second. */
  speed: number;
}

export const ATTACKS: Record<HeroClass, AttackSpec> = {
  // Owner 2026-12-19: the swing lands sooner, so the warrior is not hit first.
  warrior: { range: 1, col: 4, pose: 0.3, release: 0.09, projectile: null, speed: 0 },
  // Owner 2026-12-18: the archer attacks fastest (short pose, quick arrow).
  archer: { range: 3, col: 8, pose: 0.2, release: 0.08, projectile: "arrow", speed: 24 },
  mage: { range: 2, col: 12, pose: 0.4, release: 0.2, projectile: "fireball", speed: 8 },
  cat: { range: 1, col: 4, pose: 0.22, release: 0.07, projectile: null, speed: 0 },
};

/** Seconds between attacks, so mashing B does not spam. */
export const ATTACK_COOLDOWN = 0.55;
/** Seconds "เอ๊อะ!" stays over Jai's head. */
export const OUCH_SECONDS = 1.2;

/** The Owner's words, 2026-12-17. */
export const JAI_OUCH = "เอ๊อะ!";
export const JAI_NO_CAT = "ห้ามตีแมว!!!";

/**
 * Tiles an attack passes over, nearest first: up to `range` tiles in front,
 * stopping before the first solid map tile (walls, buildings, props, signs).
 */
export function attackTiles(from: TilePoint, facing: Dir8, range: number, solid = isTownTileSolid): TilePoint[] {
  const v = DIR8_VEC[facing];
  const out: TilePoint[] = [];
  let cur = from;
  for (let i = 1; i <= range; i += 1) {
    if (diagonalBlocked(cur, v, solid)) break;
    cur = { x: cur.x + v.x, y: cur.y + v.y };
    out.push(cur);
  }
  return out;
}

/**
 * Whether a single step from `a` by `v` is blocked: the target tile is solid,
 * or (diagonal step) both orthogonal neighbours are solid, so nothing cuts
 * through a wall corner.
 */
export function diagonalBlocked(
  a: TilePoint,
  v: { x: number; y: number },
  solid: (x: number, y: number) => boolean,
): boolean {
  if (solid(a.x + v.x, a.y + v.y)) return true;
  return v.x !== 0 && v.y !== 0 && solid(a.x + v.x, a.y) && solid(a.x, a.y + v.y);
}

export type AttackPlan =
  /** A cat is in the way: no attack, Jai says JAI_NO_CAT. */
  | { kind: "cat"; cat: number }
  /** The attack plays over `tiles` (it ends on the last one); `hitsJai` when it ends on him. */
  | { kind: "attack"; tiles: TilePoint[]; hitsJai: boolean };

/**
 * What an attack from `hero` facing `facing` does. Walked tile by tile from
 * the hero: a cat met first cancels it; Jai met first takes the hit and the
 * shot stops there (so a cat behind Jai is safe).
 */
export function planAttack(
  hero: TilePoint,
  facing: Dir8,
  cls: HeroClass,
  jaiTiles: readonly TilePoint[],
  catTiles: readonly (readonly TilePoint[])[],
  solid = isTownTileSolid,
): AttackPlan {
  const tiles = attackTiles(hero, facing, ATTACKS[cls].range, solid);
  const on = (ts: readonly TilePoint[], t: TilePoint) => ts.some((p) => p.x === t.x && p.y === t.y);
  for (let i = 0; i < tiles.length; i += 1) {
    const t = tiles[i];
    const cat = catTiles.findIndex((ts) => on(ts, t));
    if (cat >= 0) return { kind: "cat", cat };
    if (on(jaiTiles, t)) return { kind: "attack", tiles: tiles.slice(0, i + 1), hitsJai: true };
  }
  return { kind: "attack", tiles, hitsJai: false };
}

/** Seconds from pressing B until the attack reaches its last tile. */
export function attackArrival(cls: HeroClass, tiles: number): number {
  const a = ATTACKS[cls];
  return a.projectile ? a.release + Math.max(tiles, 0.5) / a.speed : a.release;
}

/** Whether B may start an attack now (seconds on one clock). */
export function canAttack(now: number, lastAttack: number | null): boolean {
  return lastAttack === null || now - lastAttack >= ATTACK_COOLDOWN - 1e-9;
}

/** Sheet column of the hero's pose `t` seconds into the attack. */
export function attackPoseCol(cls: HeroClass, t: number): number {
  const a = ATTACKS[cls];
  const i = Math.min(3, Math.max(0, Math.floor((t / a.pose) * 4)));
  return a.col + i;
}

/**
 * Where the shot is `t` seconds into the attack, in tiles from the hero's
 * tile along the facing (0.5 = the edge of the hero's tile), or null before
 * it leaves and after it lands.
 */
export function projectileDistance(cls: HeroClass, t: number, tiles: number): number | null {
  const a = ATTACKS[cls];
  if (!a.projectile || t < a.release) return null;
  const d = 0.5 + (t - a.release) * a.speed;
  const end = Math.max(tiles, 0.5);
  return d > end ? null : d;
}

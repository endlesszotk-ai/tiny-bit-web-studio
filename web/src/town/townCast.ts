/**
 * Lab town cast: which sprites the hero choices and Jai use.
 *
 * Owner's pick (2026-12-17): every character is in the Puny Characters
 * style (Shade, CC0): 32x32 cells with a ~16 px figure, rows by direction.
 * Jai is the pack's Character-Base dressed by code (townRecolor).
 * Names are game labels for this test page, not site copy.
 */
import type { HeroClass } from "./townAttack.ts";
import { PUNY_ROW8, toDir4, type Dir8 } from "./freeMove.ts";
import { CAT_STARTS } from "./townAnchors.ts";
import type { Dir } from "./townLogic.ts";

/**
 * Puny Characters sheet (24x8 cells of 32x32, rows by direction), or a
 * cat: Starter Village side strips (4-frame 20x16, shrunk to 13x10 at load)
 * plus hand-drawn front and back strips at 13x10 (townCatFrames); `coat`
 * picks a recoloured copy made at load time.
 */
export type PunySprite = { kind: "puny"; sheet: string };
export type SmallSprite = { kind: "small"; sheet: string; frames: 2 | 4 };
/** Starter Village cat strips: 4 frames of 20x16 each (80x16). */
export const CAT_FRAMES = 4;
export const CAT_SRC_FRAME = { w: 20, h: 16 } as const;
/** Size each cat frame is shrunk to at load, smaller than a Puny hero. */
export const CAT_FRAME = { w: 13, h: 10 } as const;

export type SpriteSet = PunySprite | SmallSprite | { kind: "cat"; coat: CatCoat };

export type CatCoat = "ginger" | "grey" | "tuxedo";

export interface HeroChoice {
  id: string;
  nameTh: string;
  sprite: PunySprite;
  /** What B does (townAttack). */
  attack: HeroClass;
  /** Locked until the lantern festival quest is lit. */
  lockedUntilLit?: true;
}

/** Tuxedo cat hero drawn in code (catHeroArt), stored as `puny:Cat-Hero`. */
export const CAT_HERO_SPRITE: PunySprite = { kind: "puny", sheet: "Cat-Hero" };

export const HERO_CHOICES: readonly HeroChoice[] = [
  { id: "puny-warrior", nameTh: "นักรบ", sprite: { kind: "puny", sheet: "Warrior-Blue" }, attack: "warrior" },
  { id: "puny-mage", nameTh: "นักเวท", sprite: { kind: "puny", sheet: "Mage-Red" }, attack: "mage" },
  { id: "puny-archer", nameTh: "นักธนู", sprite: { kind: "puny", sheet: "Archer-Green" }, attack: "archer" },
  { id: "cat-hero", nameTh: "แมวฮีโร่", sprite: CAT_HERO_SPRITE, attack: "cat", lockedUntilLit: true },
];

/** Hero choices backed by PNG sprite sheets (excludes code-drawn heroes like Cat-Hero). */
export const FILE_HEROES: readonly HeroChoice[] = HERO_CHOICES.filter((h) => h.sprite !== CAT_HERO_SPRITE);

/** Every Puny sheet the scene loads (file-backed heroes plus Jai's base). */
export const PUNY_SHEETS: readonly string[] = [...FILE_HEROES.map((h) => h.sprite.sheet), "Character-Base"];

/** Ninja Adventure (CC0) 16x16 townsfolk sheets loaded from ninja/<sheet>.png. */
export const SMALL_SHEETS: readonly string[] = ["OldWoman", "Noble", "OldMan2", "Child", "OldMan3"];

/** Whether hero `index` is selectable given whether the lantern festival is lit. */
export function heroOpen(index: number, lit: boolean): boolean {
  const h = HERO_CHOICES[index];
  return Boolean(h && (!h.lockedUntilLit || lit));
}

/** Moves `step` through `HERO_CHOICES`, wrapping around and skipping locked heroes. */
export function stepHero(index: number, step: 1 | -1, lit: boolean): number {
  const n = HERO_CHOICES.length;
  for (let i = 1; i <= n; i += 1) {
    const next = (((index + step * i) % n) + n) % n;
    if (heroOpen(next, lit)) return next;
  }
  return 0;
}

/** Jai: Character-Base dressed by code, stored as `puny:jai`. */
export const JAI_SPRITE: PunySprite = { kind: "puny", sheet: "jai" };

/** The photo gallery's host: Jai in the black suit, stored as `puny:jai:suit`. */
export const HOST_SPRITE: PunySprite = suitSprite(JAI_SPRITE);

/** A hero in the gallery's black suit (Owner, 2026-12-24), dressed by code and stored as `puny:<sheet>:suit`. */
export function suitSprite(sprite: PunySprite): PunySprite {
  return { kind: "puny", sheet: `${sprite.sheet}:suit` };
}

/** Jai dressed for a walk-in room (townRecolor JAI_OUTFITS), stored as `puny:jai:<id>`. */
export function jaiOutfitSprite(id: string): PunySprite {
  return { kind: "puny", sheet: `${JAI_SPRITE.sheet}:${id}` };
}

/**
 * Owner, 2026-12-26: the heroes are clearly smaller than the townsfolk, so
 * every Puny figure is drawn this much bigger.
 * Jai and the three heroes share it (Owner, 2026-12-27: "เพิ่มขนาดฮีโร่สามตัวพื้นฐานให้เท่าจ๋าย").
 * Both 12% smaller, 1.25 to 1.1 (Owner, 2026-12-27: "ลดขนาดฮัโร่พื้นฐานและจ๋ายลง 12%").
 */
export const PUNY_SCALE = 1.1;

/** How much bigger than its cell a figure is drawn, in any outfit; the cat hero is already tall enough. */
export function figureScale(sprite: SpriteSet): number {
  return sprite.kind === "puny" && !sprite.sheet.startsWith(CAT_HERO_SPRITE.sheet) ? PUNY_SCALE : 1;
}

/** Cats wandering the town (Owner, 2026-12-17: "เพิ่มแมวเดินไปมาในเมือง"; coords in townAnchors, 2026-12-26). */
export const TOWN_CATS: readonly { coat: CatCoat; start: { x: number; y: number } }[] = [
  { coat: "ginger", start: CAT_STARTS.ginger },
  { coat: "grey", start: CAT_STARTS.grey },
  { coat: "tuxedo", start: CAT_STARTS.tuxedo },
];

/** Label over the hero while the guide walks them (blinks). */
export const AUTO_WALK_TAG = "เดินอัตโนมัติ";

/** Name tag over Jai's head (the Owner's example wording, 2026-12-17). */
export const JAI_NAME_TAG = "จ๋าย Web Dev";

/** Puny sheet row per cardinal direction (diagonals: PUNY_ROW8 in freeMove). */
export const PUNY_ROW: Record<Dir, number> = { down: 0, right: 2, up: 4, left: 6 };

export interface SpriteFrame {
  /** Image key in the art store. */
  image: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Draw offset from the tile's top-left corner, px. */
  dx: number;
  dy: number;
}

/**
 * Pick the frame for an actor: the first 4 cells of the direction row while
 * walking (8 fps by walk distance), cell 0 when standing. `poseCol` picks
 * another cell of the row (the sword, bow and staff poses for B).
 */
export function spriteFrame(sprite: SpriteSet, facing: Dir8, moving: boolean, walkClock: number, poseCol?: number): SpriteFrame {
  if (sprite.kind === "cat") {
    // Four directions like the heroes (Owner, 2026-12-17): side strips from
    // the pack, front (down) and back (up) strips drawn for this page.
    const fps = moving ? 10 : 4;
    const col = Math.floor(walkClock * fps) % CAT_FRAMES;
    const { w, h } = CAT_FRAME;
    return { image: `cat:${sprite.coat}:${moving ? "walk" : "idle"}_${toDir4(facing)}`, sx: col * w, sy: 0, sw: w, sh: h, dx: Math.floor((16 - w) / 2), dy: 15 - h };
  }
  if (sprite.kind === "small") {
    const dirCol: Record<Dir, number> = { down: 0, up: 1, left: 2, right: 3 };
    const col = dirCol[toDir4(facing)];
    const row = moving ? Math.floor(walkClock * 8) % sprite.frames : 0;
    return { image: `small:${sprite.sheet}`, sx: col * 16, sy: row * 16, sw: 16, sh: 16, dx: 0, dy: 0 };
  }
  const col = poseCol ?? (moving ? Math.floor(walkClock * 8) % 4 : 0);
  return { image: `puny:${sprite.sheet}`, sx: col * 32, sy: PUNY_ROW8[facing] * 32, sw: 32, sh: 32, dx: -8, dy: -8 };
}

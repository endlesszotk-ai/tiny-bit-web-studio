/**
 * Everything that hangs on a shopfront, 16 x 16 px each: our own drawings, as
 * filled boxes and ellipses. The dark outline is added when the icon is made.
 */
import { OUTLINE, type Ctx } from "../kitArt.ts";

/** Colour, x, y, width, height; `o` marks an ellipse. */
type Shape = readonly [color: string, x: number, y: number, w: number, h: number, o?: 1];

const CAT = "#e0954a";
const CAT_LIGHT = "#f8c98a";
const CAT_DARK = "#a85f2c";
const HAIR = "#5b3a26";
const SKIN = "#f7d099";
const BOWL = "#3c74c4";
const BOWL_LIGHT = "#83b2f0";
const WHITE = "#fff8ea";
const PINK = "#ee8fb2";
const LEAF = "#5b8f3f";
const LEAF_LIGHT = "#93c96f";
const RED = "#d04c5c";
const RED_LIGHT = "#f2929e";
const GOLD = "#e0a02c";
const GOLD_LIGHT = "#ffd98a";
const WOOD = "#8f5f40";
const STEEL = "#aab0c2";
const COAT = "#f0c02c";
/** Steam and smoke have no outline, or they look like ears. */
const STEAM = "#b9c6d8";
const SMOKE = "#77707f";
const SOFT: ReadonlySet<string | null> = new Set([null, STEAM, SMOKE]);

const face = (hair: readonly Shape[]): readonly Shape[] => [
  ...hair,
  [SKIN, 4, 5, 8, 9, 1],
  [SKIN, 4, 6, 8, 5],
  [OUTLINE, 6, 8, 1, 2],
  [OUTLINE, 9, 8, 1, 2],
];

export const ICONS = {
  // ---- signs
  scissors: [
    [STEEL, 2, 1, 2, 2], [STEEL, 3, 2, 2, 3], [STEEL, 5, 4, 2, 2], [STEEL, 6, 5, 3, 3], [STEEL, 12, 1, 2, 2], [STEEL, 11, 2, 2, 3], [STEEL, 9, 4, 2, 2], [STEEL, 8, 5, 2, 3],
    ["#e4e8f0", 2, 1, 1, 2], ["#e4e8f0", 13, 1, 1, 2], [GOLD, 7, 6, 2, 2], [RED, 5, 8, 2, 2], [RED, 9, 8, 2, 2], [RED, 1, 9, 6, 6, 1], [RED, 9, 9, 6, 6, 1], [WHITE, 3, 11, 2, 2], [WHITE, 11, 11, 2, 2],
  ],
  flower: [
    [LEAF, 7, 8, 2, 7], [LEAF_LIGHT, 4, 11, 3, 2], [LEAF, 9, 12, 3, 2],
    [PINK, 6, 1, 4, 4, 1], [PINK, 6, 6, 4, 4, 1], [PINK, 3, 3, 4, 4, 1], [PINK, 9, 3, 4, 4, 1], [GOLD_LIGHT, 6, 4, 4, 3],
  ],
  mower: [
    [WOOD, 11, 1, 4, 2], [WOOD, 10, 3, 2, 3], [WOOD, 9, 5, 2, 3], [RED, 3, 7, 8, 4], [RED_LIGHT, 3, 7, 8, 1], [STEEL, 2, 10, 3, 3, 1], [STEEL, 9, 10, 3, 3, 1],
    [LEAF, 1, 13, 14, 2], [LEAF_LIGHT, 12, 10, 1, 3], [LEAF_LIGHT, 14, 11, 1, 2],
  ],
  shirt: [
    [BOWL, 4, 2, 8, 12], [BOWL, 1, 3, 4, 4], [BOWL, 11, 3, 4, 4], [BOWL_LIGHT, 4, 3, 1, 11], [WHITE, 6, 2, 4, 2], [GOLD_LIGHT, 7, 6, 1, 1], [GOLD_LIGHT, 7, 9, 1, 1], [GOLD_LIGHT, 7, 12, 1, 1],
  ],
  food: [
    [STEEL, 3, 1, 1, 4], [STEEL, 5, 1, 1, 4], [STEEL, 3, 5, 3, 2], [STEEL, 4, 6, 1, 9], [STEEL, 10, 1, 4, 6, 1], ["#e4e8f0", 11, 2, 1, 3], [STEEL, 11, 6, 2, 9],
  ],
  soap: [
    [PINK, 2, 7, 11, 7], [RED_LIGHT, 2, 7, 11, 1], ["#c24d7a", 2, 12, 11, 2], [WHITE, 5, 9, 5, 2], ["#a8d4ff", 9, 2, 5, 5, 1], [WHITE, 10, 3, 1, 1], ["#a8d4ff", 5, 3, 3, 3, 1],
  ],
  shoe: [
    [RED, 2, 4, 5, 9], [RED, 6, 8, 5, 5], [RED, 10, 9, 4, 4], [RED_LIGHT, 2, 4, 5, 1], [WHITE, 6, 7, 2, 1], [WHITE, 7, 9, 2, 1], [WHITE, 1, 12, 14, 2],
  ],
  weather: [
    [GOLD_LIGHT, 7, 0, 8, 8, 1], [GOLD, 9, 2, 4, 4, 1], ["#a6aec4", 1, 6, 6, 6, 1], ["#a6aec4", 4, 4, 7, 8, 1], ["#a6aec4", 9, 7, 5, 5, 1], ["#a6aec4", 3, 9, 9, 3], [WHITE, 5, 5, 3, 1], ["#3c74c4", 3, 13, 1, 2], ["#3c74c4", 7, 13, 1, 2], ["#3c74c4", 11, 13, 1, 2],
  ],
  veg: [
    [LEAF_LIGHT, 5, 1, 2, 4], [LEAF, 8, 1, 2, 4], [LEAF_LIGHT, 11, 2, 2, 3], ["#e8833a", 5, 5, 6, 4], ["#e8833a", 6, 8, 4, 4], ["#e8833a", 7, 11, 2, 4], ["#ffb06a", 5, 5, 2, 3], ["#b9581e", 8, 8, 2, 1],
  ],
  laundry: [
    [WHITE, 2, 2, 12, 12], ["#cdbd9d", 2, 13, 12, 1], [STEEL, 2, 2, 12, 3], [GOLD, 11, 3, 2, 1], [BOWL, 4, 6, 8, 7, 1], [BOWL_LIGHT, 6, 7, 3, 3, 1],
  ],
  fish: [
    ["#e8833a", 3, 4, 10, 8, 1], ["#e8833a", 1, 3, 3, 4], ["#e8833a", 1, 9, 3, 4], ["#e8833a", 2, 6, 3, 4], ["#ffb06a", 6, 5, 5, 2], [OUTLINE, 10, 7, 1, 1], ["#b9581e", 6, 6, 1, 4], ["#b9581e", 8, 6, 1, 4],
  ],
  catface: [
    [CAT, 2, 1, 4, 6], [CAT, 10, 1, 4, 6], [CAT, 2, 4, 12, 10, 1], [CAT_LIGHT, 5, 9, 6, 4, 1], [PINK, 3, 3, 1, 2], [PINK, 12, 3, 1, 2], [OUTLINE, 5, 7, 1, 2], [OUTLINE, 10, 7, 1, 2], [PINK, 7, 9, 2, 1], [CAT_DARK, 7, 4, 2, 2],
  ],
  // ---- pictures
  loaf: [
    ["#c8803c", 1, 5, 14, 9, 1], ["#c8803c", 1, 8, 14, 5], ["#e8ab5e", 2, 5, 12, 5, 1], [GOLD_LIGHT, 4, 6, 2, 3], [GOLD_LIGHT, 8, 6, 2, 3], ["#8f5524", 1, 12, 14, 1], [STEAM, 5, 1, 1, 2], [STEAM, 6, 0, 1, 1], [STEAM, 6, 3, 1, 1], [STEAM, 9, 1, 1, 2], [STEAM, 10, 0, 1, 1], [STEAM, 10, 3, 1, 1],
  ],
  cake: [
    [WHITE, 2, 6, 12, 4], [PINK, 2, 9, 12, 5], [WHITE, 3, 9, 2, 2], [WHITE, 7, 9, 2, 3], [WHITE, 11, 9, 2, 2], [RED, 6, 2, 4, 4, 1], [LEAF, 7, 1, 2, 1], ["#c24d7a", 2, 13, 12, 1],
  ],
  catnap: [
    [CAT, 1, 6, 14, 8, 1], [CAT, 2, 3, 2, 4], [CAT, 6, 3, 2, 4], [CAT, 2, 5, 7, 6, 1], [CAT_LIGHT, 3, 8, 4, 2], [OUTLINE, 3, 7, 2, 1], [OUTLINE, 6, 7, 2, 1], [CAT_DARK, 10, 6, 1, 3], [CAT_DARK, 12, 7, 1, 3], ["#a8d4ff", 11, 1, 3, 1], ["#a8d4ff", 12, 2, 1, 1], ["#a8d4ff", 11, 3, 3, 1],
  ],
  burnt: [
    ["#2c2630", 1, 5, 14, 9, 1], ["#2c2630", 1, 8, 14, 5], ["#4c4450", 3, 6, 9, 2], ["#e8833a", 5, 9, 1, 1], ["#e8833a", 10, 10, 1, 1], [SMOKE, 6, 0, 3, 2], [SMOKE, 8, 1, 3, 2], [SMOKE, 6, 2, 2, 2], [SMOKE, 7, 4, 1, 1], [SMOKE, 12, 2, 1, 2],
  ],
  neat: face([[HAIR, 3, 1, 10, 7, 1], [HAIR, 3, 3, 10, 3], ["#84583a", 5, 2, 5, 1], [GOLD_LIGHT, 1, 2, 1, 1], [GOLD_LIGHT, 14, 4, 1, 1], [WHITE, 6, 11, 4, 1]]),
  messy: face([
    [HAIR, 1, 2, 14, 11, 1], [HAIR, 0, 1, 3, 3], [HAIR, 4, 0, 2, 3], [HAIR, 9, 0, 3, 3], [HAIR, 13, 1, 2, 4], [HAIR, 0, 8, 3, 3], [HAIR, 13, 9, 3, 2], ["#84583a", 4, 3, 1, 3], ["#84583a", 10, 2, 1, 3],
  ]),
  comb: [
    [PINK, 1, 4, 7, 4], [PINK, 10, 6, 5, 4], [RED_LIGHT, 1, 4, 7, 1], [RED_LIGHT, 10, 6, 5, 1], [PINK, 1, 8, 1, 4], [PINK, 3, 8, 1, 4], [PINK, 5, 8, 1, 2], [PINK, 10, 10, 1, 2], [PINK, 12, 10, 1, 4], [PINK, 14, 10, 1, 4], [PINK, 6, 13, 3, 1],
  ],
  ice: [
    ["#d9f0ff", 4, 1, 8, 9, 1], ["#d9f0ff", 3, 6, 10, 3], [RED, 6, 1, 4, 2], [RED, 5, 3, 2, 3], [RED, 9, 3, 2, 2], [WHITE, 7, 4, 1, 3], [BOWL, 1, 9, 14, 2], [BOWL, 3, 11, 10, 2], [BOWL_LIGHT, 1, 9, 14, 1], [BOWL, 6, 13, 4, 1], [BOWL, 4, 14, 8, 1],
  ],
  soup: [
    [STEAM, 4, 1, 1, 2], [STEAM, 5, 0, 1, 1], [STEAM, 5, 3, 1, 1], [STEAM, 8, 1, 1, 2], [STEAM, 9, 0, 1, 1], [STEAM, 9, 3, 1, 1], [STEAM, 12, 2, 1, 2], ["#e8833a", 2, 5, 12, 4, 1], [LEAF_LIGHT, 5, 6, 2, 1], [WHITE, 9, 6, 2, 1], [RED, 1, 8, 14, 3], [RED, 3, 10, 10, 4], [RED_LIGHT, 1, 8, 14, 1],
  ],
  bowl: [["#434258", 2, 5, 12, 4, 1], [WHITE, 1, 8, 14, 3], [WHITE, 3, 10, 10, 4], ["#cdbd9d", 3, 12, 10, 2], ["#8d8794", 12, 2, 1, 5], ["#8d8794", 11, 1, 3, 2]],
  bear: [
    [WOOD, 2, 1, 4, 4, 1], [WOOD, 10, 1, 4, 4, 1], [WOOD, 3, 2, 10, 8, 1], [WOOD, 3, 9, 10, 6, 1], ["#d9a86c", 6, 6, 4, 3, 1], ["#d9a86c", 6, 10, 4, 4, 1], [OUTLINE, 5, 5, 1, 1], [OUTLINE, 10, 5, 1, 1], [OUTLINE, 7, 6, 2, 1], [RED, 5, 9, 6, 1],
  ],
  kite: [
    [RED, 7, 0, 2, 1], [RED, 6, 1, 4, 1], [RED, 5, 2, 6, 1], [RED, 4, 3, 8, 1], [RED, 3, 4, 10, 1], [BOWL, 3, 5, 10, 1], [BOWL, 4, 6, 8, 1], [BOWL, 5, 7, 6, 1], [BOWL, 6, 8, 4, 1], [BOWL, 7, 9, 2, 1],
    [GOLD_LIGHT, 7, 1, 1, 8], [GOLD_LIGHT, 4, 4, 8, 1], [WHITE, 8, 10, 1, 2], [WHITE, 9, 12, 1, 2], [WHITE, 8, 14, 1, 2], [PINK, 6, 11, 2, 1], [PINK, 10, 13, 2, 1],
  ],
  ball: [[RED, 2, 2, 12, 12, 1], [WHITE, 6, 2, 4, 12], [BOWL, 10, 4, 4, 8], [WHITE, 6, 6, 4, 4, 1], [RED_LIGHT, 4, 4, 1, 3], [GOLD_LIGHT, 7, 7, 2, 2]],
  shades: [
    ["#2c2630", 1, 5, 6, 6, 1], ["#2c2630", 1, 5, 6, 3], ["#2c2630", 9, 5, 6, 6, 1], ["#2c2630", 9, 5, 6, 3], [GOLD, 6, 5, 4, 1], [BOWL_LIGHT, 2, 6, 2, 1], [BOWL_LIGHT, 10, 6, 2, 1], [GOLD_LIGHT, 13, 1, 1, 2], [GOLD_LIGHT, 2, 1, 1, 2],
  ],
  raincoat: [
    [COAT, 5, 1, 6, 5, 1], [SKIN, 6, 3, 4, 2], [COAT, 3, 5, 10, 10], [COAT, 1, 6, 3, 6], [COAT, 12, 6, 3, 6], [GOLD_LIGHT, 4, 5, 1, 9], ["#a8741c", 8, 6, 1, 9], [OUTLINE, 6, 8, 1, 1], [OUTLINE, 6, 11, 1, 1], ["#6aa8e8", 1, 1, 1, 2], ["#6aa8e8", 14, 2, 1, 2],
  ],
  torncoat: [
    [COAT, 5, 1, 6, 5, 1], [SKIN, 6, 3, 4, 2], [COAT, 3, 5, 10, 6], [COAT, 1, 6, 3, 3], [COAT, 12, 6, 3, 5], [COAT, 3, 11, 2, 4], [COAT, 7, 11, 2, 2], [COAT, 11, 11, 2, 4], ["#434258", 4, 7, 3, 3, 1], ["#434258", 9, 9, 3, 3, 1], ["#a8741c", 8, 6, 1, 3],
  ],
  bouquet: [
    [LEAF, 2, 4, 12, 5], [RED, 2, 1, 4, 4, 1], [PINK, 6, 0, 4, 4, 1], [GOLD_LIGHT, 10, 1, 4, 4, 1], [WHITE, 4, 4, 4, 4, 1], [RED, 8, 4, 4, 4, 1], [WHITE, 3, 8, 10, 2], [WHITE, 5, 10, 6, 3], [WHITE, 6, 13, 4, 2], [PINK, 4, 10, 8, 1],
  ],
  wilt: [
    [LEAF, 7, 6, 1, 5], ["#7a6a3a", 8, 4, 3, 1], ["#7a6a3a", 10, 5, 1, 2], ["#7a6a3a", 4, 5, 3, 1], ["#7a6a3a", 4, 6, 1, 1], ["#a8607a", 9, 7, 4, 4, 1], ["#a8607a", 2, 7, 4, 4, 1], ["#6e3a4c", 10, 9, 2, 1], ["#6e3a4c", 3, 9, 2, 1], [BOWL, 6, 10, 3, 5], ["#a8607a", 11, 14, 2, 1], ["#a8607a", 2, 14, 2, 1],
  ],
  cactus: [
    [LEAF, 6, 1, 4, 10], [LEAF, 2, 4, 2, 4], [LEAF, 2, 7, 5, 2], [LEAF, 12, 3, 2, 4], [LEAF, 9, 6, 5, 2], [LEAF_LIGHT, 7, 2, 1, 8], [WHITE, 5, 3, 1, 1], [WHITE, 10, 4, 1, 1], [WHITE, 9, 8, 1, 1], ["#b9694f", 4, 11, 8, 4], ["#e8a384", 4, 11, 8, 1],
  ],
  fan: [
    [RED, 1, 2, 14, 12, 1], ["#1c122200", 0, 9, 16, 7], [RED_LIGHT, 4, 3, 1, 5], [RED_LIGHT, 7, 2, 1, 6], [RED_LIGHT, 10, 3, 1, 5], [WOOD, 6, 9, 4, 3], [WOOD, 7, 11, 2, 4], [GOLD_LIGHT, 3, 8, 10, 1],
  ],
  lantern: [
    [GOLD, 5, 1, 6, 1], [GOLD, 5, 13, 6, 1], [RED, 2, 2, 12, 11, 1], [RED, 3, 4, 10, 7], ["#ffb84a", 5, 3, 6, 9, 1], ["#fff4c8", 7, 5, 2, 5], [GOLD_LIGHT, 7, 14, 2, 2],
  ],
  candle: [["#cdbd9d", 6, 6, 4, 8], [WHITE, 6, 6, 1, 8], [OUTLINE, 7, 4, 1, 2], [SMOKE, 8, 2, 1, 2], [SMOKE, 9, 0, 1, 2], ["#a8741c", 3, 13, 10, 2], [GOLD, 3, 13, 10, 1]],
  catangry: [
    [CAT, 2, 1, 4, 6], [CAT, 10, 1, 4, 6], [CAT, 2, 4, 12, 10, 1], [CAT_LIGHT, 5, 9, 6, 4, 1], [OUTLINE, 4, 6, 2, 1], [OUTLINE, 5, 7, 2, 1], [OUTLINE, 10, 6, 2, 1], [OUTLINE, 9, 7, 2, 1], [RED, 6, 10, 4, 2], [WHITE, 6, 10, 1, 1], [WHITE, 9, 10, 1, 1], [RED, 14, 1, 1, 2], [RED, 13, 0, 1, 1],
  ],
  catwet: [
    ["#8a6a50", 3, 1, 3, 6], ["#8a6a50", 10, 1, 3, 6], ["#8a6a50", 3, 4, 10, 9, 1], ["#b3917a", 6, 9, 4, 3, 1], [OUTLINE, 5, 7, 2, 1], [OUTLINE, 9, 7, 2, 1], ["#6aa8e8", 2, 8, 1, 3], ["#6aa8e8", 13, 7, 1, 3], ["#6aa8e8", 5, 13, 1, 2], ["#6aa8e8", 10, 13, 1, 2], ["#6aa8e8", 1, 14, 14, 1],
  ],
  apple: [[RED, 2, 4, 7, 10, 1], [RED, 7, 4, 7, 10, 1], [RED, 4, 6, 8, 7], [RED_LIGHT, 4, 6, 2, 3], [WOOD, 7, 1, 1, 4], [LEAF_LIGHT, 8, 1, 4, 2]],
  banana: [["#f0c02c", 2, 3, 3, 5], ["#f0c02c", 3, 6, 4, 5], ["#f0c02c", 5, 9, 7, 4], ["#f0c02c", 11, 9, 3, 3], [GOLD_LIGHT, 4, 4, 1, 4], [GOLD_LIGHT, 6, 9, 5, 1], [WOOD, 2, 1, 2, 2], [WOOD, 13, 8, 2, 2]],
  melon: [
    [LEAF, 1, 1, 14, 13, 1], ["#1c122200", 0, 0, 16, 5], [LEAF, 1, 5, 14, 2], [LEAF_LIGHT, 2, 5, 12, 7, 1], [LEAF_LIGHT, 2, 5, 12, 2], [RED, 3, 5, 10, 6, 1], [RED, 3, 5, 10, 2], [OUTLINE, 5, 7, 1, 1], [OUTLINE, 8, 8, 1, 1], [OUTLINE, 10, 6, 1, 1],
  ],
  // ---- buttons
  buy: [[WOOD, 4, 1, 8, 1], [WOOD, 3, 2, 1, 5], [WOOD, 12, 2, 1, 5], [GOLD, 1, 6, 14, 3], [GOLD, 2, 8, 12, 6], [GOLD_LIGHT, 1, 6, 14, 1], ["#a8741c", 5, 9, 1, 4], ["#a8741c", 8, 9, 1, 4], ["#a8741c", 11, 9, 1, 4]],
  order: [[STEEL, 2, 4, 12, 10, 1], ["#1c122200", 0, 11, 16, 5], [GOLD, 7, 2, 2, 2], ["#e4e8f0", 4, 6, 2, 3], [WHITE, 1, 11, 14, 2], ["#cdbd9d", 1, 12, 14, 1]],
  queue: [[WHITE, 2, 2, 12, 12], [RED, 2, 2, 12, 3], [STEEL, 4, 1, 1, 3], [STEEL, 11, 1, 1, 3], ["#8d8794", 4, 7, 2, 2], ["#8d8794", 7, 7, 2, 2], ["#8d8794", 10, 7, 2, 2], ["#8d8794", 4, 10, 2, 2], [LEAF, 7, 10, 2, 2], ["#8d8794", 10, 10, 2, 2]],
  dont: [[RED, 1, 1, 14, 14, 1], [WHITE, 3, 6, 10, 4]],
  walkin: [[WOOD, 7, 1, 8, 14], ["#6a4234", 9, 3, 4, 12], [GOLD_LIGHT, 13, 8, 1, 1], [LEAF_LIGHT, 1, 7, 7, 2], [LEAF_LIGHT, 6, 5, 2, 6], [LEAF_LIGHT, 8, 6, 1, 4], [LEAF_LIGHT, 9, 7, 1, 2]],
  deliver: [[WHITE, 2, 1, 12, 9, 1], [WHITE, 2, 5, 12, 4], ["#cdbd9d", 5, 2, 1, 6], ["#cdbd9d", 10, 2, 1, 6], [WOOD, 1, 8, 14, 3], ["#b9835a", 1, 8, 14, 1], ["#434258", 2, 10, 5, 5, 1], ["#434258", 9, 10, 5, 5, 1], [GOLD, 4, 12, 1, 1], [GOLD, 11, 12, 1, 1]],
  // ---- in the hands and over the heads
  boxes: [[WOOD, 2, 8, 12, 7], ["#b9835a", 2, 8, 12, 1], [GOLD_LIGHT, 7, 8, 2, 7], ["#b9835a", 4, 2, 9, 6], ["#d9a86c", 4, 2, 9, 1], [RED, 8, 2, 1, 6]],
  heart: [[RED, 2, 3, 6, 6, 1], [RED, 8, 3, 6, 6, 1], [RED, 3, 7, 10, 3], [RED, 5, 10, 6, 2], [RED, 7, 12, 2, 1], [RED_LIGHT, 4, 4, 2, 2]],
} satisfies Record<string, readonly Shape[]>;

export type IconId = keyof typeof ICONS;

/** A see-through colour cuts away what was drawn before it. */
const CUT = "#1c122200";
/** Side of a made icon: 16 px and the outline around it. */
export const ICON = 18;

/** The icon's colours, row by row; null where nothing is drawn. Pure, for the tests too. */
export function iconPixels(id: IconId): (string | null)[] {
  const px: (string | null)[] = Array(ICON * ICON).fill(null);
  for (const [color, x, y, w, h, oval] of ICONS[id] as readonly Shape[]) {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        const outside = oval && ((dx + 0.5) / w - 0.5) ** 2 + ((dy + 0.5) / h - 0.5) ** 2 > 0.26;
        const [cx, cy] = [x + dx, y + dy];
        if (outside || cx < 0 || cy < 0 || cx > 15 || cy > 15) continue;
        px[(cy + 1) * ICON + cx + 1] = color === CUT ? null : color;
      }
    }
  }
  const filled = px.map((c) => !SOFT.has(c));
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < ICON && y < ICON && filled[y * ICON + x];
  return px.map((c, i) => {
    if (c) return c;
    const [x, y] = [i % ICON, Math.floor(i / ICON)];
    return at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? OUTLINE : null;
  });
}

const made = new Map<IconId, HTMLCanvasElement>();

/** Draws the icon with its outline's top-left corner at (x, y); it is 18 px wide, times `scale`. */
export function drawIcon(ctx: Ctx, id: IconId, x: number, y: number, scale = 1) {
  let canvas = made.get(id);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = ICON;
    const own = canvas.getContext("2d", { willReadFrequently: true });
    if (!own) return;
    iconPixels(id).forEach((color, i) => {
      if (!color) return;
      own.fillStyle = color;
      own.fillRect(i % ICON, Math.floor(i / ICON), 1, 1);
    });
    made.set(id, canvas);
  }
  ctx.drawImage(canvas, Math.round(x), Math.round(y), ICON * scale, ICON * scale);
}

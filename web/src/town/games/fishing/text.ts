/**
 * Thai text for the lantern festival fishing window (docs/FESTIVAL_FISHING_DESIGN.md
 * section 9, docs/FESTIVAL_QUEST_PLAN.md section 3). Draft copy pending the Owner's
 * review at preview. Pure: no React, DOM, storage, Date, or Math.random.
 */
import type { CatCoat } from "../../townCast.ts";
import type { FishId, Tier } from "./fish.ts";
import type { Move } from "./habits.ts";
import type { GiftId } from "./keep.ts";

export const FISH_NAMES: Readonly<Record<FishId, string>> = {
  minnow: "ปลาซิว",
  barb: "ปลาตะเพียน",
  tilapia: "ปลานิล",
  perch: "ปลาหมอ",
  gourami: "ปลาสลิด",
  snakehead: "ปลาช่อน",
  featherback: "ปลากราย",
  catfish: "ปลาดุก",
  goldfish: "ปลาทอง",
  snowcarp: "ปลาคาร์ปหิมะ",
  moondragon: "ปลามังกรจันทร์",
  lanternfish: "ปลาโคม",
};

export const TIER_NAMES: Readonly<Record<Tier, string>> = {
  1: "ทั่วไป",
  2: "ไม่บ่อย",
  3: "หายาก",
  4: "ตำนาน",
};

export const FISH_MOVES: Readonly<Record<Move, string>> = {
  calm: "ปลานิ่งอยู่",
  run: "ปลาออกแรง",
  dart: "ปลาส่ายหนี",
  dive: "ปลาดำดิ่ง",
  leap: "ปลากระโดด",
  tired: "ปลาทำเป็นหมดแรง",
};

export const FISHING_UI = {
  /** X18: top bar chip while the fishing quest is active. */
  questChip: (n: number) => `ลุงแห้ว ${n}/3`,
  /** X19: top bar chip when not on the active fishing quest. */
  bookChip: (n: number) => `สมุดปลา ${n}/12`,
  /** X20: first time catching this fish species. */
  newKind: "ชนิดใหม่!",
  /** X21: caught fish is larger than previous best for this species. */
  biggest: "ตัวใหญ่สุดที่เคยได้",
  /** X22: bucket full overlay prompt. */
  bucketFull: "ถังเต็มแล้ว เลือกตัวที่จะปล่อย",
  /** X23: bucket full confirm button. */
  releaseThis: "ปล่อยตัวนี้",
  /** X24: main button after losing a fish. */
  retry: "ลองใหม่",
  /** X25: shown under aim/caught copy once quest hits 3/3. */
  questReady: "ครบ 3 ตัวแล้ว ไปบอกลุงแห้วได้เลย",
  /** X26: fish length readout. */
  length: (n: number) => `ยาว ${n} ซม.`,
  /** X27: game window title and screen-reader stage description. */
  title: "ตกปลา",
  stageLabel: "บ่อปลาในสวน ฮีโร่ถือคันเบ็ดอยู่ริมน้ำข้างลุงแห้ว",
} as const;

export const CAT_NAMES: Readonly<Record<CatCoat, string>> = {
  ginger: "แมวส้ม",
  grey: "แมวเทา",
  tuxedo: "แมวขาวดำ",
};

export const GIFT_NAMES: Readonly<Record<GiftId, string>> = {
  twig: "กิ่งไม้",
  feather: "ขนนก",
  coin: "เหรียญเก่า",
  key: "กุญแจสนิม",
  shell: "เปลือกหอย",
  marble: "ลูกแก้ว",
  ribbon: "ริบบิ้น",
  bell: "กระดิ่ง",
  note: "เศษโน้ตเพลง",
};

export const FISH_BOOK_TEXT = {
  title: "สมุดปลา",
  button: "สมุดปลา",
  seen: "ปลาที่เคยเจอ",
  bucket: (n: number) => `ถัง ${n}/5`,
  tank: (n: number) => `ตู้ปลา ${n}/5`,
  gifts: (n: number) => `ของจากแมว ${n}/9`,
  unknown: "???",
  best: (n: number) => `ใหญ่สุด ${n} ซม.`,
  toTank: "ใส่ตู้",
  release: "ปล่อยคืนบ่อ",
  giveThis: "ให้ตัวนี้",
  releaseThis: "ปล่อยตัวนี้",
  cancel: "ยกเลิก",
  bucketEmpty: "ถังยังว่าง ไปตกปลากับลุงแห้วได้",
  tankEmpty: "ตู้ยังว่าง ใส่ปลาจากถังได้",
  tankFull: "ตู้เต็มแล้ว เลือกตัวในตู้ที่จะปล่อย",
  friend: "สนิทแล้ว",
  noGifts: "ยังไม่ได้คาบอะไรมา",
  feedTitle: (cat: CatCoat) => `ให้ปลา${CAT_NAMES[cat]}`,
  feedButton: "ให้ปลา",
  close: "ปิด",
} as const;

export function feedLine(cat: CatCoat, gain: 0 | 1 | 2, gift: GiftId | null): string {
  if (gift !== null) return `เมี้ยว~ ${CAT_NAMES[cat]}คาบ${GIFT_NAMES[gift]}มาให้`;
  if (gain === 2) return "เมี้ยว~ ชอบตัวนี้มาก";
  return "เมี้ยว~";
}

export function starsText(tier: Tier): string {
  return "★".repeat(tier) + "☆".repeat(4 - tier);
}

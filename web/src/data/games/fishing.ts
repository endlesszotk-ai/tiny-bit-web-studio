/**
 * Thai text of the lantern festival fishing mini-game (docs/FESTIVAL_QUEST_BUILD.md
 * section 4A). Draft copy pending the Owner's review at preview.
 */
import type { LossReason, TensionBand } from "@/town/games/fishing/logic";

export const FISHING_TEXT = {
  aim: "แตะเหวี่ยง ให้ทุ่นลงใกล้เงาปลา",
  float: "ทุ่นกระดิกยังไม่ต้องกด จมมิดค่อยกด",
  reel: "กดค้างเพื่อดึง สายแดงให้ปล่อย",
  caught: "ได้ปลาแล้ว! จะเก็บหรือปล่อยดี",
} as const;

export const FISHING_BUTTONS = {
  cast: "เหวี่ยง",
  hook: "ตวัด",
  reel: "ดึง",
  keep: "เก็บใส่ถัง",
  release: "ปล่อยคืนบ่อ",
} as const;

export const FISHING_LOST: Readonly<Record<LossReason, string>> = {
  early: "เร็วไปนิด รอให้ทุ่นจมมิดก่อน",
  late: "ช้าไปนิด ทุ่นจมแล้วกดเลย",
  snap: "สายตึงเกินไป แดงแล้วให้ปล่อย",
};

export const FISHING_TENSION: Readonly<Record<TensionBand, string>> = {
  slack: "หย่อน",
  good: "พอดี",
  tight: "ตึง",
};

export const FISHING_GUIDE = {
  cast: "มาลองตัวแรกกัน แตะเหวี่ยงเลย",
  bite: "ทุ่นจมมิดแล้ว ตวัดเลย",
  reel: "กดค้างไว้ สายแดงค่อยปล่อย",
} as const;

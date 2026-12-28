/** A photo postcard of the town, made at the post office (docs/MINIGAMES_SPEC.md section 5). */
import type { GameMeta } from "../registry.ts";

export const meta: GameMeta = {
  id: "postcard",
  room: "post",
  ready: true,
  title: "โปสการ์ดพิกเซล",
  playLabel: "ทำโปสการ์ด",
  playHint: "กด A ทำโปสการ์ด",
  stampBar: "ตรา ปณ. ✓",
  stampEarned: "ได้ตราสะสมของไปรษณีย์แล้ว",
};

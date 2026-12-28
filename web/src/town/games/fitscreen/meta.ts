/** Hammering a web page to fit the screen in the guild (docs/MINIGAMES_SPEC.md section 7). */
import type { GameMeta } from "../registry.ts";

export const meta: GameMeta = {
  id: "fitscreen",
  room: "guild",
  ready: true,
  title: "ตีเว็บให้พอดีจอ",
  playLabel: "ตีเว็บ",
  playHint: "กด A ตีเว็บ",
  stampBar: "ตรากิลด์ ✓",
  stampEarned: "ได้ตราประทับกิลด์แล้ว",
};

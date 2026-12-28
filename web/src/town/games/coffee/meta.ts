/** Espresso in the coffee shop. Its rules and drawing live in town/coffee/. */
import type { GameMeta } from "../registry.ts";

export const meta: GameMeta = {
  id: "coffee",
  room: "career",
  ready: true,
  title: "เพอร์เฟ็คช็อต",
  playLabel: "ชงกาแฟ",
  playHint: "กด A เพื่อชงกาแฟ",
  stampBar: "ตราร้านกาแฟ ✓",
  stampEarned: "ได้ตราประทับร้านกาแฟแล้ว",
  /** Shots it took to a perfect one. */
  lowIsBest: true,
};

/** The inn's band (docs/MINIGAMES_SPEC.md section 9). */
import type { GameMeta } from "../registry.ts";

export const meta: GameMeta = {
  id: "band",
  room: "inn",
  ready: true,
  title: "วงดนตรีโรงเตี๊ยม",
  playLabel: "เล่นดนตรี",
  playHint: "กด A เล่นดนตรี",
  stampBar: "ตราโรงเตี๊ยม ✓",
  stampEarned: "ได้ตราประทับโรงเตี๊ยมแล้ว",
  /** Cells changed beyond the fewest possible, from the second song on; 0 is spot on. */
  lowIsBest: true,
};

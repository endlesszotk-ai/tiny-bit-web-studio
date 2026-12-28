/**
 * Town dialog text. Jai's random lines are the Owner's approved copy
 * (2026-12-17), kept with the site's other copy in `data/portfolio.ts`.
 * New copy needs the Owner and evidence (`docs/PORTFOLIO_CONTENT.md`).
 */
import { jaiRandomLines } from "../data/portfolio.ts";
import type { InteractionTarget } from "./townLogic.ts";

/** Jai's random lines (approved, `jaiRandomLines` in `data/portfolio.ts`). */
export const JAI_RANDOM_LINES: readonly string[] = jaiRandomLines;

/**
 * The resume in the library is hidden for now (Owner, 2026-12-17:
 * "เรซูเม่ในหอสมุดตัดทิ้งออกไปก่อน เพราะผมยังไม่เคยมีประสบการณ์การทำงานสาย dev
 * มาก่อน"). Set to true, and replace the placeholder below with the Owner's
 * real copy, to bring it back in the library window and the list view.
 */
export const SHOW_RESUME: boolean = false;

/**
 * The library's work history, sample text until the Owner gives the real
 * history. Not shown while SHOW_RESUME is false. TODO(owner): replace.
 */
export const RESUME_PLACEHOLDER = "[ตัวอย่าง] ที่นี่จะเป็นเรซูเม่ (รอข้อความจากเจ้าของ)";

export const DECOR_LINES = {
  fountain: "น้ำพุใสแจ๋ว มีเหรียญวาววับอยู่ก้นสระ",
  house: "บ้านชาวเมือง ประตูล็อกอยู่",
  cat: "เมี้ยว~",
} as const;

/**
 * The prompts over the hero while A would open a door or read a board (Owner,
 * 2026-12-24), talk, greet a cat or look (Owner, 2026-12-26: every
 * interactable says so, like doors do).
 */
export const DOOR_PROMPT = "กด A เพื่อเปิดประตู";
export const BOARD_PROMPT = "กด A เพื่ออ่าน";
export const TALK_PROMPT = "กด A เพื่อคุย";
export const CAT_PROMPT = "กด A เพื่อทักแมว";
export const FISH_PROMPT = "กด A เพื่อตกปลา";
export const LOOK_PROMPT = "กด A เพื่อดู";

/** The same prompt for who plays by keyboard, where A walks left and Enter opens (strangers, 2026-12-25). */
export const promptFor = (prompt: string, touch: boolean): string => (touch ? prompt : prompt.replace("กด A", "กด Enter"));

/** The prompt for what A would act on; null only when there is nothing. */
export function actionPrompt(target: InteractionTarget | null): string | null {
  switch (target?.kind) {
    case "building":
      return DOOR_PROMPT;
    case "quest-board":
    case "notice-board":
      return BOARD_PROMPT;
    case "jai":
    case "folk":
      return TALK_PROMPT;
    case "cat":
      return CAT_PROMPT;
    case "pond":
      return FISH_PROMPT;
    case "fountain":
    case "tank":
      return LOOK_PROMPT;
    default:
      return null;
  }
}

/** Pick a random line that differs from the last one shown. */
export function pickJaiLine(last: number | null, rand: () => number): number {
  const n = JAI_RANDOM_LINES.length;
  if (n <= 1) return 0;
  let i = Math.floor(rand() * n) % n;
  if (i === last) i = (i + 1) % n;
  return i;
}

/**
 * Bug Hunt offer at the notice board (BH-1). DRAFT copy: the Owner approves
 * every new visible line before merge (BUG_HUNT_QUEST.md section 9).
 */
export const BUG_HUNT_OFFER = {
  text: "ประกาศ: มีบั๊กหลุดเข้ามาในลานน้ำพุ! รับเควสกำจัดบั๊กไหม?",
  yes: "รับ",
  no: "ไม่รับ",
} as const;

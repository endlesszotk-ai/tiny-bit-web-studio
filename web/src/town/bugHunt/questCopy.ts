// Bug Hunt ending copy (BH-4, BUG_HUNT_QUEST.md section 8). Owner copy: every
// line is a draft to approve. Nothing here mentions a discount or a code
// (Owner, 2026-12-18, O-12: no code for now).
export const WIN_BANNER = "BUILD SUCCESSFUL";
/** Jai's tag over his head when the boss is down. */
export const JAI_WIN_TAG = "เย้!";
// Owner-approved copy (AskUserQuestion 2026-12-18, BUG_HUNT_QUEST.md section 15 R6):
// Jai gives coffee at the last heart.
export const JAI_COFFEE_LINE = "ไหวมั้ย! รับกาแฟไปแก้วนึง";
export const BADGE = {
  kicker: "เควสกำจัดบั๊ก",
  title: "Bug Hunter Badge",
  /** What the badge is: a game badge only, never a real certificate. */
  note: "ตราในเกมจากเควสนี้เท่านั้น ไม่ใช่ใบรับรองจริง",
  jai: "จ๋าย: ขอบคุณที่ช่วยเคลียร์บั๊ก! ถ้ามีโปรเจกต์ในใจ ทักมาคุยกันได้เลย",
  cta: "ปรึกษาโปรเจกต์",
  back: "กลับเมือง",
  close: "ปิดตราและกลับเมือง",
} as const;
/** The defeat and pause cards, the stars and the records (drafted 2026-12-24 for the Owner's review). */
export const FIGHT_TEXT = {
  defeat: "BUILD FAILED",
  retry: "ลองใหม่",
  exit: "ออกจากเควส",
  resume: "เล่นต่อ",
  jai: "จ๋าย",
  bossLeft: (percent: number) => `${percent <= 35 ? "เกือบแล้ว! " : ""}บอสเหลือพลัง ${percent}%`,
  starWon: "ปราบบอสได้",
  starFast: (limit: number, seconds: number) => `จบใน ${limit} วิ (ทำได้ ${seconds} วิ)`,
  starClean: (hits: number) => (hits === 0 ? "ไม่โดนตีเลย" : `ไม่โดนตีเลย (โดน ${hits} ครั้ง)`),
  starsLabel: (count: number) => `ได้ ${count} จาก 3 ดาว`,
  records: "สถิติของคุณ",
  noRecord: "ยังไม่ได้ลอง",
  seconds: "วิ",
  rematch: "ท้าบอสอีกรอบ",
} as const;
/** The badge window opens this long after the win, so the burst and the fanfare are seen. */
export const BADGE_DELAY_MS = 2200;
/** The sound button in the quest bar (same switch as เสียงเอฟเฟค in the menu). */
export const soundButtonLabel = (on: boolean): string => (on ? "เสียงเอฟเฟค เปิดอยู่ กดเพื่อปิด" : "เสียงเอฟเฟค ปิดอยู่ กดเพื่อเปิด");

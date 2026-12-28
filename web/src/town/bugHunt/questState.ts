// Bug Hunt side quest (BUG_HUNT_QUEST.md, Owner 2026-12-18): pure state
// rules. No React, no DOM, nothing saved (a refresh is a normal town).
// Overhaul round 1 (Owner, 2026-12-18: "ขยายพื้นที่ต่อสู้ให้ต่อสู้ได้ทั้งเมือง
// ไม่ต้องตีกรอบล้อมน้ำพุแล้ว"): the fight is the whole town, so the plaza
// arena, its lock and its red frame are gone.

/** The notice board by the fountain (the prop `notice-board`); moved in 42x29 layout (Owner, 2026-12-26). */
export const NOTICE_BOARD = { x: 24, y: 12 } as const;

export type QuestPhase = "town" | "offer" | "wave1" | "bossIntro" | "wave2" | "victory" | "defeat";

export type QuestEvent = "open" | "accept" | "decline" | "advance" | "win" | "lose" | "retry" | "retryBoss" | "exit";

/** The quest is running (the quest bar shows; town doors, talk and the town map wait). */
export function questActive(phase: QuestPhase): boolean {
  return phase !== "town" && phase !== "offer";
}

/**
 * TOWN -> OFFER -> WAVE_1 -> BOSS_INTRO -> WAVE_2 -> VICTORY | DEFEAT -> TOWN.
 * "exit" (the button, Esc, the list view) goes home from anywhere; an event
 * that does not fit the phase changes nothing. After a loss the whole hunt
 * starts over (Owner, 2026-12-25: "ถ้าพลาดให้แก้ไขตั้งแต่ต้น"); "retryBoss", the boss
 * alone, is only for whoever has already won.
 */
export function questNext(phase: QuestPhase, event: QuestEvent): QuestPhase {
  if (event === "exit") return "town";
  switch (phase) {
    case "town":
      return event === "open" ? "offer" : phase;
    case "offer":
      return event === "accept" ? "wave1" : event === "decline" ? "town" : phase;
    case "wave1":
      return event === "advance" ? "bossIntro" : event === "lose" ? "defeat" : phase;
    case "bossIntro":
      return event === "advance" ? "wave2" : event === "lose" ? "defeat" : phase;
    case "wave2":
      return event === "win" ? "victory" : event === "lose" ? "defeat" : phase;
    case "victory":
      return event === "advance" ? "town" : event === "retryBoss" ? "bossIntro" : phase;
    case "defeat":
      return event === "retry" ? "wave1" : phase;
  }
}

/** Phases in which the hero fights (dash, attack, charge). */
export function questFighting(phase: QuestPhase): boolean {
  return phase === "wave1" || phase === "bossIntro" || phase === "wave2";
}

/** What is open on screen while the quest runs. */
export interface QuestOverlays {
  /** A text box (dialog) at the bottom of the screen. */
  dialog: boolean;
  /** A page window (a building's content) or another page-level modal. */
  pageWindow: boolean;
  badge: boolean;
  menu: boolean;
  heroMenu: boolean;
  guide: boolean;
  /** Jai's coffee cutscene (Owner, 2026-12-19): only Jai moves while it plays. */
  cutscene: boolean;
  /** The pause card (Esc, or the tab was hidden). */
  paused: boolean;
}

/**
 * The fight holds still (enemies, the quest clock, the hero) whenever
 * anything is open over it (review fix, 2026-12-18: enemies kept moving
 * while a text box was up) and during a cutscene.
 */
export function questFrozen(o: QuestOverlays): boolean {
  return o.dialog || o.pageWindow || o.badge || o.menu || o.heroMenu || o.guide || o.cutscene || o.paused;
}

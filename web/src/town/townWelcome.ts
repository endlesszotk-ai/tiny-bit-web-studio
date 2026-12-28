/**
 * Jai's welcome chat box (Owner, 2026-12-17: "ข้อความจ๋ายให้ขึ้นล่างจอตั้งแต่ตอน
 * เลือกตัวละครเลย ..."): a few pages at the bottom of the hero select (what the
 * portfolio is, pick a hero, the controls), then one line in town with
 * "ดูผลงาน" and "อ่านแบบรายการ". Shown once per device: the save's
 * `greeted` flag (townSave.ts) is set as the visitor enters the town.
 *
 * Pure decisions only; TownScene shows the pages. The wording lives in
 * `data/portfolio.ts` (`jaiWelcome`).
 */

export type WelcomeChoiceId = "next" | "skip" | "done" | "works" | "list" | "close";

export interface WelcomeChoice {
  id: WelcomeChoiceId;
  label: string;
}

export interface WelcomeLabels {
  next: string;
  skip: string;
  done: string;
  works: string;
  list: string;
  close: string;
}

/** The hero-select pages start only for a visitor who was never greeted. */
export function shouldStartWelcome(greeted: boolean): boolean {
  return !greeted;
}

/** Buttons of hero-select page `index` of `count`: next and skip, "done" on the last. */
export function pickerChoices(index: number, count: number, l: WelcomeLabels): WelcomeChoice[] {
  if (index >= count - 1) return [{ id: "done", label: l.done }];
  return [
    { id: "next", label: l.next },
    { id: "skip", label: l.skip },
  ];
}

/** The page after `index`, or null when the hero-select pages are over. */
export function nextPickerPage(index: number, count: number): number | null {
  return index + 1 < count ? index + 1 : null;
}

/** Buttons of the in-town line. */
export function townChoices(l: WelcomeLabels): WelcomeChoice[] {
  return [
    { id: "works", label: l.works },
    { id: "list", label: l.list },
    { id: "close", label: l.close },
  ];
}

/**
 * What the visitor sees on entering the town:
 * - already greeted (a returning visitor): nothing;
 * - skipped Jai on the hero select: the town map, as before the welcome box;
 * - otherwise Jai's in-town line, and the town map once it is closed.
 */
export function onEnterTown(greeted: boolean, skipped: boolean): "none" | "guide" | "town-line" {
  if (greeted) return "none";
  return skipped ? "guide" : "town-line";
}

/** After the in-town line: open the works window, the list view, or the town map. */
export function afterTownLine(choice: WelcomeChoiceId): "works" | "list" | "guide" {
  if (choice === "works") return "works";
  if (choice === "list") return "list";
  return "guide";
}

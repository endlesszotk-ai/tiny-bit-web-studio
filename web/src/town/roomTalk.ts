/**
 * What Jai says in a walk-in room and which buttons his text box offers.
 * Pure (no React, no DOM).
 */
export interface RoomTalkConfig {
  name: string;
  /** Pages read in order on arrival. */
  intro: readonly string[];
  /** The greeting each time the visitor starts a talk; without it he opens with one of `lines`. */
  hello?: string;
  /** Single remarks, one at a time, when the visitor talks to him again. */
  lines?: readonly string[];
  /** Label of the button that opens the room's window; no button without it. */
  openLabel?: string;
  /** Label of the button that starts the room's mini-game; no button without it. */
  playLabel?: string;
  /** Things to look at, by id: the name on the text box and its one line. */
  items?: Readonly<Record<string, { name: string; text: string }>>;
}

export type RoomTalk =
  | { kind: "intro"; page: number }
  | { kind: "hello" }
  /** `greeting`: the one line said on a return visit, once the window opened on arrival has closed. */
  | { kind: "line"; index: number; greeting?: true }
  | { kind: "item"; id: string };

export interface RoomChoice {
  id: "next" | "open" | "play" | "more" | "close";
  label: string;
}

const NEXT: RoomChoice = { id: "next", label: "ถัดไป" };
const MORE: RoomChoice = { id: "more", label: "คุยต่อ" };
const CLOSE: RoomChoice = { id: "close", label: "ปิด" };

export function roomTalkText(c: RoomTalkConfig, t: RoomTalk): string {
  if (t.kind === "hello") return c.hello ?? "";
  if (t.kind === "item") return c.items?.[t.id]?.text ?? "";
  return (t.kind === "intro" ? c.intro[t.page] : c.lines?.[t.index]) ?? "";
}

/** The name on the text box: the thing looked at, else the host. */
export function roomSpeaker(c: RoomTalkConfig, t: RoomTalk): string {
  return t.kind === "item" ? (c.items?.[t.id]?.name ?? "") : c.name;
}

export function roomChoices(c: RoomTalkConfig, t: RoomTalk): RoomChoice[] {
  if (t.kind === "item") return [CLOSE];
  const open: RoomChoice[] = c.openLabel ? [{ id: "open", label: c.openLabel }] : [];
  const play: RoomChoice[] = c.playLabel ? [{ id: "play", label: c.playLabel }] : [];
  if (t.kind === "intro") {
    // Close first: the visitor has just closed that window, so mashing A must not reopen it.
    return t.page < c.intro.length - 1 ? [NEXT] : [CLOSE, ...open, ...play];
  }
  const more = (c.lines?.length ?? 0) > 1 ? [MORE] : [];
  if (t.kind === "hello") return [CLOSE, ...open, ...play, ...more];
  // Owner, 2026-12-24: "ทักสั้นๆ ทุกครั้ง". The greeting follows the window too, so close first here as well.
  return t.greeting ? [CLOSE, ...open, ...play, ...more] : [...open, ...play, ...more, CLOSE];
}

/** A random line index, never `last` again when there is another to say. */
export function pickRoomLine(count: number, last: number | null, rand: () => number): number {
  if (count <= 1) return 0;
  if (last === null || last < 0 || last >= count) return Math.floor(rand() * count);
  const index = Math.floor(rand() * (count - 1));
  return index >= last ? index + 1 : index;
}

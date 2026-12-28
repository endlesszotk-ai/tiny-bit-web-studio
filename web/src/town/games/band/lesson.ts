/**
 * Jai's guided first song in the inn (docs/MINIGAMES_TEACHING.md, Owner 2026-12-25): three
 * guests, one touch at a time, while the music plays on; the last guest is the player's own.
 * The game itself is untouched: every step is a real cell of the real song.
 */
import { BAND_GUESTS, BAND_GUIDE as SAY, BAND_WISHES } from "../../../data/games/band.ts";
import type { GuideStep } from "../guide.ts";
import type { StageRect } from "../shell.ts";
import { GRID_ROWS, GUESTS, NOTES, STEPS, dancers, isOn, progressOf, wishOf, type BandState, type RowId, type Song } from "./logic.ts";
import { guestSpot, rowHeight, rowsOf, type BandLayout, type Tab } from "./renderer.ts";

/** A cell, a whole row, the strip with the numbers, or a guest. */
export type BandTarget = { row: RowId; step?: number; guest: number } | { guest: number };

const [WARRIOR, ARCHER, MAGE, CAT] = [GUESTS.indexOf("warrior"), GUESTS.indexOf("archer"), GUESTS.indexOf("mage"), GUESTS.indexOf("cat")];

/** The three rising notes that need the fewest new ones, from the left. */
function stairFor({ tune }: Song): { row: RowId; step: number }[] {
  let best: { row: RowId; step: number }[] = [];
  let most = -1;
  for (let step = 0; step <= STEPS - 3; step += 1) {
    for (let a = 0; a < NOTES; a += 1) {
      for (let b = a + 1; b < NOTES; b += 1) {
        for (let c = b + 1; c < NOTES; c += 1) {
          const stair = [a, b, c].map((note, i) => ({ row: note as RowId, step: step + i }));
          // Next-door notes first, so it looks like a stair.
          const have = stair.filter((cell) => tune[cell.step] === cell.row).length * 10 - (c - a);
          if (have > most || best.length === 0) [best, most] = [stair, have];
        }
      }
    }
  }
  return best;
}

/** The next cell to touch for this guest of the first evening; null once there is none. */
export function nextCell(state: BandState, guest: number): { row: RowId; step: number } | null {
  const { song } = state;
  const wish = wishOf(state.wishes, guest);
  const cells =
    guest === MAGE ? stairFor(song) : wish.steps.map((step) => ({ row: wish.rows[0], step }));
  return cells.find(({ row, step }) => !isOn(song, row, step)) ?? null;
}

const happy = (guest: number) => (s: BandState): boolean => s.full || dancers(s.song, s.wishes)[guest];
const cellOf = (guest: number) => (s: BandState): BandTarget => ({ ...nextCell(s, guest), guest });
const have = (s: BandState, guest: number): number => progressOf(s.song, s.wishes, guest).have;
/** The guest the last sentence is about: whoever still sits. */
const lastOne = (s: BandState): number => Math.max(0, dancers(s.song, s.wishes).lastIndexOf(false));

export const LESSON: readonly GuideStep<BandState, BandTarget>[] = [
  { id: "drum", runs: true, say: SAY.drum, keys: SAY.keys, at: cellOf(WARRIOR), done: happy(WARRIOR) },
  { id: "loop", runs: true, say: SAY.loop, at: () => ({ guest: WARRIOR }), next: SAY.goOn, done: (s, from) => s.full || s.song !== from.song },
  {
    id: "shaker",
    runs: true,
    say: (s) => (have(s, ARCHER) === 0 ? SAY.shaker : SAY.shakerAgain),
    keys: SAY.keys,
    at: cellOf(ARCHER),
    done: happy(ARCHER),
  },
  {
    id: "tune",
    runs: true,
    say: (s) => [SAY.tune, dancers(s.song, s.wishes)[CAT] ? SAY.tuneUpCat : SAY.tuneUp, SAY.tuneTop][Math.min(2, have(s, MAGE))],
    keys: SAY.keys,
    at: cellOf(MAGE),
    done: happy(MAGE),
  },
  {
    id: "alone",
    runs: true,
    keys: SAY.aloneKeys,
    say: (s) => SAY.alone(BAND_GUESTS[GUESTS[lastOne(s)]], BAND_WISHES[wishOf(s.wishes, lastOne(s)).id]),
    at: (s) => ({ row: wishOf(s.wishes, lastOne(s)).rows[0], guest: lastOne(s) }),
    done: (s, from) => s.full || s.song !== from.song,
  },
];

/** On two tabs, the one that shows what the step points at. */
export const tabFor = (target: BandTarget): Tab | null =>
  "row" in target && target.row !== undefined ? (typeof target.row === "number" ? "tune" : "beat") : null;

/** Where it stands on the picture; the guest instead while its row is on the other tab. */
export function targetRect(layout: BandLayout, tab: Tab, target: BandTarget): StageRect {
  const i = "row" in target ? rowsOf(layout, tab).findIndex((row) => GRID_ROWS[row] === target.row) : -1;
  if (!("row" in target) || i < 0) return guestSpot(layout, target.guest);
  const { x, y } = layout.grid;
  const h = rowHeight(layout, tab);
  const step = target.step ?? 0;
  return { x: x + step * layout.cellW, y: y + i * h, w: layout.cellW * (target.step === undefined ? STEPS : 1), h };
}

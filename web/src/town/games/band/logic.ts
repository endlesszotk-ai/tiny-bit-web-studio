/**
 * Rules of the tavern band (inn): eight steps that loop, four instruments, and
 * five guests who each get up and dance once the tune has what they like.
 * Nothing can be lost. Pure: no React, no DOM, no sound; dice are handed in.
 */
export const STEPS = 8;
/** Melody notes from low to high: C D E G A C, 1 2 3 5 6 8 of the scale (the high root: Owner, 2026-12-25). */
export const NOTES = 6;
/** Bars before the harmony comes round again. */
export const BARS = 4;

export interface Song {
  drum: readonly boolean[];
  shaker: readonly boolean[];
  bass: readonly boolean[];
  /** One note per step, 0 the lowest; null is a rest. */
  tune: readonly (number | null)[];
}

/** Rows of the grid from the top: the six notes, high to low, then the rhythm. */
export type RowId = 5 | 4 | 3 | 2 | 1 | 0 | "shaker" | "bass" | "drum";
export const GRID_ROWS: readonly RowId[] = [5, 4, 3, 2, 1, 0, "shaker", "bass", "drum"];

const none = (): boolean[] => Array<boolean>(STEPS).fill(false);
export const EMPTY: Song = { drum: none(), shaker: none(), bass: none(), tune: Array<number | null>(STEPS).fill(null) };
export const FIRST_SONG: Song = { ...EMPTY, drum: EMPTY.drum.map((_, i) => i === 0) };

export const isOn = (song: Song, row: RowId, step: number): boolean =>
  typeof row === "number" ? song.tune[step] === row : song[row][step];

/** The song with this cell on or off; a new note replaces the step's old one. */
export function paint(song: Song, row: RowId, step: number, on: boolean): Song {
  if (isOn(song, row, step) === on) return song;
  if (typeof row === "number") return { ...song, tune: song.tune.map((n, i) => (i === step ? (on ? row : null) : n)) };
  return { ...song, [row]: song[row].map((v, i) => (i === step ? on : v)) };
}

/** How many cells differ; a note moved up or down its step is one. */
export const changed = (a: Song, b: Song): number =>
  a.drum.filter((on, i) => on !== b.drum[i]).length +
  a.shaker.filter((on, i) => on !== b.shaker[i]).length +
  a.bass.filter((on, i) => on !== b.bass[i]).length +
  a.tune.filter((n, i) => n !== b.tune[i]).length;

// ------------------------------------------------------------------ guests

export type GuestId = "warrior" | "archer" | "mage" | "cat" | "jai";
export const GUESTS: readonly GuestId[] = ["warrior", "archer", "mage", "cat", "jai"];

/** How far a wish is: it is granted at `have === need`. */
export interface Progress {
  have: number;
  need: number;
}

export type WishId =
  | "drum15" | "drum4" | "drumRoll" | "drumSpread"
  | "shakeEven" | "shake4" | "shakeBack" | "shakeApart"
  | "climb" | "wide" | "fall" | "tune5"
  | "rest3" | "endQuiet" | "hush2" | "few3"
  | "bassDrum" | "oneAll" | "bassWalk" | "bassApart";

/** A cell that keeps a wish back. */
export interface Clash {
  row: RowId;
  step: number;
}

export interface Wish {
  id: WishId;
  /** Rows it is about; they light up in the grid. */
  rows: readonly RowId[];
  /** The steps it names, if it names any. */
  steps: readonly number[];
  progress: (song: Song) => Progress;
  /** Cells that are in the way now; the grid marks them. */
  clashes: (song: Song) => readonly Clash[];
}

const TUNE_ROWS: readonly RowId[] = [5, 4, 3, 2, 1, 0];
const upTo = (have: number, need: number): Progress => ({ have: Math.min(have, need), need });
const count = (cells: readonly boolean[]): number => cells.filter(Boolean).length;
const at = (cells: readonly boolean[], steps: readonly number[]): number => steps.filter((i) => cells[i]).length;
const silent = (s: Song, i: number): boolean => !s.drum[i] && !s.shaker[i] && !s.bass[i] && s.tune[i] === null;
const hasNotes = (s: Song): boolean => s.tune.some((n) => n !== null);

/** The longest run of neighbouring steps for which each next one `follows` the last. */
function run(length: number, starts: (i: number) => boolean, follows: (i: number) => boolean): number {
  let best = 0;
  let now = 0;
  for (let i = 0; i < length; i += 1) {
    now = now > 0 && follows(i) ? now + 1 : starts(i) ? 1 : 0;
    best = Math.max(best, now);
  }
  return best;
}

const stair = (s: Song, by: 1 | -1): number =>
  run(STEPS, (i) => s.tune[i] !== null, (i) => {
    const [from, to] = [s.tune[i - 1], s.tune[i]];
    return from !== null && from !== undefined && to !== null && (to - from) * by > 0;
  });

const nothing = (): readonly Clash[] => [];
const wish = (
  id: WishId,
  rows: readonly RowId[],
  steps: readonly number[],
  progress: Wish["progress"],
  clashes: Wish["clashes"] = nothing,
): Wish => ({ id, rows, steps, progress, clashes });
const STEP_LIST = EMPTY.drum.map((_, i) => i);

/** At least three hits, none of them where it must not be; only the good ones count while one is. */
const apart = (hits: readonly boolean[], clash: (i: number) => boolean): Progress => {
  const good = hits.filter((h, i) => h && !clash(i)).length;
  return upTo(good < count(hits) ? Math.min(good, 2) : good, 3);
};
/** The hits of one instrument that land on the drum. */
const onDrum = (row: "shaker" | "bass") => (s: Song) =>
  STEP_LIST.filter((i) => s[row][i] && s.drum[i]).map((step) => ({ row, step }));
const beside = (s: Song, i: number): boolean => s.drum[i] && (s.drum[i + 1] || s.drum[i - 1]);

/** Four wishes a guest may have, the last the hardest; steps count from 0 here and from 1 in the words. */
export const WISHES: Readonly<Record<GuestId, readonly Wish[]>> = {
  warrior: [
    wish("drum15", ["drum"], [0, 4], (s) => upTo(at(s.drum, [0, 4]), 2)),
    wish("drum4", ["drum"], [], (s) => upTo(count(s.drum), 4)),
    wish("drumRoll", ["drum"], [], (s) => upTo(run(STEPS, (i) => s.drum[i], (i) => s.drum[i]), 3)),
    wish("drumSpread", ["drum"], [], (s) => apart(s.drum, (i) => beside(s, i)), (s) =>
      STEP_LIST.filter((i) => beside(s, i)).map((step) => ({ row: "drum", step })),
    ),
  ],
  archer: [
    wish("shakeEven", ["shaker"], [1, 3, 5, 7], (s) => upTo(at(s.shaker, [1, 3, 5, 7]), 2)),
    wish("shake4", ["shaker"], [], (s) => upTo(count(s.shaker), 4)),
    wish("shakeBack", ["shaker"], [2, 6], (s) => upTo(at(s.shaker, [2, 6]), 2)),
    wish("shakeApart", ["shaker", "drum"], [], (s) => apart(s.shaker, (i) => s.drum[i]), onDrum("shaker")),
  ],
  mage: [
    wish("climb", TUNE_ROWS, [], (s) => upTo(stair(s, 1), 3)),
    wish("wide", [5, 0], [], (s) => upTo(Number(s.tune.includes(0)) + Number(s.tune.includes(NOTES - 1)), 2)),
    wish("fall", TUNE_ROWS, [], (s) => upTo(stair(s, -1), 3)),
    wish("tune5", TUNE_ROWS, [], (s) => upTo(s.tune.filter((n) => n !== null).length, 5)),
  ],
  // A silent room is no tune: the cat's wishes count only while something plays.
  cat: [
    wish("rest3", TUNE_ROWS, [], (s) => upTo(hasNotes(s) ? s.tune.filter((n) => n === null).length : 0, 3)),
    wish("endQuiet", GRID_ROWS, [7], (s) => upTo(hasNotes(s) && silent(s, 7) ? 1 : 0, 1), (s) =>
      GRID_ROWS.filter((row) => isOn(s, row, 7)).map((row) => ({ row, step: 7 })),
    ),
    wish("hush2", GRID_ROWS, [], (s) => upTo(hasNotes(s) ? s.tune.filter((_, i) => silent(s, i)).length : 0, 2)),
    wish("few3", TUNE_ROWS, [], (s) => upTo(hasNotes(s) && s.tune.filter((n) => n !== null).length <= 3 ? 1 : 0, 1)),
  ],
  jai: [
    wish("bassDrum", ["bass", "drum"], [], (s) => {
      const together = Math.min(2, s.bass.filter((b, i) => b && s.drum[i]).length);
      const more = Math.min(3 - together, count(s.bass) - together);
      return { have: together + more === 3 && together === 2 ? 3 : Math.min(2, together + more), need: 3 };
    }),
    wish("oneAll", GRID_ROWS, [0], (s) => upTo(Number(s.drum[0]) + Number(s.shaker[0]) + Number(s.bass[0]) + Number(s.tune[0] !== null), 4)),
    wish("bassWalk", ["bass"], [0, 2, 4, 6], (s) => upTo(at(s.bass, [0, 2, 4, 6]), 4)),
    wish("bassApart", ["bass", "drum"], [], (s) => apart(s.bass, (i) => s.drum[i]), onDrum("bass")),
  ],
};

/** Which wish each guest has now, by index into WISHES. */
export type Wishes = readonly number[];

export const wishOf = (wishes: Wishes, guest: number): Wish => WISHES[GUESTS[guest]][wishes[guest]];
export const progressOf = (song: Song, wishes: Wishes, guest: number): Progress => wishOf(wishes, guest).progress(song);
export const dances = (song: Song, wishes: Wishes, guest: number): boolean => {
  const { have, need } = progressOf(song, wishes, guest);
  return have >= need;
};
export const dancers = (song: Song, wishes: Wishes): boolean[] => GUESTS.map((_, i) => dances(song, wishes, i));

const die = (rand: () => number, n: number): number => Math.min(n - 1, Math.floor(rand() * n));

/** The first evening, chosen to be easy to read. */
export const FIRST_WISHES: Wishes = [0, 0, 0, 0, 0];

/** Whether some song can please all five; the few mixes that fight each other (every mix is tried in the tests). */
export function playable(wishes: Wishes): boolean {
  const has = new Set(wishes.map((_, g) => wishOf(wishes, g).id));
  if (has.has("shakeApart") && has.has("oneAll")) return false;
  if (has.has("tune5") && has.has("few3")) return false;
  return !(has.has("drum4") && has.has("hush2") && (has.has("shakeApart") || has.has("bassApart")));
}

/**
 * Everyone wants something else, and at least three of them sit down for it.
 * From the third song on, two or more ask for something that gets in another's way.
 */
export function newWishes(rand: () => number, before: Wishes, song: Song, houses: number): Wishes {
  const kinds = houses < 2 ? 3 : 4;
  let best: Wishes = before;
  let most = -1;
  for (let i = 0; i < 60; i += 1) {
    const next = before.map((w) => {
      const pick = die(rand, kinds - (w < kinds ? 1 : 0));
      return w < kinds && pick >= w ? pick + 1 : pick;
    });
    if (!playable(next)) continue;
    const down = dancers(song, next).filter((d) => !d).length;
    const hard = houses < 2 ? 2 : next.filter((w) => w === 3).length;
    const worth = Math.min(down, 3) + Math.min(hard, 2);
    if (worth > most) [best, most] = [next, worth];
    if (worth === 5) break;
  }
  return best;
}

/** A tune off the dice: always with a beat, a bass and some melody, never a full house. */
export function randomSong(rand: () => number, wishes: Wishes): Song {
  for (;;) {
    const some = (chance: number, strong = chance) => EMPTY.drum.map((_, i) => rand() < (i % 2 === 0 ? strong : chance));
    let note = die(rand, NOTES);
    const tune = EMPTY.tune.map(() => {
      note = Math.max(0, Math.min(NOTES - 1, note + die(rand, 5) - 2));
      return rand() < 0.6 ? note : null;
    });
    const song: Song = { drum: some(0.12, 0.5), shaker: some(0.4, 0.2), bass: some(0.12, 0.5), tune };
    if (hasNotes(song) && dancers(song, wishes).filter(Boolean).length < GUESTS.length) return song;
  }
}

// ------------------------------------------------------------------ playing

export const TEMPOS = [88, 112, 136] as const;
export const stepSeconds = (tempo: number): number => 60 / TEMPOS[tempo] / 2;
/** Bars the whole room dances together. */
export const PARTY_STEPS = 4 * STEPS;

export interface BandState {
  song: Song;
  wishes: Wishes;
  /** Index into TEMPOS. */
  tempo: number;
  playing: boolean;
  /** Steps since the start; the playhead stands on `beat % STEPS`. */
  beat: number;
  /** Seconds into the current step. */
  into: number;
  /** The cell the arrows stand on. */
  row: number;
  step: number;
  /** The guest whose wish is written out. */
  asked: number;
  /** Set when everyone danced at once; the wishes stay granted until new ones come. */
  full: boolean;
  /** The beat the party began on. */
  partyFrom: number;
  /** Full houses this visit. */
  houses: number;
  /** How far the tune is from the one the guests heard when they wished, and that song (least.ts measures from it). */
  edits: number;
  from: Song;
}

export function newBand(): BandState {
  return {
    song: FIRST_SONG,
    wishes: FIRST_WISHES,
    tempo: 1,
    playing: true,
    beat: 0,
    into: 0,
    row: GRID_ROWS.indexOf("drum"),
    step: 4,
    asked: 0,
    full: false,
    partyFrom: -PARTY_STEPS,
    houses: 0,
    edits: 0,
    from: FIRST_SONG,
  };
}

export const inParty = (s: BandState): boolean => s.full && s.playing && s.beat - s.partyFrom < PARTY_STEPS;

/** The next guest still sitting, so there is always one wish to go for. */
function ask(state: BandState): BandState {
  const up = dancers(state.song, state.wishes);
  if (!up[state.asked]) return state;
  for (let i = 1; i < GUESTS.length; i += 1) {
    const g = (state.asked + i) % GUESTS.length;
    if (!up[g]) return { ...state, asked: g };
  }
  return state;
}

export function setSong(state: BandState, song: Song): BandState {
  if (song === state.song) return state;
  const next = { ...state, song, edits: state.full ? state.edits : changed(state.from, song) };
  if (!state.full && dancers(song, state.wishes).every(Boolean)) {
    return { ...next, full: true, playing: true, partyFrom: state.beat, houses: state.houses + 1 };
  }
  return state.full ? next : ask(next);
}

export const putCell = (state: BandState, row: number, step: number, on: boolean): BandState =>
  setSong({ ...state, row, step }, paint(state.song, GRID_ROWS[row], step, on));

export const askGuest = (state: BandState, asked: number): BandState => ({ ...state, asked });

/** After a full house: the same tune, other wishes. */
export function encore(state: BandState, rand: () => number): BandState {
  if (!state.full) return state;
  const wishes = newWishes(rand, state.wishes, state.song, state.houses);
  const first = dancers(state.song, wishes).indexOf(false);
  return { ...state, wishes, full: false, edits: 0, from: state.song, asked: Math.max(0, first) };
}

export function moveCell(state: BandState, dx: number, dy: number, rows: readonly number[]): BandState {
  const i = Math.max(0, rows.indexOf(state.row));
  return { ...state, step: (state.step + dx + STEPS) % STEPS, row: rows[(i + dy + rows.length) % rows.length] };
}

/** Time passes; `onStep` hears each step as it begins, and how long ago that was. */
export function tick(state: BandState, dt: number, onStep: (state: BandState, late: number) => void): BandState {
  if (!state.playing || dt <= 0) return state;
  const length = stepSeconds(state.tempo);
  let next = { ...state, into: state.into + dt };
  while (next.into >= length) {
    next = { ...next, into: next.into - length, beat: next.beat + 1 };
    onStep(next, next.into);
  }
  return next;
}

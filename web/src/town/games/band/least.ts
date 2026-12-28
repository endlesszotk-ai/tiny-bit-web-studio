/**
 * The fewest cells to change so that every guest dances: the measure a player's
 * own changes are held against. Exact, not a guess: once the silent steps are
 * chosen the instruments only have to agree with the drum, so each is settled alone.
 */
import { GUESTS, NOTES, STEPS, WISHES, type Song, type Wishes } from "./logic.ts";

const ALL = 256;
const mask = (row: readonly boolean[]): number => row.reduce((m, on, i) => m | (on ? 1 << i : 0), 0);
const ones = Array.from({ length: ALL }, (_, m) => {
  let n = 0;
  for (let x = m; x > 0; x &= x - 1) n += 1;
  return n;
});
const rowOf = (m: number): boolean[] => Array.from({ length: STEPS }, (_, i) => (m & (1 << i)) !== 0);
const QUIET = Array<boolean>(STEPS).fill(false);
const RESTS = Array<number | null>(STEPS).fill(null);

/** Notes a melody wish may put down, as [step, note] pairs; everything else is free. */
function forced(id: string): (readonly (readonly [number, number])[])[] {
  const out: [number, number][][] = [];
  if (id === "climb" || id === "fall") {
    for (let at = 0; at <= STEPS - 3; at += 1) {
      for (let a = 0; a < NOTES; a += 1) for (let b = a + 1; b < NOTES; b += 1) for (let c = b + 1; c < NOTES; c += 1) {
        const [x, y, z] = id === "climb" ? [a, b, c] : [c, b, a];
        out.push([[at, x], [at + 1, y], [at + 2, z]]);
      }
    }
  } else if (id === "wide") {
    for (let low = 0; low < STEPS; low += 1) for (let high = 0; high < STEPS; high += 1) if (low !== high) out.push([[low, 0], [high, NOTES - 1]]);
  } else {
    out.push([]);
  }
  return out;
}

function tuneCost(tune: Song["tune"], mage: string, cat: string, one: boolean, silent: number): number {
  const most = cat === "few3" ? 3 : cat === "rest3" ? 5 : STEPS;
  const least = mage === "tune5" ? 5 : 1;
  let best = Infinity;
  if (least > most) return best;
  for (const put of forced(mage)) {
    if (put.some(([step]) => silent & (1 << step))) continue;
    let cost = 0;
    let notes = put.length;
    let free = 0;
    let must = one && !put.some(([step]) => step === 0) ? 1 : 0;
    for (const [step, note] of put) if (tune[step] !== note) cost += 1;
    for (let step = 0; step < STEPS; step += 1) {
      if (put.some(([s]) => s === step)) continue;
      const has = tune[step] !== null;
      if (silent & (1 << step)) cost += has ? 1 : 0;
      else if (step === 0 && must) {
        cost += has ? 0 : 1;
        notes += 1;
      } else if (has) {
        notes += 1;
        free += 1;
      }
    }
    if (one && silent & 1) must = Infinity;
    // Too many notes: take spare ones away; too few: add some on open steps.
    if (notes > most) cost += notes - most <= free ? notes - most : Infinity;
    if (notes < least) cost += STEPS - ones[silent] >= least ? least - notes : Infinity;
    if (must !== Infinity) best = Math.min(best, cost);
  }
  return best;
}

export function leastEdits(song: Song, wishes: Wishes): number {
  const [warrior, archer, mage, cat, jai] = wishes.map((w, g) => WISHES[GUESTS[g]][w]);
  const [drum0, shaker0, bass0] = [mask(song.drum), mask(song.shaker), mask(song.bass)];
  const meets = (wish: typeof warrior, s: Song) => {
    const { have, need } = wish.progress(s);
    return have >= need;
  };
  const all = Array.from({ length: ALL }, (_, m) => m);
  const drums = all.filter((m) => meets(warrior, { drum: rowOf(m), shaker: QUIET, bass: QUIET, tune: RESTS }));
  const one = jai.id === "oneAll";
  // Wishes that look at the drum as well are settled below, on the bits.
  const shakers = all.filter((m) =>
    archer.id === "shakeApart" ? ones[m] >= 3 : meets(archer, { drum: QUIET, shaker: rowOf(m), bass: QUIET, tune: RESTS }),
  );
  const basses = all.filter((m) =>
    jai.id === "bassWalk" ? (m & 0b1010101) === 0b1010101 : one ? true : ones[m] >= 3,
  );
  const quiet = cat.id === "endQuiet" ? [128] : cat.id === "hush2" ? all.filter((m) => ones[m] === 2) : [0];
  let best = Infinity;
  for (const silent of quiet) {
    const tune = tuneCost(song.tune, mage.id, cat.id, one, silent);
    const fits = (m: number) => (m & silent) === 0 && (!one || (m & 1) === 1);
    const openShakers = shakers.filter(fits);
    const openBasses = basses.filter(fits);
    for (const d of drums) {
      if (!fits(d)) continue;
      const base = tune + ones[d ^ drum0];
      if (base >= best) continue;
      let shaker = Infinity;
      for (const m of openShakers) if (archer.id !== "shakeApart" || (m & d) === 0) shaker = Math.min(shaker, ones[m ^ shaker0]);
      let bass = Infinity;
      for (const m of openBasses) {
        if (jai.id === "bassApart" ? (m & d) === 0 : jai.id !== "bassDrum" || ones[m & d] >= 2) bass = Math.min(bass, ones[m ^ bass0]);
      }
      best = Math.min(best, base + shaker + bass);
    }
  }
  return best;
}

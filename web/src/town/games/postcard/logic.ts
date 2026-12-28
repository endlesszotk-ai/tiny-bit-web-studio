/**
 * The postcard's rules (docs/MINIGAMES_SPEC.md section 5): photos of the
 * living scene, choose one, a few words, a stamp, then the postmark on it. A
 * keepsake, not a test: no card can fail and no clock runs out. The first card
 * (`level` 0) is one photo that waits for the player; each card after it brings
 * one new thing. Pure.
 */
import type { HeroClass } from "../../townAttack.ts";
import type { Season } from "../../townLogic.ts";
import type { GameRoom } from "../registry.ts";
import { clamp, triangle } from "../kit.ts";
import { splitThai } from "../../../lib/thai/breakThai.ts";
import {
  MOMENTS,
  TAGS,
  catchNow,
  guestSits,
  newScene,
  popUp,
  nextSeason,
  nextSpot,
  nextTime,
  stepScene,
  strikePose,
  walkTo,
  type Caught,
  type PhotoTime,
  type Scene,
  type TagId,
} from "./scene.ts";

export const FILM = 3;
/** The card at which each new thing comes, one at a time. */
export const FIRST = { film: 1, choices: 2, album: 3, swing: 4 } as const;
/** Seconds the first scene stands still: time to read before the cat sets off. */
export const READ_SECONDS = 4;
/** Seconds Jai needs to jump into the first photo. */
export const CUE_SECONDS = 0.6;
/** Seconds to wind the film on. */
export const WIND_ON = 0.8;
/** Seconds the last photo is admired before the desk. */
export const LAST_LOOK = 1.8;
/** Seconds in which the last photo is what the panel speaks of. */
export const TELL_SECONDS = 1.8;
/** Seconds the desk ignores the button, so the last hurried shutter does not choose a photo. */
export const DESK_GUARD = 0.5;
export const TEXT_LIMIT = 60;

/** The stamps, one per building, in the order of the town's streets. */
export const STAMPS: readonly GameRoom[] = ["post", "inn", "guild", "shop", "library", "career", "gallery"];

// The postmark, in the card's own pixels (1200x800).
export const CARD = { w: 1200, h: 800 } as const;
export const PHOTO_BOX = { x: 44, y: 44, w: 672, h: 448 } as const;
export const STAMP_BOX = { x: 936, y: 56, w: 208, h: 248 } as const;
export const MARK_R = 92;
export const MARK_Y = 212;
/** The mark sits best half on the stamp. */
export const MARK_BEST_X = STAMP_BOX.x;
/** This far either side lands well, and this far is spot on. Every mark touches the stamp. */
export const MARK_GOOD = 62;
export const MARK_PERFECT = 26;
export const MARK_MIN_X = MARK_BEST_X - 90;
export const MARK_MAX_X = MARK_BEST_X + 190;
/** Seconds for one swing there and back. */
export const SWING = 3.6;
/** Seconds the stamper stays down. */
export const SLAM_SECONDS = 0.55;

export type Step = "hello" | "shoot" | "pick" | "write" | "stamp" | "mark" | "result";
export type MarkGrade = "perfect" | "good" | "off";

export interface Shot extends Caught {
  id: number;
  time: PhotoTime;
  season: Season;
  spot: number;
}

export interface Mark {
  x: number;
  grade: MarkGrade;
}

export interface PostcardState {
  step: Step;
  slow: boolean;
  /** 0 is the first card of all, led by Jai; every card adds one. */
  level: number;
  scene: Scene;
  /** The kinds the album had when this card began, one bit each. */
  album: number;
  /** The kind to look for, from `FIRST.album` on. */
  wanted: TagId | null;
  shots: readonly Shot[];
  /** Seconds in front of the camera. */
  t: number;
  /** Seconds since the first card's shutter was pressed: Jai is on his way into the picture. */
  cue: number | null;
  /** Seconds since the last shutter. */
  sinceShot: number;
  pick: number;
  /** Which ready line, or the player's own words. */
  line: number;
  own: string;
  stamp: number;
  /** Seconds of swinging, and seconds since the slam (null = hand is up). */
  swing: number;
  slam: number | null;
  mark: Mark | null;
}

/** A moment one can wait for, one the album misses if there is one; the rest are found on the way. */
function chooseWanted(album: number, before: TagId | null, rand: () => number): (typeof MOMENTS)[number] {
  const missing = MOMENTS.filter((m) => (album & tagBit(m)) === 0 && m !== before);
  const list = missing.length > 0 ? missing : MOMENTS.filter((m) => m !== before);
  return list[Math.floor(rand() * list.length)];
}

export interface Look {
  spot: number;
  time: PhotoTime;
  season: Season;
  heroClass: HeroClass;
}

export function newPostcard(look: Look, album: number, rand: () => number, slow = false, level = 0, before: PostcardState | null = null): PostcardState {
  const wanted = level >= FIRST.album ? chooseWanted(album, before?.wanted ?? null, rand) : null;
  return {
    step: level === 0 ? "hello" : "shoot",
    slow,
    level,
    scene: newScene({ ...look, wanted }, rand, level === 0),
    album,
    wanted,
    shots: [],
    t: 0,
    cue: null,
    sinceShot: Infinity,
    pick: 0,
    line: 0,
    own: "",
    stamp: before?.stamp ?? 0,
    swing: 0,
    slam: null,
    mark: null,
  };
}

/** The very first card: everything waits for the player. */
export const guidedCard = (s: PostcardState): boolean => s.level === 0;
export const filmLeft = (s: PostcardState): number => (guidedCard(s) ? 1 : FILM) - s.shots.length;
/** The first card's cat has sat down. */
export const catReady = (s: PostcardState): boolean => guestSits(s.scene);
export const canShoot = (s: PostcardState): boolean =>
  s.step === "shoot" && filmLeft(s) > 0 && s.sinceShot >= WIND_ON && (!guidedCard(s) || (catReady(s) && s.cue === null));
/** Jai is in the first photo: now the shutter clicks. */
export const cueDone = (s: PostcardState): boolean => s.step === "shoot" && s.cue !== null && s.cue >= CUE_SECONDS && s.shots.length === 0;

/** The photo worth most. */
export const bestShot = (shots: readonly Shot[]): number => shots.reduce((best, shot, i) => (shot.points > shots[best].points ? i : best), 0);

/** Until `FIRST.swing` the hand stamp waits right over the stamp. */
export const markSwings = (s: PostcardState): boolean => s.level >= FIRST.swing;
export const markX = (s: PostcardState): number => (markSwings(s) ? MARK_MIN_X + (MARK_MAX_X - MARK_MIN_X) * triangle(s.swing, SWING) : MARK_BEST_X);

export function gradeMark(x: number): MarkGrade {
  const off = Math.abs(x - MARK_BEST_X);
  return off <= MARK_PERFECT ? "perfect" : off <= MARK_GOOD ? "good" : "off";
}

/** What the viewfinder holds now; only what no earlier photo of this card has counts. */
export const framed = (s: PostcardState): Caught => catchNow(s.scene, s.shots.flatMap((shot) => shot.tags));

/** The three photos together: the score of the round. */
export const total = (shots: readonly Shot[]): number => shots.reduce((sum, shot) => sum + shot.points, 0);

/** One frame of film. A wanted kind that is caught makes room for the next one. */
function take(s: PostcardState, rand: () => number): PostcardState {
  const { time, season, spot } = s.scene;
  const shot: Shot = { ...framed(s), id: s.shots.length, time, season, spot };
  const next = { ...s, cue: null, sinceShot: 0, shots: [...s.shots, shot] };
  if (s.wanted === null || !shot.tags.includes(s.wanted)) return next;
  const wanted = chooseWanted(albumTags(next.shots).reduce((bits, t) => bits | tagBit(t), s.album), s.wanted, rand);
  return { ...next, wanted, scene: { ...s.scene, wanted } };
}

/** The main button outside the result. */
export function press(s: PostcardState, rand: () => number): PostcardState {
  switch (s.step) {
    case "hello":
      return { ...s, step: "shoot" };
    case "shoot":
      if (cueDone(s)) return take(s, rand);
      if (!canShoot(s)) return s;
      return guidedCard(s) ? { ...s, cue: 0, scene: popUp(s.scene) } : take(s, rand);
    case "pick":
      return s.sinceShot < LAST_LOOK + DESK_GUARD ? s : { ...s, step: "write" };
    case "write":
      return { ...s, step: "stamp" };
    case "stamp":
      return { ...s, step: "mark" };
    case "mark": {
      if (s.slam !== null) return s;
      const x = markX(s);
      return { ...s, slam: 0, mark: { x, grade: gradeMark(x) } };
    }
    default:
      return s;
  }
}

export function tick(s: PostcardState, realDt: number, input: { x: number; y: number }, rand: () => number): PostcardState {
  if (realDt <= 0) return s;
  const dt = s.slow ? realDt * 0.65 : realDt;
  if (s.step === "shoot") {
    const sinceShot = s.sinceShot + realDt;
    if (filmLeft(s) === 0 && sinceShot >= LAST_LOOK) return { ...s, sinceShot, step: guidedCard(s) ? "write" : "pick", pick: bestShot(s.shots) };
    const next = { ...s, sinceShot, t: s.t + dt, cue: s.cue === null ? null : s.cue + realDt };
    return guidedCard(s) && s.t < READ_SECONDS ? next : { ...next, scene: stepScene(s.scene, dt, guidedCard(s) ? { x: 0, y: 0 } : input, rand) };
  }
  if (s.step === "pick") return { ...s, sinceShot: s.sinceShot + realDt };
  if (s.step !== "mark") return s;
  if (s.slam === null) return { ...s, swing: s.swing + dt };
  const slam = s.slam + realDt;
  return slam < SLAM_SECONDS ? { ...s, slam } : { ...s, slam, step: "result" };
}

const onScene = (change: (scene: Scene) => Scene) => (s: PostcardState): PostcardState => (s.step === "shoot" && !guidedCard(s) ? { ...s, scene: change(s.scene) } : s);
export const pose = onScene(strikePose);
export const changeTime = onScene(nextTime);
export const changeSeason = onScene(nextSeason);
export const changeSpot = (s: PostcardState, rand: () => number): PostcardState => onScene((scene) => nextSpot(scene, rand))(s);
export const goTo = (s: PostcardState, at: { x: number; y: number }): PostcardState => onScene((scene) => walkTo(scene, at))(s);

export const choosePhoto = (s: PostcardState, pick: number): PostcardState =>
  s.step === "pick" ? { ...s, pick: clamp(pick, 0, s.shots.length - 1) } : s;
export const chooseStamp = (s: PostcardState, stamp: number): PostcardState =>
  s.step === "stamp" ? { ...s, stamp: (stamp + STAMPS.length) % STAMPS.length } : s;

// --------------------------------------------------------------------- the album

const tagBit = (tag: TagId): number => 1 << TAGS.indexOf(tag);
const ALBUM_SIZE = 1 << TAGS.length;

/** The album in the stored number: the best round's points above, one bit per tag below. It never gets smaller. */
export const readAlbum = (best: number | null): { bits: number; points: number } => ({
  bits: (best ?? 0) % ALBUM_SIZE,
  points: Math.floor((best ?? 0) / ALBUM_SIZE),
});

/** What a round's photos put in the album; two cats are also a cat. */
export const albumTags = (shots: readonly Shot[]): TagId[] => {
  const seen = new Set(shots.flatMap((shot) => shot.tags));
  if (seen.has("cats")) seen.add("cat");
  return TAGS.filter((t) => seen.has(t));
};

export function addToAlbum(best: number | null, shots: readonly Shot[]): number {
  const { bits, points } = readAlbum(best);
  const all = albumTags(shots).reduce((b, t) => b | tagBit(t), bits);
  return Math.max(points, total(shots)) * ALBUM_SIZE + all;
}

export const hasTag = (bits: number, tag: TagId): boolean => (bits & tagBit(tag)) !== 0;
export const isFull = (bits: number): boolean => bits === ALBUM_SIZE - 1;
export const countTags = (bits: number): number => TAGS.filter((t) => hasTag(bits, t)).length;

// ---------------------------------------------------------------------- words

/** The text as a reader counts it: a consonant with its vowels and tone mark is one. */
export function graphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment(text), (g) => g.segment);
  }
  return text.match(/\P{M}\p{M}*/gu) ?? [];
}

/** One line of text, cut to the limit without splitting a letter. */
export const cleanText = (text: string): string => graphemes(text.replace(/\s+/g, " ")).slice(0, TEXT_LIMIT).join("");

/** The site's own word list first, as everywhere on the page; a word it lacks (typed by the player) goes to the browser's dictionary. */
const words = (text: string): string[] => text.split(/([\u0E01-\u0E3A\u0E40-\u0E4E]+)/).flatMap((part) => splitThai(part) ?? segmented(part));

function segmented(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(new Intl.Segmenter("th", { granularity: "word" }).segment(text), (w) => w.segment);
  }
  return graphemes(text);
}

/** A line may not start with these: they belong to what stands before them. */
const NO_START = /^[ๆฯ!?.,…)”"'ะาำๅ\p{M}]/u;

/** Breaks Thai (which has no spaces) into lines no wider than `max`. */
export function wrapText(text: string, max: number, width: (line: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  const push = () => {
    if (line.trim()) lines.push(line.trim());
    line = "";
  };
  for (const word of words(text)) {
    if (width((line + word).trimEnd()) <= max || (line !== "" && NO_START.test(word))) {
      line += word;
      continue;
    }
    push();
    if (width(word) <= max) {
      line = word;
      continue;
    }
    // One word wider than the card: letter by letter.
    for (const g of graphemes(word)) {
      if (line !== "" && width(line + g) > max) push();
      line += g;
    }
  }
  push();
  return lines;
}

export const CARD_FILE = "tiny-bit-postcard.png";

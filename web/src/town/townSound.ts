/**
 * Sound for the home page town: short 8-bit effects and dialog "voice" blips, all
 * synthesized with Web Audio in the browser (no sound files, nothing
 * downloaded), in the same way as the old world's `lib/retroAudio.ts`.
 *
 * Owner, 2026-12-17: "สร้างเลย ขอเสียจ๋ายพูดตอนคุยกันตามจำนวนข้อความ แบบเกม
 * undertale ส่วนข้อความก็ค่อยๆขึ้นตัวอักษรโดยซิงค์กับเสียง โดยไม่ช้าหรือเร็ว
 * จนเกินไป". The loading screen offers เปิดเสียง / ปิดเสียง with sound on by
 * default ("ค่าเริ่มต้นเป็นเปิดเสียง"); the choice is remembered.
 *
 * Everything but the small TownAudio player is pure, so it is unit-tested
 * without a browser.
 */

import type { HeroClass } from "./townAttack.ts";
import { isTownTrack, loopEvents, MUSIC, MUSIC_BUS_GAIN, midiToHz, type MusicId, type MusicTrack } from "./townMusic.ts";
import { matchGain, themeLoop, type ThemeLoop, type TownTheme } from "./townTheme.ts";

export type TownSfx =
  | "step"
  | "slash"
  | "arrow"
  | "fireball"
  | "scratch"
  | "burst"
  | "ouch"
  | "dash"
  | "meow"
  | "open"
  | "close"
  | "menu"
  | "toggle"
  // Bug Hunt (BH-4)
  | "chargeDing"
  | "release"
  | "bugPop"
  | "fanfare"
  // Bug Hunt (BH-R2-5): the boss
  | "roar"
  | "tink"
  | "stomp"
  | "skid"
  // Coffee shop: the espresso mini-game
  | "grind"
  | "knock"
  | "tampDown"
  | "lockIn"
  | "clang"
  | "drip"
  // Tarot tent: soft paper shuffle and card flip
  | "cardShuffle"
  | "cardFlip";

/** Fewest seconds between two "tink" sounds (a blocked swing every frame would buzz). */
export const TINK_MIN_GAP = 0.1;

export type Wave = "square" | "triangle" | "sawtooth" | "noise";

/** One tone (or noise burst): start delay, length, pitch glide, volume. */
export interface Note {
  wave: Wave;
  /** Start frequency in Hz (for noise: the low-pass cutoff). */
  f: number;
  /** End frequency (pitch glide); same as f when missing. */
  f2?: number;
  /** Length in seconds. */
  d: number;
  /** Peak volume, 0..1 (kept low: these are small sounds). */
  g: number;
  /** Delay from the start of the effect, in seconds. */
  at?: number;
  /** Noise only: keep the highs (a hi-hat or bell hiss) instead of the lows. */
  highpass?: boolean;
  /** Held like a sung note (music): slower start, sustain, vibrato when long. */
  sing?: boolean;
}

export const SFX: Record<TownSfx, Note[]> = {
  // A soft scuff; played every other tile so walking is not noisy.
  step: [{ wave: "noise", f: 900, d: 0.035, g: 0.05 }],
  // A quick downward swish with a metal tick.
  slash: [
    { wave: "noise", f: 3200, f2: 900, d: 0.11, g: 0.09 },
    { wave: "square", f: 1320, f2: 990, d: 0.04, g: 0.018, at: 0.02 },
  ],
  // Bowstring twang, then the arrow's whistle.
  arrow: [
    { wave: "triangle", f: 220, f2: 140, d: 0.07, g: 0.06 },
    { wave: "square", f: 1500, f2: 1900, d: 0.09, g: 0.012, at: 0.04 },
  ],
  // A rising whoosh of fire.
  fireball: [
    { wave: "noise", f: 600, f2: 2400, d: 0.2, g: 0.08 },
    { wave: "sawtooth", f: 160, f2: 320, d: 0.16, g: 0.02 },
  ],
  // Two quick high-pitched claw swipes.
  scratch: [
    { wave: "noise", f: 4200, f2: 1800, d: 0.06, g: 0.07 },
    { wave: "noise", f: 3600, f2: 1500, d: 0.06, g: 0.05, at: 0.04 },
  ],
  // The fireball landing: a short low pop.
  burst: [
    { wave: "noise", f: 1400, f2: 300, d: 0.16, g: 0.09 },
    { wave: "square", f: 110, f2: 60, d: 0.12, g: 0.03 },
  ],
  // Jai getting bonked ("เอ๊อะ!"): a short falling bleep.
  ouch: [
    { wave: "square", f: 660, f2: 330, d: 0.12, g: 0.03 },
    { wave: "noise", f: 2000, d: 0.04, g: 0.05 },
  ],
  // Jai's dash: a fast rising zip.
  dash: [
    { wave: "square", f: 300, f2: 1200, d: 0.12, g: 0.022 },
    { wave: "noise", f: 1800, f2: 600, d: 0.18, g: 0.05, at: 0.03 },
  ],
  // A two-note chiptune "meow" (up, then down).
  meow: [
    { wave: "triangle", f: 700, f2: 980, d: 0.08, g: 0.05 },
    { wave: "triangle", f: 980, f2: 620, d: 0.16, g: 0.05, at: 0.08 },
  ],
  // Text box opens / closes.
  open: [
    { wave: "square", f: 523, d: 0.05, g: 0.022 },
    { wave: "square", f: 784, d: 0.06, g: 0.02, at: 0.05 },
  ],
  close: [
    { wave: "square", f: 659, d: 0.045, g: 0.018 },
    { wave: "square", f: 440, d: 0.06, g: 0.018, at: 0.045 },
  ],
  // Side tabs, guide and character menu buttons.
  menu: [{ wave: "square", f: 880, d: 0.035, g: 0.016 }],
  // Bug Hunt: the charge is full (a bright "ting").
  chargeDing: [
    { wave: "triangle", f: 1318, d: 0.08, g: 0.05 },
    { wave: "triangle", f: 1760, d: 0.14, g: 0.05, at: 0.07 },
  ],
  // Bug Hunt: the big charge move leaves (a wide whoosh and a thump).
  release: [
    { wave: "noise", f: 400, f2: 3200, d: 0.22, g: 0.09 },
    { wave: "sawtooth", f: 90, f2: 200, d: 0.2, g: 0.04 },
    { wave: "square", f: 70, f2: 45, d: 0.14, g: 0.04, at: 0.1 },
  ],
  // Bug Hunt: a bug bursts (a small crunchy pop).
  bugPop: [
    { wave: "noise", f: 2400, f2: 500, d: 0.09, g: 0.07 },
    { wave: "square", f: 520, f2: 180, d: 0.07, g: 0.03 },
  ],
  // Bug Hunt: BUILD SUCCESSFUL, four rising notes.
  fanfare: [
    { wave: "square", f: 523, d: 0.07, g: 0.03 },
    { wave: "square", f: 659, d: 0.07, g: 0.03, at: 0.07 },
    { wave: "square", f: 784, d: 0.07, g: 0.03, at: 0.14 },
    { wave: "square", f: 1046, d: 0.15, g: 0.035, at: 0.21 },
  ],
  // Bug Hunt: the boss changes phase (a low growl with a rush of air).
  roar: [
    { wave: "sawtooth", f: 120, f2: 55, d: 0.4, g: 0.05 }, // spec 0.45; SFX cap 0.4 s (town.test.ts)
    { wave: "noise", f: 900, f2: 200, d: 0.35, g: 0.06, at: 0.05 },
  ],
  // Bug Hunt: a swing hits the shifting boss and does nothing (a small metal tink).
  tink: [
    { wave: "triangle", f: 1568, d: 0.05, g: 0.035 },
    { wave: "triangle", f: 2093, d: 0.06, g: 0.025, at: 0.04 },
  ],
  // Bug Hunt: the boss stomps (a short low thud).
  stomp: [{ wave: "square", f: 80, f2: 50, d: 0.06, g: 0.025 }],
  // Nine lives: a short tyre-brake skid.
  skid: [
    { wave: "square", f: 1500, f2: 420, d: 0.22, g: 0.025 },
    { wave: "noise", f: 2400, f2: 900, d: 0.2, g: 0.05 },
  ],
  // Espresso game: the burr grinder's rattle.
  grind: [
    { wave: "noise", f: 1100, f2: 700, d: 0.36, g: 0.06 },
    { wave: "sawtooth", f: 95, f2: 80, d: 0.36, g: 0.025 },
  ],
  // Espresso game: a knock on the side of the portafilter.
  knock: [
    { wave: "triangle", f: 180, f2: 110, d: 0.06, g: 0.07 },
    { wave: "noise", f: 1200, d: 0.03, g: 0.04 },
  ],
  // Espresso game: the tamper pressing the puck.
  tampDown: [
    { wave: "square", f: 130, f2: 65, d: 0.09, g: 0.035 },
    { wave: "noise", f: 700, d: 0.08, g: 0.05 },
  ],
  // Espresso game: the portafilter clicks into the group head.
  lockIn: [
    { wave: "square", f: 440, d: 0.04, g: 0.022 },
    { wave: "triangle", f: 880, d: 0.09, g: 0.05, at: 0.05 },
  ],
  // Espresso game: the portafilter hits the group head.
  clang: [
    { wave: "square", f: 311, f2: 290, d: 0.22, g: 0.03 },
    { wave: "square", f: 466, f2: 440, d: 0.18, g: 0.025 },
    { wave: "noise", f: 3000, f2: 800, d: 0.1, g: 0.08 },
  ],
  // Espresso game: one quiet drop into the glass.
  drip: [{ wave: "triangle", f: 620, f2: 900, d: 0.05, g: 0.02 }],
  // Tarot tent: soft paper shuffle and card flip.
  cardShuffle: [
    { wave: "noise", f: 1600, f2: 2600, d: 0.08, g: 0.045 },
    { wave: "noise", f: 2200, f2: 1400, d: 0.08, g: 0.04, at: 0.08 },
    { wave: "noise", f: 1800, f2: 2400, d: 0.09, g: 0.045, at: 0.16 },
  ],
  cardFlip: [
    { wave: "noise", f: 2800, f2: 1200, d: 0.055, g: 0.045 },
    { wave: "triangle", f: 660, f2: 880, d: 0.05, g: 0.035, at: 0.015 },
  ],
  // Played when sound is switched on, so the player hears that it works.
  toggle: [
    { wave: "triangle", f: 587, d: 0.06, g: 0.04 },
    { wave: "triangle", f: 880, d: 0.08, g: 0.04, at: 0.06 },
  ],
};

/** Basic attack sound effect per hero class. */
export const ATTACK_SFX: Record<HeroClass, TownSfx> = {
  warrior: "slash",
  archer: "arrow",
  mage: "fireball",
  cat: "scratch",
};

/**
 * One tick of the charge rising in pitch (`ratio` 0..1 of the 2 s hold):
 * from 330 Hz up to 990 Hz. Pure, so it is tested without a browser.
 */
export function chargeTickNote(ratio: number): Note {
  const r = Math.min(1, Math.max(0, ratio));
  return { wave: "square", f: 330 + 660 * r, d: 0.04, g: 0.02 };
}

// ------------------------------------------------------------- preference

export const SOUND_STORAGE_KEY = "tinybit-town-sound";
/** Music has its own switch (Owner, 2026-12-17: "แยกปุ่มเพลง"), on by default too. */
export const MUSIC_STORAGE_KEY = "tinybit-town-music";

/** Sound is on unless the player turned it off before (on by default). */
export function soundOnFromStorage(value: string | null): boolean {
  return value !== "off";
}

export function soundStorageValue(on: boolean): string {
  return on ? "on" : "off";
}

// ------------------------------------------------------------ typewriter

/** Thai marks drawn above or below the letter before them (no width). */
const THAI_COMBINING = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;

/**
 * Where the typewriter stops: the end index of each unit, a unit being one
 * letter plus the Thai vowel and tone marks that sit on it (so a mark never
 * shows on its own, and does not get a blip of its own).
 */
export function typeStops(text: string): number[] {
  const stops: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    if (i > 0 && THAI_COMBINING.test(text[i]) && stops.length) {
      stops[stops.length - 1] = i + 1;
    } else {
      stops.push(i + 1);
    }
  }
  return stops;
}

/** Units that make a voice blip: letters and digits, not spaces or punctuation. */
export function isBlipUnit(unit: string): boolean {
  return /[\p{L}\p{N}]/u.test(unit);
}

/** Typing speed: about 30 units a second, a comfortable reading pace. */
export const TYPE_UNIT_MS = 33;
/** A short breath after a sentence or a pause mark. */
export const TYPE_PAUSE_MS = 160;

/** How long to wait after showing this unit before the next one. */
export function unitDelay(unit: string): number {
  if (/[!?.…]/.test(unit)) return TYPE_PAUSE_MS;
  if (/[,、]/.test(unit) || /^\s$/.test(unit)) return Math.round(TYPE_UNIT_MS * 2);
  return TYPE_UNIT_MS;
}

export type Voice = "jai" | "neutral";

/**
 * One talking blip. Jai has a low, buzzy square voice that wobbles a little
 * from letter to letter; everyone else (signs, buildings, the cat's box) a
 * plain soft triangle beep. Both are our own sounds, made here.
 */
export function blipNote(voice: Voice, unit: string): Note {
  const code = unit.codePointAt(0) ?? 0;
  if (voice === "jai") {
    const wobble = [0, 2, -1, 3, 1][code % 5];
    return { wave: "square", f: 196 * 2 ** (wobble / 12), d: 0.032, g: 0.022 };
  }
  return { wave: "triangle", f: 740, d: 0.026, g: 0.026 };
}

// ----------------------------------------------------------------- player

type Ctx = AudioContext;

/** The music scheduler looks this far ahead, topping up every MUSIC_TICK_MS. */
const MUSIC_LOOKAHEAD_S = 0.3;
const MUSIC_TICK_MS = 100;

const SILENCE: ThemeLoop = { stepSec: 1, steps: [] };

/** A track's notes, step by step, as they are played. */
export function trackLoop(track: MusicTrack): ThemeLoop {
  const steps = loopEvents(track).map((events) =>
    events.map(({ voice, midi, steps: long }): Note => {
      if (voice === "hat") return { wave: "noise", f: 7000, d: 0.03, g: track.hatGain, highpass: true };
      const lead = voice === "lead";
      const comp = voice === "comp";
      return {
        wave: lead ? track.leadWave : "triangle",
        f: midiToHz(midi),
        // Leave a small gap so repeated notes are heard as separate.
        d: Math.max(0.05, long * track.stepSec * 0.88),
        g: lead ? track.leadGain : comp ? (track.compGain ?? 0) : track.bassGain,
        sing: comp || (lead && track.sing),
      };
    }),
  );
  return { stepSec: track.stepSec, steps };
}

/** Plays the notes above; silent until enabled, and on any audio error. */
export class TownAudio {
  private ctx: Ctx | null = null;
  private noise: AudioBuffer | null = null;
  /** Effects and talking blips. */
  private enabled = false;
  /** Background music, switched on and off on its own. */
  private musicOn = false;
  // Background music (townMusic.ts): the track, its loop and where we are in it.
  private musicId: MusicId | null = null;
  private musicLoop: ThemeLoop = SILENCE;
  /** The visitor's own song in place of the town's seasonal tunes. */
  private theme: ThemeLoop | null = null;
  private musicStep = 0;
  private musicNext = 0;
  private musicTimer: number | null = null;
  private musicBus: GainNode | null = null;
  private hidden = false;
  /** A mini-game plays its own music: the background track waits. */
  private held = false;
  private watchingVisibility = false;

  /** Effects and talking blips on or off. */
  setEnabled(on: boolean) {
    this.enabled = on;
    this.syncContext();
  }

  /** Background music on or off, apart from the effects. */
  setMusicEnabled(on: boolean) {
    this.musicOn = on;
    this.syncContext();
    this.syncMusicTimer();
  }

  isMusicEnabled(): boolean {
    return this.musicOn;
  }

  /** Audio runs while effects or music are on; with both off it is paused. */
  private syncContext() {
    if (this.enabled || this.musicOn) this.context();
    else if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  /** Play this track in a loop (null = no music). Same track keeps its place. */
  setMusic(id: MusicId | null) {
    if (id === this.musicId) return;
    const before = this.musicId;
    this.musicId = id;
    // From day to night the visitor's own song plays on.
    const keeps = this.theme !== null && before !== null && id !== null && isTownTrack(before) && isTownTrack(id);
    this.loadLoop(keeps);
    this.watchVisibility();
    this.syncMusicTimer();
  }

  /** The visitor's own song for the town (townTheme.ts); null for the town's music. */
  setTownTheme(theme: TownTheme | null) {
    this.theme = theme?.on ? themeLoop(theme) : null;
    if (this.musicId && isTownTrack(this.musicId)) this.loadLoop(false);
  }

  private loadLoop(keepPlace: boolean) {
    const id = this.musicId;
    const track = id ? trackLoop(MUSIC[id]) : SILENCE;
    if (this.theme && id && isTownTrack(id)) {
      const by = matchGain(this.theme, track);
      this.musicLoop = { ...this.theme, steps: this.theme.steps.map((notes) => notes.map((n) => ({ ...n, g: n.g * by }))) };
    } else {
      this.musicLoop = track;
    }
    if (keepPlace) return;
    this.musicStep = 0;
    this.musicNext = 0;
  }

  getMusic(): MusicId | null {
    return this.musicId;
  }

  /** Quiet the background track while a mini-game makes its own music. */
  holdMusic(on: boolean) {
    this.held = on;
    this.syncMusicTimer();
  }

  /** Music runs only while sound is on, a track is set, the tab is shown and no mini-game holds it. */
  private syncMusicTimer() {
    if (typeof window === "undefined") return;
    const run = this.musicOn && this.musicId !== null && !this.hidden && !this.held;
    if (run && this.musicTimer === null) {
      this.musicNext = 0;
      this.tickMusic();
      this.musicTimer = window.setInterval(() => this.tickMusic(), MUSIC_TICK_MS);
    } else if (!run && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private watchVisibility() {
    if (this.watchingVisibility || typeof document === "undefined") return;
    this.watchingVisibility = true;
    this.hidden = document.visibilityState === "hidden";
    document.addEventListener("visibilitychange", () => {
      this.hidden = document.visibilityState === "hidden";
      this.syncMusicTimer();
    });
  }

  private tickMusic() {
    const { steps, stepSec } = this.musicLoop;
    if (!this.musicOn || !steps.length) return;
    const ctx = this.ctx;
    // Before a tap or key starts audio, wait; then start cleanly from now.
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (this.musicNext < now) this.musicNext = now + 0.05;
    try {
      if (!this.musicBus) {
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = MUSIC_BUS_GAIN;
        this.musicBus.connect(ctx.destination);
      }
      const bus = this.musicBus;
      while (this.musicNext < now + MUSIC_LOOKAHEAD_S) {
        for (const note of steps[this.musicStep]) this.playNote(ctx, note, this.musicNext + (note.at ?? 0), bus);
        this.musicNext += stepSec;
        this.musicStep = (this.musicStep + 1) % steps.length;
      }
    } catch {
      // Music is an extra; stay silent on any audio error.
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Browsers start audio only after a tap or key; call this from one. */
  unlock() {
    if (this.enabled || this.musicOn) this.context();
  }

  play(name: TownSfx) {
    this.playNotes(SFX[name]);
  }

  /** A charge tick at `ratio` of the hold; silent when effects are off like every sound. */
  chargeTick(ratio: number) {
    this.playNotes([chargeTickNote(ratio)]);
  }

  blip(voice: Voice, unit: string) {
    this.playNotes([blipNote(voice, unit)]);
  }

  private context(): Ctx | null {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private noiseBuffer(ctx: Ctx): AudioBuffer {
    if (!this.noise) {
      const len = Math.floor(ctx.sampleRate * 0.4);
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i += 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (seed / 0x7fffffff) * 2 - 1;
      }
    }
    return this.noise;
  }

  /** Play these notes from now (`at` seconds in); a mini-game keeps its own in its sfx.ts. */
  playNotes(notes: readonly Note[]) {
    if (!this.enabled) return;
    const ctx = this.context();
    // Until a tap or key lets audio start, the clock stands still: skip
    // sounds instead of letting them pile up and all play at once later.
    if (!ctx || ctx.state !== "running") return;
    try {
      for (const n of notes) this.playNote(ctx, n, ctx.currentTime + (n.at ?? 0), ctx.destination);
    } catch {
      // Sound is an extra; a blocked or missing audio device stays silent.
    }
  }

  private playNote(ctx: Ctx, n: Note, start: number, out: AudioNode) {
    const end = start + n.d;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(n.g, start + Math.min(n.sing ? 0.03 : 0.008, n.d / 3));
    if (n.sing) gain.gain.linearRampToValueAtTime(n.g * 0.85, start + n.d * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(out);
    if (n.wave === "noise") {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = n.highpass ? "highpass" : "lowpass";
      filter.frequency.setValueAtTime(n.f, start);
      if (n.f2) filter.frequency.exponentialRampToValueAtTime(n.f2, end);
      src.connect(filter);
      filter.connect(gain);
      src.start(start);
      src.stop(end + 0.01);
    } else {
      const osc = ctx.createOscillator();
      osc.type = n.wave;
      osc.frequency.setValueAtTime(n.f, start);
      if (n.f2) osc.frequency.exponentialRampToValueAtTime(n.f2, end);
      osc.connect(gain);
      osc.start(start);
      osc.stop(end + 0.01);
      if (n.sing && n.d >= 0.6) {
        // A gentle vibrato that fades in once the note has settled.
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.setValueAtTime(5, start);
        depth.gain.setValueAtTime(0, start);
        depth.gain.setValueAtTime(0, start + 0.3);
        depth.gain.linearRampToValueAtTime(12, start + 0.55);
        lfo.connect(depth);
        depth.connect(osc.detune);
        lfo.start(start);
        lfo.stop(end + 0.01);
      }
    }
  }
}

export const townAudio = new TownAudio();

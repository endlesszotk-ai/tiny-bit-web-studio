/** The visitor's own song from the inn as the town's theme. */
import test from "node:test";
import assert from "node:assert/strict";
import { STEPS, TEMPOS, randomSong, stepSeconds, FIRST_WISHES, type Song } from "../../town/games/band/logic.ts";
import { cellNotes } from "../../town/games/band/sfx.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { MUSIC, isTownTrack, type MusicId } from "../../town/townMusic.ts";
import { TownAudio, trackLoop } from "../../town/townSound.ts";
import { hasSound, loopPower, matchGain, parseTheme, sameSong, themeLoop, themeValue, type ThemeLoop, type TownTheme } from "../../town/townTheme.ts";

const hits = (text: string) => [...text.padEnd(STEPS, ".")].map((c) => c === "x");
const song = (drum = "", shaker = "", bass = "", tune = ""): Song => ({
  drum: hits(drum),
  shaker: hits(shaker),
  bass: hits(bass),
  tune: [...tune.padEnd(STEPS, ".")].map((c) => (c === "." ? null : Number(c))),
});
const WON = song("x...x", ".x.x", "x.x.x", "012");
const theme = (own: Song, tempo = 1, on = true): TownTheme => ({ song: own, tempo, on });
const rand = mulberry32(4);
const SONGS: Song[] = [WON, song("x"), song("", "x"), song("", "", "x"), song("", "", "", "5"), song("xxxxxxxx", "xxxxxxxx", "xxxxxxxx", "55555555"), ...Array.from({ length: 30 }, () => randomSong(rand, FIRST_WISHES))].filter(hasSound);
const TOWN = (Object.keys(MUSIC) as MusicId[]).filter(isTownTrack);

test("theme: what is stored comes back the same, on or off, and an empty song is none", () => {
  for (const own of SONGS) {
    for (const on of [true, false]) assert.deepEqual(parseTheme(themeValue(theme(own, 2, on))), theme(own, 2, on));
  }
  assert.equal(parseTheme(themeValue(theme(song()))), null);
  assert.ok(sameSong(theme(WON, 1, false), WON, 1), "the same song, whether it plays or not");
  assert.ok(!sameSong(theme(WON), WON, 2) && !sameSong(theme(WON), song("x"), 1) && !sameSong(null, WON, 1));
});

test("theme: a song of the first five rows reads note for note; anything broken is no song and never throws", () => {
  // Rows are counted from the lowest, so the sixth on top moved none of them.
  assert.deepEqual(parseTheme('{"v":1,"on":true,"tempo":0,"drum":"x.......","shaker":"........","bass":"........","tune":"43210..."}')?.song.tune, [4, 3, 2, 1, 0, null, null, null]);
  const good = JSON.parse(themeValue(theme(WON))) as Record<string, unknown>;
  const broken: unknown[] = [null, 5, "x", [], {}, { ...good, v: 2 }, { ...good, on: "yes" }, { ...good, tempo: TEMPOS.length }, { ...good, tempo: "1" }, { ...good, tempo: -1 }, { ...good, tune: "6......." }, { ...good, tune: "012" }, { ...good, tune: 12345678 }, { ...good, drum: "x" }, { ...good, bass: null }, { ...good, shaker: "yyyyyyyy" }];
  for (const value of broken) assert.equal(parseTheme(JSON.stringify(value)), null, JSON.stringify(value));
  for (const raw of [null, "", "{", "undefined"]) assert.equal(parseTheme(raw), null);
});

test("theme: the player's own notes, at their own step, pitch and speed; the last round alone adds a voice", () => {
  const { steps, stepSec } = themeLoop(theme(WON, 2));
  assert.equal(stepSec, stepSeconds(2));
  assert.equal(steps.length % STEPS, 0);
  // Every full round holds each of them (the bass follows the harmony of its bar, as in the inn).
  for (let i = 0; i < STEPS; i += 1) {
    const own = [WON.drum[i] && ("drum" as const), WON.shaker[i] && ("shaker" as const), WON.bass[i] && ("bass" as const), WON.tune[i]].filter((row) => row !== false && row !== null) as ("drum" | "shaker" | "bass" | number)[];
    for (const row of own) {
      for (const note of cellNotes(row as never, i)) {
        assert.ok(steps[i].some((n) => n.f === note.f && n.wave === note.wave && (n.at ?? 0) === (note.at ?? 0)), `${row} at ${i + 1}`);
      }
    }
  }
});

test("theme: no round is without the player's song, no four seconds without a note, nothing outside its loop", () => {
  for (const own of SONGS) {
    for (const tempo of TEMPOS.keys()) {
      const { steps, stepSec } = themeLoop(theme(own, tempo));
      const heard = steps.flatMap((notes, i) => (notes.length ? [i] : []));
      const longest = heard.reduce((gap, at, i) => Math.max(gap, (heard[i + 1] ?? heard[0] + steps.length) - at), 0);
      assert.ok(longest * stepSec <= 4, `${longest * stepSec} s in ${themeValue(theme(own))}`);
      const seconds = steps.length * stepSec;
      assert.ok(seconds >= 45 && seconds <= 100, `${seconds} s`);
    }
  }
});

test("theme: as loud as the tune it stands for, never a jump", () => {
  for (const id of TOWN) {
    const tune = trackLoop(MUSIC[id]);
    for (const own of SONGS) {
      const loop = themeLoop(theme(own));
      const gain = matchGain(loop, tune);
      assert.ok(gain > 0 && gain <= 1.5);
      if (gain === 1.5) continue; // A single quiet note stays quiet rather than being blown up.
      const db = 10 * Math.log10((loopPower(loop) * gain ** 2) / loopPower(tune));
      assert.ok(Math.abs(db) < 1.5, `${id}: ${db.toFixed(1)} dB`);
    }
  }
});

test("theme: only the town's own tunes give way; rooms and the Bug Hunt keep theirs, and the old one comes back", () => {
  const audio = new TownAudio();
  const loop = () => (audio as unknown as { musicLoop: ThemeLoop }).musicLoop;
  const at = (step?: number) => {
    const inside = audio as unknown as { musicStep: number };
    if (step !== undefined) inside.musicStep = step;
    return inside.musicStep;
  };
  const own = themeLoop(theme(WON)).steps.length;
  audio.setTownTheme(theme(WON));
  for (const id of Object.keys(MUSIC) as MusicId[]) {
    audio.setMusic(id);
    if (isTownTrack(id)) assert.equal(loop().steps.length, own, id);
    else assert.deepEqual(loop(), trackLoop(MUSIC[id]), id);
  }
  audio.setMusic("winter-day");
  at(37);
  audio.setMusic("winter-night");
  assert.equal(at(), 37, "evening falls: the song plays on from where it is");
  audio.setTownTheme(theme(WON, 1, false));
  assert.deepEqual(loop(), trackLoop(MUSIC["winter-night"]), "off: the town's own tune, from its start");
  assert.equal(at(), 0);
  audio.setTownTheme(null);
  assert.deepEqual(loop(), trackLoop(MUSIC["winter-night"]));
  assert.ok(TOWN.length >= 8 && !TOWN.some((id) => /^(room|bug|boss)/.test(id)));
});

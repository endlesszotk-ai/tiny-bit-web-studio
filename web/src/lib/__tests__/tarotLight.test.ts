import test from "node:test";
import assert from "node:assert/strict";
import {
  TAROT_BALL,
  TAROT_CANDLES,
  TAROT_DOOR_FILL,
  TAROT_INCENSE_FILL,
  TAROT_JAI_FILL,
  TAROT_LIGHT_H,
  TAROT_LIGHT_W,
  buildTarotLightMap,
  tarotLightAt,
  tarotLightStep,
} from "../../town/tarotLight.ts";

const lum = (rgb: readonly [number, number, number]) => rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;

test("tarotLight: deterministic and completely still when reduced motion is enabled", () => {
  const a = new Uint8Array(TAROT_LIGHT_W * TAROT_LIGHT_H * 4);
  const b = new Uint8Array(TAROT_LIGHT_W * TAROT_LIGHT_H * 4);
  const c = new Uint8Array(TAROT_LIGHT_W * TAROT_LIGHT_H * 4);

  buildTarotLightMap(a, 0.5, false);
  buildTarotLightMap(b, 0.5, false);
  assert.deepEqual(a, b, "same t produces identical lightmap");

  buildTarotLightMap(a, 0, true);
  buildTarotLightMap(c, 12.34, true);
  assert.deepEqual(a, c, "reduced motion produces one still lightmap for any t");
  assert.equal(tarotLightStep(0, true), 0);
  assert.equal(tarotLightStep(99.9, true), 0);
});

test("tarotLight: darker far from lights than near candles, ball, Jai, incense and doorway", () => {
  const corner = lum(tarotLightAt(10, 10, 0, true));
  const nearCandle = lum(tarotLightAt(TAROT_CANDLES[0].x, TAROT_CANDLES[0].y, 0, true));
  const nearBall = lum(tarotLightAt(TAROT_BALL.x, TAROT_BALL.y, 0, true));
  const nearJai = lum(tarotLightAt(TAROT_JAI_FILL.x, TAROT_JAI_FILL.y, 0, true));
  const nearIncense = lum(tarotLightAt(TAROT_INCENSE_FILL.x, TAROT_INCENSE_FILL.y, 0, true));
  const nearDoor = lum(tarotLightAt(TAROT_DOOR_FILL.x, TAROT_DOOR_FILL.y, 0, true));

  assert.ok(nearCandle > corner * 2, `candle ${nearCandle} vs corner ${corner}`);
  assert.ok(nearBall > corner * 2, `ball ${nearBall} vs corner ${corner}`);
  assert.ok(nearJai > corner * 2, `jai ${nearJai} vs corner ${corner}`);
  assert.ok(nearIncense > corner * 1.4, `incense ${nearIncense} vs corner ${corner}`);
  assert.ok(nearDoor > corner * 1.8, `door ${nearDoor} vs corner ${corner}`);
});

test("tarotLight: warm candle light and cool crystal ball light have distinct tints", () => {
  const candle = tarotLightAt(TAROT_CANDLES[0].x, TAROT_CANDLES[0].y, 0, true);
  // Sample the cool crystal halo clear of the nearby table candle so neither channel clamps to 1.
  const ball = tarotLightAt(TAROT_BALL.x + 12, TAROT_BALL.y + 18, 0, true);
  assert.ok(candle[0] > candle[2], "candle light is warm (R > B)");
  assert.ok(ball[2] > ball[0], "crystal ball light is cool (B > R)");
});

test("tarotLight: hero carries a faint light that follows them", () => {
  const darkSpot = { x: 100, y: 120 };
  const withoutHero = lum(tarotLightAt(darkSpot.x, darkSpot.y, 0, true));
  const withHero = lum(tarotLightAt(darkSpot.x, darkSpot.y, 0, true, darkSpot));
  assert.ok(withHero > withoutHero, `hero light ${withHero} > ${withoutHero}`);
});

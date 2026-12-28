/**
 * Delivery map pin (M14b). Google Maps is not connected yet (O-06), so the
 * customer gives the pin by (a) using their device location, or (b) pasting
 * coordinates, a Plus Code or a full Google Maps link. The server re-validates the range
 * and decides delivery from the road distance; the browser decides nothing.
 */

import { decodePlusCode, findPlusCode } from "./pluscode.ts";

export type Pin = { lat: number; lng: number };

const NUM = String.raw`-?\d{1,3}(?:\.\d+)?`;
const PAIR = new RegExp(String.raw`(${NUM})\s*,\s*(${NUM})`);

function valid(lat: number, lng: number): Pin | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  // (0, 0) is "no location" in practice, never a real delivery address.
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

/** "13.7563, 100.5018", or a Google Maps URL carrying coordinates. Short links cannot be read. */
export function parsePin(input: string): Pin | null {
  const text = input.trim();
  if (!text) return null;

  const patterns = [
    new RegExp(String.raw`!3d(${NUM})!4d(${NUM})`), // place URLs: …!3d13.7!4d100.5
    new RegExp(String.raw`@(${NUM}),(${NUM})`), // …/@13.7,100.5,17z
    new RegExp(String.raw`[?&](?:q|ll|query|destination)=(${NUM})(?:,|%2C)(${NUM})`, "i"),
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const pin = valid(Number(match[1]), Number(match[2]));
      if (pin) return pin;
    }
  }

  // Plain coordinates only when the whole text is the pair (so a house number
  // like "12, 34 ซอย…" in an address is never mistaken for a pin).
  const pair = PAIR.exec(text);
  if (pair && pair[0].length === text.length) return valid(Number(pair[1]), Number(pair[2]));

  // A Plus Code (full "7P52PRMV+JM" or short "PRMV+JM กรุงเทพ").
  const plus = findPlusCode(text);
  if (plus) {
    const point = decodePlusCode(plus);
    if (point) return valid(point.lat, point.lng);
  }
  return null;
}

export function describePin(pin: Pin): string {
  return `${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}`;
}

/** Google Maps link that opens the pin (used for the shop's own pin on a pickup order). */
export function googleMapsPinUrl(pin: Pin): string {
  return `https://www.google.com/maps/search/?api=1&query=${pin.lat.toFixed(6)},${pin.lng.toFixed(6)}`;
}

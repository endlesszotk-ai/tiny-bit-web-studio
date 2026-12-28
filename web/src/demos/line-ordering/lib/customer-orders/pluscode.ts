/**
 * Plus Codes (Open Location Code) for the delivery pin. A customer can paste
 * the code Google Maps shows for a place, e.g. "7P52MHXG+2W" (full) or
 * "MHXG+2W กรุงเทพ" (short; the area is recovered next to a reference point,
 * which is central Bangkok). The result is only a suggested pin: the server
 * validates the range and decides delivery from the road distance.
 */
const ALPHABET = "23456789CFGHJMPQRVWX";
const SEPARATOR_POSITION = 8;
const PAIR_RESOLUTIONS = [20, 1, 0.05, 0.0025, 0.000125];
const MAX_DIGITS = 15;

/** Short codes are completed next to central Bangkok (the shop's delivery area). */
export const PLUS_CODE_REFERENCE = { lat: 13.7563, lng: 100.5018 };

export type PlusCodePoint = { lat: number; lng: number };

/** A code token inside free text such as "MHXG+2W กรุงเทพ" or "7P52MHXG+2W". */
const TOKEN = /(?:^|\s)([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,7})(?=\s|$)/i;

export function findPlusCode(text: string): string | null {
  const match = TOKEN.exec(text.trim());
  return match ? match[1].toUpperCase() : null;
}

function indexOfDigit(char: string): number {
  return ALPHABET.indexOf(char);
}

function decodeFull(code: string): PlusCodePoint | null {
  const digits = code.replace("+", "");
  if (digits.length < 10 || digits.length > MAX_DIGITS) return null;
  let lat = -90;
  let lng = -180;
  for (let i = 0; i < 5; i += 1) {
    const a = indexOfDigit(digits[i * 2]);
    const b = indexOfDigit(digits[i * 2 + 1]);
    if (a < 0 || b < 0) return null;
    lat += a * PAIR_RESOLUTIONS[i];
    lng += b * PAIR_RESOLUTIONS[i];
  }
  let latSize = PAIR_RESOLUTIONS[4];
  let lngSize = PAIR_RESOLUTIONS[4];
  for (let i = 10; i < digits.length; i += 1) {
    const d = indexOfDigit(digits[i]);
    if (d < 0) return null;
    latSize /= 5;
    lngSize /= 4;
    lat += Math.floor(d / 4) * latSize;
    lng += (d % 4) * lngSize;
  }
  const point = { lat: lat + latSize / 2, lng: lng + lngSize / 2 };
  if (point.lat < -90 || point.lat > 90 || point.lng < -180 || point.lng > 180) return null;
  return point;
}

/** The leading `pairs` pairs of digits of the reference location. */
function referencePrefix(ref: PlusCodePoint, pairs: number): string {
  let lat = ref.lat + 90;
  let lng = ref.lng + 180;
  let prefix = "";
  for (let i = 0; i < pairs; i += 1) {
    const res = PAIR_RESOLUTIONS[i];
    const a = Math.min(19, Math.floor(lat / res));
    const b = Math.min(19, Math.floor(lng / res));
    prefix += ALPHABET[a] + ALPHABET[b];
    lat -= a * res;
    lng -= b * res;
  }
  return prefix;
}

/** Decodes a full or short Plus Code to its centre point, or null when it is not valid. */
export function decodePlusCode(input: string, reference: PlusCodePoint = PLUS_CODE_REFERENCE): PlusCodePoint | null {
  const code = input.trim().toUpperCase();
  if (!/^[23456789CFGHJMPQRVWX]+\+[23456789CFGHJMPQRVWX]*$/.test(code)) return null;
  const sep = code.indexOf("+");
  if (sep % 2 !== 0 || sep > SEPARATOR_POSITION || code.length - sep - 1 < 2) return null;
  if (sep === SEPARATOR_POSITION) return decodeFull(code);

  // Short code: put back the missing leading digits from the reference point.
  const padding = SEPARATOR_POSITION - sep;
  const area = decodeFull(referencePrefix(reference, padding / 2) + code);
  if (!area) return null;
  const resolution = Math.pow(20, 2 - padding / 2);
  const half = resolution / 2;
  let { lat, lng } = area;
  if (reference.lat + half < lat && lat - resolution >= -90) lat -= resolution;
  else if (reference.lat - half > lat && lat + resolution <= 90) lat += resolution;
  if (reference.lng + half < lng) lng -= resolution;
  else if (reference.lng - half > lng) lng += resolution;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

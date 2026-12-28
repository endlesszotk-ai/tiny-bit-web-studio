export type Parsed<T> = { ok: true; value: T } | { ok: false; problems: string[] };

/**
 * Thai/international phone: digits with optional +, spaces, dashes; 9–15 digits.
 * A Thai number typed with +66 becomes the usual 0 form, so that staff find it either way.
 */
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\+?[0-9 -]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (digits.length < 9 || digits.length > 15) return null;
  if (!trimmed.startsWith("+")) return digits;
  const thai = /^\+660?(\d{8,9})$/.exec(`+${digits}`);
  return thai ? `0${thai[1]}` : `+${digits}`;
}

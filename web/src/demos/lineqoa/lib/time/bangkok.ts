/** Asia/Bangkok calendar helpers. Bangkok is UTC+7 all year. */

const OFFSET_MS = 7 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function utcMidnight(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function isoDate(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

export function bangkokDate(instant: Date): string {
  return isoDate(instant.getTime() + OFFSET_MS);
}

export function addDays(date: string, days: number): string {
  return isoDate(utcMidnight(date) + days * DAY_MS);
}

export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const epochMs = utcMidnight(value);
  // Comparing the round trip catches days such as 30 February that roll over.
  return !Number.isNaN(epochMs) && isoDate(epochMs) === value;
}

export function bangkokInstant(date: string, hour: number): Date {
  return new Date(utcMidnight(date) + hour * 60 * 60_000 - OFFSET_MS);
}

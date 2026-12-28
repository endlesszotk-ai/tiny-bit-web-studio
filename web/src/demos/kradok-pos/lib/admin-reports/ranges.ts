/**
 * DEMO CHANGE: only `shopDate` is kept from the real `lib/admin-reports/ranges.ts` (the order
 * queue uses it); the report range shortcuts are left out because the demo has no reports.
 */

/** A calendar date in the shop's time zone (Asia/Bangkok) as YYYY-MM-DD. */
export function shopDate(now: number, offsetDays = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(now + offsetDays * 86_400_000));
}

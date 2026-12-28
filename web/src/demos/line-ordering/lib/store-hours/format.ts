import { numberLocale, pick, type Language } from "../i18n/language.ts";
import type { StoreAvailability, StoreAvailabilityStatus, TodayHours } from "./types.ts";

export const WEEKDAY_LABELS: Record<number, string> = {
  1: "จันทร์",
  2: "อังคาร",
  3: "พุธ",
  4: "พฤหัสบดี",
  5: "ศุกร์",
  6: "เสาร์",
  7: "อาทิตย์",
};

/** "2026-12-02T02:00:00Z" in Asia/Bangkok → "พุธ 2 ธ.ค. 09:00 น." (en: "Wed 2 Dec 09:00") */
export function formatShopDateTime(iso: string, timeZone: string, lang: Language = "th"): string {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  if (lang === "en") {
    const dm = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(date);
    return `${dm} ${time}`;
  }
  const day = new Intl.DateTimeFormat("th-TH", { timeZone, weekday: "long" }).format(date).replace(/^วัน/, "");
  const dm = new Intl.DateTimeFormat("th-TH", { timeZone, day: "numeric", month: "short" }).format(date);
  return `${day} ${dm} ${time} น.`;
}

/** Same-day "HH:MM" in the shop timezone. */
export function formatShopTime(iso: string, timeZone: string, lang: Language = "th"): string {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return lang === "en" ? time : `${time} น.`;
}

/** "2026-12-31" → "พฤหัสบดี 31 ธ.ค. 2569" (date only, no timezone shift). */
export function formatServiceDate(serviceDate: string, lang: Language = "th"): string {
  const date = new Date(`${serviceDate}T12:00:00Z`);
  if (lang === "en") {
    return new Intl.DateTimeFormat(numberLocale(lang), { timeZone: "UTC", weekday: "long", day: "numeric", month: "short", year: "numeric" }).format(date);
  }
  const day = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", weekday: "long" }).format(date).replace(/^วัน/, "");
  const dmy = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(date);
  return `${day} ${dmy}`;
}

/** Short label for the badge on the shop box: open, closed, or orders paused. */
export function availabilityBadgeLabel(status: StoreAvailabilityStatus, lang: Language = "th"): string {
  if (status === "OPEN") return pick(lang, "เปิดอยู่", "Open");
  if (status === "PAUSED") return pick(lang, "งดรับออเดอร์", "Paused");
  return pick(lang, "ปิดอยู่", "Closed");
}

/** Today's hours for the shop box: label "เวลาทำการ" and range "07.00 น. - 18.00 น." (en: "07:00 - 18:00"). */
export function formatTodayHours(hours: TodayHours, lang: Language = "th"): { label: string; range: string } {
  if (lang === "en") return { label: "Opening hours", range: `${hours.opens_at} - ${hours.closes_at}` };
  const t = (hhmm: string) => `${hhmm.replace(":", ".")} น.`;
  return { label: "เวลาทำการ", range: `${t(hours.opens_at)} - ${t(hours.closes_at)}` };
}

/** Customer-facing one-line status. */
export function describeAvailability(a: StoreAvailability, lang: Language = "th"): { open: boolean; title: string; detail: string | null } {
  const t = (th: string, en: string) => pick(lang, th, en);
  if (a.status === "OPEN") {
    return {
      open: true,
      title: t("ร้านเปิดรับออเดอร์", "The shop is open for orders"),
      detail: a.closes_at ? `${t("ปิดรับออเดอร์", "Orders close at")} ${formatShopTime(a.closes_at, a.timezone, lang)}` : null,
    };
  }
  if (a.status === "PAUSED") {
    return {
      open: false,
      title: t("ร้านหยุดรับออเดอร์ชั่วคราว", "The shop has paused orders"),
      detail: t("ดูเมนูและเลือกใส่ตะกร้าได้ แต่ยังสั่งซื้อไม่ได้ในขณะนี้", "You can browse the menu and add items to your cart, but you cannot place an order right now."),
    };
  }
  return {
    open: false,
    title: t("ร้านปิดอยู่ในขณะนี้", "The shop is closed right now"),
    detail: a.next_opens_at
      ? `${t("เปิดรับออเดอร์อีกครั้ง", "Orders reopen")} ${formatShopDateTime(a.next_opens_at, a.timezone, lang)}`
      : t("ยังไม่มีกำหนดเปิดรับออเดอร์", "There is no reopening time yet."),
  };
}

function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * "YYYY-MM-DDTHH:MM" (wall clock in the shop timezone, e.g. from
 * <input type="datetime-local">) → ISO instant. Independent of the device
 * timezone. Returns null for malformed input.
 */
export function shopLocalToIso(local: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let instant = guess - zoneOffsetMs(guess, timeZone);
  instant = guess - zoneOffsetMs(instant, timeZone);
  return new Date(instant).toISOString();
}

/** ISO instant → "YYYY-MM-DDTHH:MM" wall clock in the shop timezone. */
export function isoToShopLocal(iso: string, timeZone: string): string {
  const instant = Date.parse(iso);
  const local = new Date(instant + zoneOffsetMs(instant, timeZone));
  return local.toISOString().slice(0, 16);
}

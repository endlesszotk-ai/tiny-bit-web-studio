import type { Language } from "../i18n/language.ts";

/** For dates and times on a page: a number and its unit, a day with its month and year, and a time range never part at the end of a line. */
export function keepUnits(text: string): string {
  return text
    .replace(/(\d) (?=\p{L})/gu, "$1\u00a0")
    .replace(/(\u00a0[\p{L}\p{M}.]+) (?=\d{4}(?!\d))/gu, "$1\u00a0")
    .replace(/(\d–)(?=\d)/g, "$1\u2060");
}

/** "2026-12-02T02:00:00Z" in Asia/Bangkok → "พุธ 2 ธ.ค. 09:00 น." (en: "Wed 2 Dec 09:00") */
export function formatShopDateTime(iso: string, timeZone: string, lang: Language = "th"): string {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  if (lang === "en") {
    const dm = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(date);
    return keepUnits(`${dm} ${time}`);
  }
  const day = new Intl.DateTimeFormat("th-TH", { timeZone, weekday: "long" }).format(date).replace(/^วัน/, "");
  const dm = new Intl.DateTimeFormat("th-TH", { timeZone, day: "numeric", month: "short" }).format(date);
  return keepUnits(`${day} ${dm} ${time} น.`);
}

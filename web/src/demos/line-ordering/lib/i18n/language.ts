/**
 * Customer-screen language (F-I18N PR 2). Pure helpers: the language values
 * match the server (`th` / `en`, see `PUT /api/me/language`). Unset = Thai.
 */
export type Language = "th" | "en";

export const DEFAULT_LANGUAGE: Language = "th";
/** DEMO CHANGE: own key, so the demo never shares a stored value with other pages of this site. */
export const LANGUAGE_STORAGE_KEY = "line-ordering-demo.language";

export function isLanguage(value: unknown): value is Language {
  return value === "th" || value === "en";
}

/** Maps a BCP-47-ish tag ("th-TH", "en_US", "ja") to a supported language, or null. */
export function languageFromTag(tag: string | null | undefined): Language | null {
  if (typeof tag !== "string") return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (primary === "th") return "th";
  if (primary === "en") return "en";
  return null;
}

/**
 * Order of preference: the customer's own saved choice, then the LINE app
 * language (`liff.getLanguage()`), then the browser language, then Thai.
 * Any other language (e.g. Japanese) falls back to English if the browser
 * lists English, otherwise Thai.
 */
export function resolveLanguage(input: {
  stored?: string | null;
  liff?: string | null;
  browser?: readonly string[] | null;
}): Language {
  if (isLanguage(input.stored)) return input.stored;
  const fromLiff = languageFromTag(input.liff);
  if (fromLiff) return fromLiff;
  for (const tag of input.browser ?? []) {
    const found = languageFromTag(tag);
    if (found) return found;
  }
  return DEFAULT_LANGUAGE;
}

/** Picks the text for a language; Thai is the fallback when English is missing. */
export function pick(lang: Language, th: string, en: string): string {
  return lang === "en" && en ? en : th;
}

/**
 * Menu / option names are shown as "English (Thai)" in both languages (Owner
 * decision 2026-12-03); Thai only when there is no English name.
 */
export function displayName(name: string, nameEn: string | null | undefined): string {
  const english = nameEn?.trim();
  return english ? `${english} (${name})` : name;
}

export function numberLocale(lang: Language): string {
  return lang === "en" ? "en-US" : "th-TH";
}

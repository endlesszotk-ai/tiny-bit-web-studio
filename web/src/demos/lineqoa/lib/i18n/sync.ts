import type { Language } from "./language.ts";

export type SignedInLanguageSync = {
  /** LINE app language reported by LIFF (used only when the customer has no saved or chosen language). */
  liffLanguage: string | null;
  fetchSaved: () => Promise<Language | null>;
  /** Adopt the language saved on the server (another device's choice wins over this device's). */
  adopt: (lang: Language) => void;
  /** Resolve the language to use when nothing is saved; returns the language now in effect. */
  suggest: (liffLanguage: string | null) => Language;
  save: (lang: Language) => void;
  /** Bumps on every manual choice, so a slow read never overwrites a newer choice. */
  choiceVersion: () => number;
  isCancelled: () => boolean;
  lastSynced: { current: Language | null };
};

/**
 * Runs once after the customer signs in: a language saved on the server wins;
 * only when none exists is the LINE app / browser language adopted and saved.
 * If the customer picks a language while the read is in flight, their pick
 * wins (it is already on its way to the server).
 */
export async function syncSignedInLanguage(sync: SignedInLanguageSync): Promise<void> {
  const version = sync.choiceVersion();
  const saved = await sync.fetchSaved();
  if (sync.isCancelled() || sync.choiceVersion() !== version) return;
  if (saved) {
    sync.lastSynced.current = saved;
    sync.adopt(saved);
    return;
  }
  const resolved = sync.suggest(sync.liffLanguage);
  if (sync.lastSynced.current !== resolved) {
    sync.lastSynced.current = resolved;
    sync.save(resolved);
  }
}

"use client";

import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { demoFetch } from "@/demos/lineqoa/lib/demo-server/runtime";
import {
  DEFAULT_LANGUAGE,
  isLanguage,
  LANGUAGE_STORAGE_KEY,
  pick,
  resolveLanguage,
  type Language,
} from "./language";

type LanguageContextValue = {
  lang: Language;
  /** Customer's manual choice: remembered on this device. */
  setLang: (lang: Language) => void;
  /** Language reported by the LINE app (used only while no manual choice exists). Returns the language now in effect. */
  suggestFromLiff: (liffLanguage: string | null | undefined) => Language;
  /** Language saved on the server for this customer (another device's choice): adopt it as the device's choice. */
  adoptSaved: (lang: Language) => void;
  /** Counts the customer's manual choices (a stable function), so a slow server read can tell a newer choice happened. */
  choiceVersion: () => number;
  /** Pick the Thai or English text. */
  tr: (th: string, en: string) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: DEFAULT_LANGUAGE,
  setLang: () => {},
  suggestFromLiff: () => DEFAULT_LANGUAGE,
  adoptSaved: () => {},
  choiceVersion: () => 0,
  tr: (th) => th,
});

function readStored(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(lang: Language) {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    /* storage unavailable: the choice just does not persist */
  }
}

/** DEMO CHANGE: routed to the in-browser demo server. */
export function saveLanguageToServer(lang: Language) {
  void demoFetch("/api/me/language", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ language: lang }),
  }).catch(() => {});
}

/** The language saved on the server, or null (never chosen / not reachable). */
export async function fetchSavedLanguage(): Promise<Language | null> {
  try {
    const res = await demoFetch("/api/me/language", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { language?: unknown };
    return isLanguage(body.language) ? body.language : null;
  } catch {
    return null;
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Thai on the server render; the real language is applied after mount.
  const [lang, setLangState] = useState<Language>(DEFAULT_LANGUAGE);
  const [hasChoice, setHasChoice] = useState(false);

  // One-time sync from the browser (localStorage / navigator) after hydration;
  // reading them during render would make the server and client markup differ.
  // A layout effect applies it before the first paint, so English customers do
  // not see a flash of Thai.
  useLayoutEffect(() => {
    const stored = readStored();
    setHasChoice(stored === "th" || stored === "en");
    setLangState(resolveLanguage({ stored, browser: navigator.languages ?? [navigator.language] }));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Back to the page default when the customer screens go away (Admin stays Thai).
  useEffect(() => {
    return () => {
      document.documentElement.lang = DEFAULT_LANGUAGE;
    };
  }, []);

  // Latest state for callbacks that must keep a stable identity: a callback
  // that changed with `lang` re-ran the sign-in sync on every manual switch.
  const latest = useRef({ lang, hasChoice });
  useEffect(() => {
    latest.current = { lang, hasChoice };
  }, [lang, hasChoice]);
  const choices = useRef(0);
  const choiceVersion = useCallback(() => choices.current, []);

  const setLang = useCallback((next: Language) => {
    choices.current += 1;
    setLangState(next);
    setHasChoice(true);
    writeStored(next);
    saveLanguageToServer(next);
  }, []);

  const adoptSaved = useCallback((saved: Language) => {
    setLangState(saved);
    setHasChoice(true);
    writeStored(saved);
  }, []);

  const suggestFromLiff = useCallback(
    (liffLanguage: string | null | undefined) => {
      if (latest.current.hasChoice) return latest.current.lang;
      const resolved = resolveLanguage({ liff: liffLanguage, browser: navigator.languages ?? [navigator.language] });
      setLangState(resolved);
      return resolved;
    },
    [],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, setLang, suggestFromLiff, adoptSaved, choiceVersion, tr: (th, en) => pick(lang, th, en) }),
    [lang, setLang, suggestFromLiff, adoptSaved, choiceVersion],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

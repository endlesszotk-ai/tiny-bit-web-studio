"use client";

import React from "react";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";

/** Manual Thai / English switch (remembered on the device and, when signed in, on the server). */
export function LanguageSwitch() {
  const { lang, setLang, tr } = useLanguage();
  const next = lang === "th" ? "en" : "th";
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      aria-label={tr("เปลี่ยนเป็นภาษาอังกฤษ", "Switch to Thai")}
      className="min-h-[44px] min-w-[44px] px-2 rounded-lg text-current text-base whitespace-nowrap shrink-0 cursor-pointer hover:underline hover:underline-offset-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
    >
      {lang === "th" ? "EN" : "ไทย"}
    </button>
  );
}

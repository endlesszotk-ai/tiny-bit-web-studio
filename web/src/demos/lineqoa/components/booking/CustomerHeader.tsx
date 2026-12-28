"use client";

import React from "react";

import { LanguageSwitch } from "@/demos/lineqoa/components/LanguageSwitch";
// DEMO CHANGE: links move inside the demo frame.
import { DemoLink } from "@/demos/lineqoa/lib/demo-router";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";

const HEADER_LINK =
  "inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/** Header of every customer page. `back` is for a document: it was opened from the booking and has no dial beside it. */
export function CustomerHeader({ back }: { back?: boolean }) {
  const { tr } = useLanguage();
  return (
    <header
      data-wide={back || undefined}
      className="dial dial-turn sticky top-0 z-20 h-14 shrink-0 min-[744px]:h-20 split:fixed split:top-(--banner) split:left-0 split:w-(--side)"
    >
      <div className="flex h-full w-full items-center justify-between gap-2 px-6 min-[744px]:px-12">
        <DemoLink href="/" className={`${HEADER_LINK} font-display text-xl`}>
          LineQoa
        </DemoLink>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          {back ? (
            <DemoLink href="/" className={`${HEADER_LINK} text-base`}>
              {tr("กลับไปหน้าจอง", "Back to booking")}
            </DemoLink>
          ) : (
            <DemoLink href="/my-bookings" className={`${HEADER_LINK} text-base`}>
              <span className="max-[359px]:hidden">{tr("การจองของฉัน", "My bookings")}</span>
              <span className="min-[360px]:hidden">{tr("การจอง", "Bookings")}</span>
            </DemoLink>
          )}
        </div>
      </div>
    </header>
  );
}

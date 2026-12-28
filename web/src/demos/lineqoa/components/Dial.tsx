import React from "react";

import { clockText } from "@/demos/lineqoa/lib/bookings/customer-view";
import type { Language } from "@/demos/lineqoa/lib/i18n/language";

/** The four parts of the 24-hour day, each with its own dial colour (`globals.css`). */
export type DialPart = "night" | "morning" | "afternoon" | "evening";

const PARTS: readonly DialPart[] = ["night", "morning", "afternoon", "evening"];
const BANGKOK_OFFSET_MS = 7 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

/** Hours since Bangkok midnight, with the minutes as a fraction. */
export function hourOfDay(instantMs: number): number {
  return ((instantMs + BANGKOK_OFFSET_MS) / HOUR_MS) % 24;
}

export function dialPart(hour: number): DialPart {
  return PARTS[Math.floor(hour / 6) % 4];
}

/** The label of the hand that shows the present moment. */
export function nowText(nowMs: number, lang: Language): string {
  return `${lang === "th" ? "ตอนนี้" : "Now"} ${clockText(new Date(nowMs).toISOString())}`;
}

/**
 * Where a time lies in its 24 hours: 24 ticks, the hours it covers drawn thick. A time that
 * runs past midnight goes on at the start of the line. `nowMs` marks the present moment;
 * `nowLabel` names it on a hand as long as
 * the height it is given, for a dial that has no hours of its own yet. `plain`
 * leaves out the hours under it.
 */
export function DayTrack({
  startMs = 0,
  endMs = 0,
  nowMs,
  nowLabel,
  plain,
}: {
  startMs?: number;
  endMs?: number;
  nowMs?: number;
  nowLabel?: string;
  plain?: boolean;
}) {
  const from = hourOfDay(startMs);
  const length = Math.min(24, Math.max(0, (endMs - startMs) / HOUR_MS));
  const pieces = length === 0 ? [] : [{ at: from, for: Math.min(length, 24 - from) }];
  if (from + length > 24) pieces.push({ at: 0, for: from + length - 24 });
  const percent = (hours: number) => `${(hours / 24) * 100}%`;
  const now = nowMs === undefined ? null : hourOfDay(nowMs);
  return (
    <div aria-hidden={nowLabel === undefined} className={nowLabel === undefined ? undefined : "flex flex-1 flex-col"}>
      <div className={`relative ${nowLabel === undefined ? "h-4" : "mt-3 min-h-14 flex-1 min-[744px]:mt-6"}`}>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex h-4">
          {Array.from({ length: 24 }, (_, hour) => (
            <span key={hour} className={`flex-1 self-end border-l border-current last:border-r ${hour % 6 === 0 ? "h-4" : "h-2 opacity-55"}`} />
          ))}
        </div>
        {pieces.map((piece) => (
          <span key={piece.at} className="day-piece absolute bottom-0 h-2 bg-current" style={{ left: percent(piece.at), width: percent(piece.for) }} />
        ))}
        {now === null ? null : nowLabel === undefined ? (
          <span className="absolute -top-1 bottom-0 w-0.5 bg-current" style={{ left: percent(now) }} />
        ) : (
          <span
            className={`absolute inset-y-0 flex border-current text-sm leading-none tabular-nums min-[744px]:text-base min-[744px]:leading-none ${now < 12 ? "border-l-2 pl-2" : "border-r-2 pr-2"}`}
            style={now < 12 ? { left: percent(now) } : { right: percent(24 - now) }}
          >
            {nowLabel}
          </span>
        )}
      </div>
      {plain ? null : (
        <div aria-hidden="true" className="mt-1.5 flex justify-between text-sm leading-none tabular-nums text-muted-foreground">
          {["00", "06", "12", "18", "24"].map((hour) => (
            <span key={hour}>{hour}</span>
          ))}
        </div>
      )}
    </div>
  );
}

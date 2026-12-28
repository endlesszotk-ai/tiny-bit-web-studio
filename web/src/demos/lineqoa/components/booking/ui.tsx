"use client";

import React from "react";

import { DayTrack, nowText, type DialPart } from "@/demos/lineqoa/components/Dial";
import { ChevronLeft } from "@/demos/lineqoa/components/icons";
import { Phrases, Sentences } from "@/demos/lineqoa/components/Phrases";
// DEMO CHANGE: links move inside the demo frame.
import { DemoLink } from "@/demos/lineqoa/lib/demo-router";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";

/** Small parts shared by the customer booking pages. */

export type Tone = "amber" | "blue" | "green" | "red" | "grey";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

const BUTTON = `inline-flex min-h-[56px] items-center justify-center gap-2 rounded-lg px-5 text-base font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${FOCUS_RING}`;

// `not-disabled:` rather than `enabled:`, which never matches the links that reuse these classes.
export const primaryButton = `${BUTTON} bg-brand text-white not-disabled:hover:bg-brand-hover not-disabled:active:bg-brand-hover disabled:bg-surface-muted disabled:text-muted-foreground`;
export const secondaryButton = `${BUTTON} border border-foreground text-foreground not-disabled:hover:bg-surface-muted not-disabled:active:bg-surface-muted disabled:border-border-stronger disabled:text-muted-foreground`;
/** The main button on a dial. */
export const dialButton = `inline-flex min-h-[52px] items-center justify-center rounded-lg bg-white px-5 text-base font-medium text-brand transition-colors duration-150 cursor-pointer hover:bg-surface-muted active:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand`;
/** A second button beside it. */
export const dialOutlineButton = `inline-flex min-h-[52px] items-center justify-center rounded-lg border border-white px-5 text-base font-medium text-white transition-colors duration-150 cursor-pointer hover:bg-white/10 active:bg-white/10 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand`;

export const textLink = `inline-flex min-h-[44px] items-center rounded-lg text-base underline decoration-1 underline-offset-4 cursor-pointer disabled:cursor-not-allowed disabled:text-muted-foreground ${FOCUS_RING}`;

export const fieldClass = `block w-full min-h-[54px] rounded-lg border border-border-stronger bg-white px-4 text-base aria-invalid:border-danger ${FOCUS_RING}`;

/** Section title on paper. */
export const partTitle = "font-display text-xl font-normal";

export function Notice({ tone, alert, children }: { tone: Tone; alert?: boolean; children: React.ReactNode }) {
  return (
    <div
      role={alert && tone === "red" ? "alert" : undefined}
      className={`text-base ${tone === "grey" ? "text-foreground" : TONE_TEXT[tone]}`}
    >
      {children}
    </div>
  );
}

const TONE_TEXT: Record<Tone, string> = {
  amber: "text-warning",
  blue: "text-info",
  green: "text-success",
  red: "text-danger-strong",
  grey: "text-muted-foreground",
};

export function StateText({ tone, label }: { tone: Tone; label: string }) {
  return <span className={`shrink-0 text-sm font-bold ${TONE_TEXT[tone]}`}>{label}</span>;
}

/**
 * The dial of a page, right under the header and as wide as the window: `top` above, the rest at
 * its foot. `form` takes the height that the form under it leaves over on an iPad; `fill` takes
 * what the page leaves over at every width. From 1024 px a dial is the left side of the window,
 * except a `wide` one: the answer of a page with little else on it goes over the whole window.
 */
export function Dial({
  part,
  size,
  wide,
  under,
  top,
  children,
}: {
  part?: DialPart;
  size?: "form" | "fill";
  wide?: boolean;
  /** For a wide dial: the height of what is not numerals, when that is more than usual (`--under` in `globals.css`). */
  under?: string;
  top?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section
      data-page-dial={part}
      data-wide={wide || undefined}
      style={under ? ({ "--under": under } as React.CSSProperties) : undefined}
      className={`dial dial-turn bleed flex shrink-0 flex-col justify-between gap-2 pt-2 pb-6 min-[744px]:pb-9 ${
        size === "fill" ? "dial-fill flex-1" : size === "form" ? "dial-form min-[744px]:flex-1" : ""
      } split:fixed split:inset-y-0 split:left-0 split:z-10 split:m-0 split:min-h-0 split:w-(--side) split:overflow-y-auto split:px-12 split:pt-[calc(6rem+var(--banner))] split:pb-10`}
    >
      <div>{top}</div>
      <div className="flex flex-1 flex-col justify-end">{children}</div>
    </section>
  );
}

const TIME = "font-display font-light leading-none tracking-[-0.015em]";

const TIME_LABEL = "whitespace-nowrap font-sans text-sm leading-none font-normal tracking-normal text-muted-foreground min-[744px]:text-base min-[744px]:leading-none";

/** All figures of the font are equally wide, so a 1 has space beside it; pulled out, it lines up with the text. */
const outdent = (time: string) => (time.startsWith("1") ? "-ml-[0.1em]" : "-ml-[0.035em]");

type Times = { start: string; end: string };

/** Start and end on one line, for a dial that has little height. */
export function DialTimesRow({ start, end }: Times) {
  const { tr } = useLanguage();
  return (
    <div>
      <div className="mb-1.5 flex justify-between">
        <span className={TIME_LABEL}>{tr("เริ่ม", "Start")}</span>
        <span className={TIME_LABEL}>{tr("หมดเวลา", "End")}</span>
      </div>
      <div className={`dial-time-row flex items-center justify-between gap-3 ${TIME}`}>
        <span className={outdent(start)}>{start}</span>
        <span aria-hidden="true" className="h-px min-w-3 flex-1 bg-current opacity-55" />
        <span>{end}</span>
      </div>
    </div>
  );
}

/**
 * Start and end on a dial, stepped like two hands: the start upper left with its label at its
 * head, the end lower right with its label at its foot, so that each label touches one time only.
 * `settle` moves a time that has just been chosen into place; elsewhere it simply stands there.
 */
export function DialTimes({ start, end, settle }: Times & { settle?: boolean }) {
  const { tr } = useLanguage();
  return (
    <div className={`dial-time ${TIME}`}>
      <p className="flex items-start">
        <span key={start} className={`${settle ? "animate-settle" : ""} ${outdent(start)}`}>
          {start}
        </span>
        <span className="ml-3 flex pt-[0.15em]">
          <span className={TIME_LABEL}>{tr("เริ่ม", "Start")}</span>
        </span>
      </p>
      <p className="mt-[0.02em] flex items-end justify-end">
        <span className="mr-3 flex pb-[0.13em]">
          <span className={TIME_LABEL}>{tr("หมดเวลา", "End")}</span>
        </span>
        <span key={end} className={settle ? "animate-settle" : undefined}>
          {end}
        </span>
      </p>
    </div>
  );
}

/** Room and day at the foot of a dial. */
export function DialFacts({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-base">{children}</div>;
}

/** A part of a dial that opens and closes. */
export function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className="fold" data-open={open} aria-hidden={!open}>
      <div>{children}</div>
    </div>
  );
}

/** Title of a page, on its dial. `large` where the title is the answer the customer came for. */
export function PageTitle({ backHref, children, tone, large }: { backHref: string; children: React.ReactNode; tone?: Tone; large?: boolean }) {
  const { tr } = useLanguage();
  return (
    <div className="mb-2 flex items-start gap-1 max-[359px]:gap-0">
      <DemoLink
        href={backHref}
        aria-label={tr("กลับ", "Back")}
        className={`-ml-3.5 inline-flex size-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${large ? "min-[744px]:mt-2 split:mt-0" : ""}`}
      >
        <ChevronLeft size={24} strokeWidth={1.25} aria-hidden="true" />
      </DemoLink>
      {/* The top padding centres the first line on the 44 px back link. */}
      <h1
        className={`min-w-0 text-balance break-words pt-0.5 font-display text-2xl font-normal ${large ? "min-[744px]:text-3xl min-[744px]:font-light split:text-2xl split:font-normal" : ""} ${tone ? TONE_TEXT[tone] : ""}`}
      >
        {typeof children === "string" ? <Phrases>{children}</Phrases> : children}
      </h1>
    </div>
  );
}

/** The bar at the bottom: the total on the left, the main button filling the right half to the edge of the screen. */
export function ActionBar({ above, summary, children }: { above?: React.ReactNode; summary: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mx-[calc(50%-var(--pane)/2)] mt-auto border-t border-border-subtle bg-background">
      {above ? <div className="px-6 pt-3 min-[744px]:px-12 split:px-[max(2rem,calc((var(--pane)-35rem)/2))]">{above}</div> : null}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(50%,auto)]">
        <div className="flex min-h-[76px] min-w-0 flex-col justify-center pt-2 pr-2 pl-6 min-[744px]:pl-12 split:pl-[max(2rem,calc((var(--pane)-35rem)/2))] pb-[calc(0.5rem+env(safe-area-inset-bottom))]">{summary}</div>
        {children}
      </div>
    </div>
  );
}

export const barButton =
  "inline-flex items-center justify-center bg-brand transition-colors duration-150 px-4 pb-[env(safe-area-inset-bottom)] text-center text-base font-medium text-white cursor-pointer not-disabled:hover:bg-brand-hover not-disabled:active:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white";

/** A page with little on its paper: beside the dial, that rests on the same foot line as the dial's own text. */
export const paper = "split:mt-auto split:flex-none split:pb-10";

/** A page that has nothing to show: a dial over the whole screen with no hours on it, what happened and the way on. */
export function StoppedDial({
  part,
  top,
  nowMs,
  message,
  alert,
  action,
}: {
  part?: DialPart;
  top?: React.ReactNode;
  nowMs?: number;
  message: string;
  /** Something went wrong: the message is read out at once and is red. */
  alert?: boolean;
  action?: React.ReactNode;
}) {
  const { lang } = useLanguage();
  return (
    <section
      data-page-dial={part}
      data-wide
      className="dial bleed flex flex-1 flex-col justify-between pt-2 pb-[calc(2rem+env(safe-area-inset-bottom))]"
    >
      <div>{top}</div>
      {/* With a hand on it the message stands above the hand; a dial that has stopped keeps it all together. */}
      <div className={nowMs === undefined ? "min-[744px]:my-auto" : "flex flex-1 flex-col pt-6"}>
        <p role={alert ? "alert" : undefined} className={`dial-title-long max-w-[14em] font-display font-light leading-[1.4] ${alert ? "text-danger-strong" : ""}`}>
          <Sentences>{message}</Sentences>
        </p>
        {nowMs === undefined ? (
          <div className="mt-10 min-[744px]:mt-14">
            <DayTrack />
          </div>
        ) : (
          <DayTrack nowMs={nowMs} nowLabel={nowText(nowMs, lang)} />
        )}
        {action ? <div className="mt-8 flex min-[744px]:max-w-[22rem]">{action}</div> : null}
      </div>
    </section>
  );
}

/** DEMO CHANGE: the demo session never expires, so the button only retries and never reloads the page. */
export function LoadProblem({ message, onRetry }: { message: string; code?: string; onRetry: () => void }) {
  const { tr } = useLanguage();
  return (
    <StoppedDial
      message={message}
      alert
      action={
        <button type="button" onClick={onRetry} className={`${dialButton} w-full`}>
          {tr("ลองใหม่", "Try again")}
        </button>
      }
    />
  );
}

export function PageSkeleton() {
  const { tr } = useLanguage();
  return (
    <div role="status" aria-label={tr("กำลังโหลด…", "Loading…")}>
      <Dial>
        <div className="h-24" />
      </Dial>
      <div className="space-y-px py-6">
        <div className="h-16 animate-pulse bg-surface-muted" />
        <div className="h-16 animate-pulse bg-surface-muted" />
        <div className="h-16 animate-pulse bg-surface-muted" />
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";

import { DayTrack, nowText } from "@/demos/lineqoa/components/Dial";
import { Sentences } from "@/demos/lineqoa/components/Phrases";
import { useMinute } from "@/demos/lineqoa/lib/time/useMinute";

export const inputClass =
  "w-full min-h-[48px] rounded-lg border border-border-stronger bg-white px-3 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const primaryButton =
  "min-h-[48px] px-5 rounded-lg bg-brand not-disabled:hover:bg-brand-hover not-disabled:active:bg-brand-hover text-white text-base font-bold transition-colors duration-150 cursor-pointer disabled:bg-surface-muted disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand";
export const dangerButton =
  "min-h-[48px] px-5 rounded-lg bg-danger-strong not-disabled:hover:bg-danger not-disabled:active:bg-danger text-white text-base font-bold transition-colors duration-150 cursor-pointer disabled:bg-surface-muted disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-danger-strong";
/** An action that cannot be undone and still asks first; quieter than the main button beside it. */
export const dangerOutlineButton =
  "min-h-[48px] px-5 rounded-lg border border-danger-strong bg-white not-disabled:hover:bg-surface-muted not-disabled:active:bg-surface-muted text-danger-strong text-base font-bold transition-colors duration-150 cursor-pointer disabled:border-border-stronger disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-strong";
export const secondaryButton =
  "min-h-[48px] px-5 rounded-lg border border-border-stronger bg-white not-disabled:hover:bg-surface-muted not-disabled:active:bg-surface-muted text-base font-bold transition-colors duration-150 cursor-pointer disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const smallButton =
  "min-h-[44px] min-w-[44px] px-3 rounded-lg border border-border-stronger bg-white not-disabled:hover:bg-surface-muted not-disabled:active:bg-surface-muted text-base font-medium transition-colors duration-150 cursor-pointer disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const textButton =
  "inline-flex min-h-[44px] min-w-[44px] items-center rounded-lg text-base underline decoration-1 underline-offset-4 cursor-pointer disabled:text-muted-foreground disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
/** A request that hangs must not keep the reload button locked for longer than this. */
const RELOAD_LOCK_MS = 15_000;

/** Messages are coloured text: green for what has just been done, red for a problem, amber for what needs care. */
export const okText = "break-words text-base font-bold text-success";
export const errorText = "break-words text-base font-bold text-danger-strong";
export const warningText = "break-words text-base font-bold text-warning";
export const helpText = "text-sm leading-relaxed text-muted-foreground";
export const sectionTitle = "break-words font-display text-xl leading-snug";
/** A main part of a screen: set apart by space and its title, not by a line. */
export const sectionClass = "min-w-0 pt-5";
/** The one line a list hangs from; its rows are divided by hairlines. */
export const listClass = "border-t border-foreground";

/** Three columns from 744 px, one per room in the same order, so that every screen lines the rooms up the same way. */
export const roomGrid = "min-[744px]:grid min-[744px]:grid-cols-3 min-[744px]:gap-x-4 lg:gap-x-6";

/** Nothing on this screen: a dial that says so, with what to do about it in `help`. `live` puts the present moment on it, where the answer is about now. */
export function EmptyDial({ live, help, children }: { live?: boolean; help?: React.ReactNode; children: React.ReactNode }) {
  const now = useMinute();
  return (
    <div className={`dial flex flex-col rounded-lg px-5 pt-4 pb-5 ${live ? "min-h-56" : "min-h-36 justify-between"} ${help ? "gap-6" : ""}`}>
      <div className="space-y-2">
        <p className="font-display text-xl">{children}</p>
        {help ? <p className="text-balance text-base leading-relaxed">{help}</p> : null}
      </div>
      {live && now !== null ? <DayTrack nowMs={now} nowLabel={nowText(now, "th")} /> : <DayTrack />}
    </div>
  );
}

/** The screen has nothing to show because it could not be loaded. An error over data that is still on the screen stays a line of text. */
export function ProblemDial({ message }: { message: string }) {
  return (
    <div className="dial flex min-h-36 flex-col justify-between gap-4 rounded-lg px-5 pt-4 pb-5">
      <p role="alert" className="font-display text-xl text-danger-strong">
        <Sentences>{message}</Sentences>
      </p>
      <DayTrack />
    </div>
  );
}

/**
 * "โหลดใหม่", which says that it is loading until the answer is there. It is
 * locked with aria-disabled and not `disabled`, so that it keeps the keyboard focus.
 * `about` names the part it loads, where a screen has more than one.
 */
export function ReloadButton({ onReload, about, className = "" }: { onReload: () => Promise<void>; about?: string; className?: string }) {
  const [loading, setLoading] = useState(false);
  const text = loading ? "กำลังโหลด…" : "โหลดใหม่";

  async function reload() {
    if (loading) return;
    setLoading(true);
    try {
      await Promise.race([onReload(), new Promise((resolve) => setTimeout(resolve, RELOAD_LOCK_MS))]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      aria-disabled={loading}
      aria-label={about ? `${text} ${about}` : undefined}
      className={`${textButton} aria-disabled:text-muted-foreground aria-disabled:no-underline aria-disabled:cursor-not-allowed ${className}`}
      onClick={() => void reload()}
    >
      {text}
    </button>
  );
}

/** One of a few answers. Chosen is ink with white text, as everywhere in the app. */
export const choiceButton = (chosen: boolean) =>
  `min-h-[44px] rounded-lg border px-3 py-2 text-base transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand ${
    chosen ? "border-brand bg-brand font-bold text-white" : "border-border-stronger bg-white hover:bg-surface-muted active:bg-surface-muted"
  }`;

/** What a list shows: text with an ink line under the chosen one, so that it never looks like the main button. */
export function FilterTabs<T extends string>(props: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={props.label} className="scroll-chips flex gap-5 overflow-x-auto border-b border-border-subtle px-0.5">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={props.value === option.value}
          onClick={(e) => {
            e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            props.onChange(option.value);
          }}
          className={`min-h-[48px] min-w-[44px] shrink-0 whitespace-nowrap border-b-2 text-base cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
            props.value === option.value ? "border-brand font-bold text-brand" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Field(props: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={props.id} className="block text-base text-foreground mb-2">
        {props.label}
      </label>
      {props.children}
      {props.hint ? <p className="mt-1 text-sm text-muted-foreground">{props.hint}</p> : null}
    </div>
  );
}

export function Check(props: { id: string; label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={props.id} className="inline-flex items-center gap-3 min-h-[44px] text-base cursor-pointer">
      <input
        id={props.id}
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
        className="h-6 w-6 shrink-0"
      />
      {props.label}
    </label>
  );
}

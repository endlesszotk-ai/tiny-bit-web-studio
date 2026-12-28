import React from "react";

export const inputClass =
  "w-full min-h-[44px] rounded-xl border border-border-strong bg-white px-3 text-sm sm:text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const primaryButton =
  "min-h-[44px] px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand";
export const secondaryButton =
  "min-h-[44px] px-4 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const smallButton =
  "min-h-[44px] min-w-[44px] px-2 rounded-lg border border-border-strong bg-white hover:bg-surface-muted text-sm font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

export function Field(props: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={props.id} className="block text-sm font-medium text-foreground mb-1">
        {props.label}
      </label>
      {props.children}
      {props.hint ? <p className="mt-1 text-sm text-subtle-foreground">{props.hint}</p> : null}
    </div>
  );
}

export function Check(props: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={props.id} className="inline-flex items-center gap-2 min-h-[44px] text-sm cursor-pointer">
      <input
        id={props.id}
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
        className="h-5 w-5 accent-brand"
      />
      {props.label}
    </label>
  );
}

export function HiddenBadge() {
  return (
    <span className="ml-2 inline-block rounded-md bg-surface-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
      ซ่อนอยู่
    </span>
  );
}

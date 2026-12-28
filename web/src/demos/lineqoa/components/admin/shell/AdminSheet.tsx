"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { textButton } from "@/demos/lineqoa/components/admin/shell/admin-form-ui";
import { trapTab } from "@/demos/lineqoa/components/admin/shell/focus-trap";

/**
 * Bottom sheet used by the Admin screens. Closes with the close button, Escape,
 * or a tap on the dimmed area; focus moves into the sheet and returns to the
 * control that opened it.
 */
export function AdminSheet(props: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const { open, title, onClose, children, wide } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
      trapTab(event, panelRef.current);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  // Portal: a sticky ancestor has its own stacking context, which would
  // otherwise hold a sheet opened inside it below the rest of the page chrome.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/50 cursor-default animate-fade-in" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex w-full ${wide ? "max-w-3xl" : "max-w-lg"} max-h-[92dvh] flex-col overflow-hidden rounded-t-xl sm:rounded-xl bg-background animate-sheet-up focus:outline-none`}
      >
        {/* The header stays in view while the body scrolls, so the close button is always reachable. */}
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-2">
          {/* The padding centres the first line on the 44 px close button. */}
          <h2 className="min-w-0 break-words pt-1 font-display text-xl leading-snug">{title}</h2>
          <button type="button" onClick={onClose} className={`${textButton} min-w-[44px] shrink-0 justify-end`}>
            ปิด
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * Bottom sheet used by the Admin shell (store status, "More"). Closes with the
 * close button, Escape, or a tap on the dimmed area; focus moves into the sheet
 * and returns to the control that opened it.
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
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  // Portal: the sticky blurred header would otherwise become the containing
  // block of this fixed overlay and pin it to the top of the screen.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/50 cursor-default" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex w-full ${wide ? "max-w-3xl" : "max-w-lg"} max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-xl focus:outline-none`}
      >
        {/* The header stays in view while the body scrolls, so the close button is always reachable. */}
        <div className="shrink-0 px-5 pt-3 sm:pt-5">
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-border-strong sm:hidden" aria-hidden="true" />
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong text-sm font-medium cursor-pointer hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              ปิด
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-1">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

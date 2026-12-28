"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Customer-side modal: a bottom sheet on phones, a centred box on larger
 * screens. Closes with the close button, Escape, or a tap on the dimmed area.
 * Focus moves into the sheet, stays inside while it is open, and returns to the
 * control that opened it. The page behind does not scroll. Rendered in a portal
 * so the sticky header cannot capture the fixed overlay.
 */
export function CustomerSheet(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Pinned to the bottom of the sheet (primary action). */
  footer?: React.ReactNode;
  /** Wider box on large screens (product options). */
  wide?: boolean;
}) {
  const { open, title, onClose, children, footer, wide } = props;
  const { tr } = useLanguage();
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
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label={tr("ปิดหน้าต่าง", "Close")}
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 cursor-default animate-fade-in"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} animate-sheet-up max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-background shadow-xl focus:outline-none`}
      >
        <div className="px-4 pt-3 sm:pt-4">
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-border-strong sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong bg-white px-3 text-sm font-medium cursor-pointer hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {tr("ปิด", "Close")}
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        {footer ? (
          <div className="border-t border-border-subtle bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

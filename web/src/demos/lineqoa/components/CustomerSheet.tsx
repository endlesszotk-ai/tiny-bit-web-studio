"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";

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
        className={`relative flex w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} animate-sheet-up max-h-[92dvh] flex-col overflow-hidden rounded-t-xl sm:rounded-xl bg-background focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-4 pb-2">
          {/* The padding centres the first line on the 44 px close button. */}
          <h2 className="min-w-0 break-words pt-1.5 font-display text-xl leading-snug">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end rounded-lg text-base underline decoration-1 underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {tr("ปิด", "Close")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-4">{children}</div>
        {footer ? (
          <div className="border-t border-border-subtle bg-background px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from "react";
import { KeepWords } from "@/components/KeepWords";
import { PixelIcon } from "@/components/PixelIcon";
import { captureFocus, isTopModal, restoreFocus, trapTabKey } from "@/lib/focusTrap";

interface ModalShellProps {
  isOpen: boolean;
  titleId: string;
  kicker?: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  wide?: boolean;
  closeOnBackdrop?: boolean;
  titleRef?: Ref<HTMLHeadingElement>;
  panelClassName?: string;
  backdropClassName?: string;
  children: ReactNode;
}

export function ModalShell({
  isOpen,
  titleId,
  kicker,
  title,
  closeLabel,
  onClose,
  wide = false,
  closeOnBackdrop = true,
  titleRef,
  panelClassName,
  backdropClassName,
  children,
}: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture focus before any sibling `inert` attribute can blur it.
  useLayoutEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = captureFocus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      if (isTopModal(panelRef.current)) {
        closeBtnRef.current?.focus({ preventScroll: true });
      }
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      const panel = panelRef.current;
      if (!panel || !isTopModal(panel)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        trapTabKey(event, panel);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      restoreFocus(previousFocusRef.current);
      previousFocusRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const backdropClass = backdropClassName ? `modal-backdrop ${backdropClassName}` : "modal-backdrop";
  const panelClass = panelClassName
    ? `modal-panel ${wide ? "modal-panel-wide" : ""} ${panelClassName}`
    : `modal-panel ${wide ? "modal-panel-wide" : ""}`;

  return (
    <div className={backdropClass} role="presentation" onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            {kicker && <p className="modal-kicker">{kicker}</p>}
            <h3 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="modal-title" id={titleId}>
              <KeepWords text={title} />
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="modal-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <PixelIcon name="close" />
          </button>
        </div>

        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

"use client";

import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import styles from "./TarotSheet.module.css";
import { ModalShell } from "@/components/ModalShell";
import { TAROT_CLOSE_LABEL } from "@/lib/tarot/tarotUi";

export interface TarotSheetProps {
  isOpen: boolean;
  titleId: string;
  kicker?: string;
  title: string;
  closeLabel?: string;
  onClose: () => void;
  footer?: ReactNode;
  contentRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

export function TarotSheet({
  isOpen,
  titleId,
  kicker,
  title,
  closeLabel = TAROT_CLOSE_LABEL,
  onClose,
  footer,
  contentRef,
  children,
}: TarotSheetProps) {
  if (!isOpen || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <ModalShell
      isOpen={isOpen}
      titleId={titleId}
      kicker={kicker}
      title={title}
      closeLabel={closeLabel}
      onClose={onClose}
      backdropClassName={styles.backdrop}
      panelClassName={`${styles.tokens} ${styles.panel}`}
    >
      <div ref={contentRef} className={styles.sheetContent}>
        {children}
      </div>
      {footer !== undefined && footer !== null && (
        <div className={styles.sheetFooter}>{footer}</div>
      )}
    </ModalShell>,
    document.body
  );
}

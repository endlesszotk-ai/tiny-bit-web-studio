"use client";

/**
 * The coffee shop's full resume image: open it full screen, or download it
 * (Owner, 2026-12-17: "ในร้านกาแฟจะมีให้กดเปิดดูรูปเรซูเม่ฉบับเต็ม และกดดาวโหลดได้").
 *
 * The viewer is a native <dialog> opened with showModal(): the browser keeps
 * focus inside it and makes the page behind inert. Esc and ✕ close it and
 * focus goes back to the open button. Keys stop at the dialog, so Esc never
 * also closes the building window (ModalShell listens on window) behind it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { careerResumeImage } from "@/data/portfolio";
import { PixelIcon } from "@/components/PixelIcon";
import styles from "./ResumeImageViewer.module.css";

export function ResumeImageViewer({ variant = "primary" }: { variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const openBtnRef = useRef<HTMLButtonElement | null>(null);
  const openButtonClass = variant === "secondary" ? `${styles.button} ${styles.buttonSecondary}` : styles.button;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => openBtnRef.current?.focus(), 0);
  }, []);

  return (
    <div className={styles.actions}>
      <button ref={openBtnRef} type="button" className={openButtonClass} onClick={() => setOpen(true)}>
        {careerResumeImage.openLabel}
      </button>
      <a
        className={`${styles.button} ${styles.buttonSecondary}`}
        href={careerResumeImage.src} download={careerResumeImage.downloadName}
      >
        {careerResumeImage.downloadLabel} <span aria-hidden="true">↓</span>
      </a>

      <dialog
        ref={dialogRef}
        className={styles.viewer}
        aria-label={careerResumeImage.viewerLabel}
        onCancel={(e) => {
          // Esc: close through React state so focus returns to the open button.
          e.preventDefault();
          close();
        }}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          // A click on the dark backdrop (the dialog itself, not the picture) closes it.
          if (e.target === e.currentTarget) close();
        }}
      >
        {open && (
          <>
            <div className={styles.bar}>
              <a className={styles.barButton} href={careerResumeImage.src} download={careerResumeImage.downloadName}>
                {careerResumeImage.downloadLabel} <span aria-hidden="true">↓</span>
              </a>
              <button type="button" className={styles.barButton} aria-label={careerResumeImage.closeLabel} onClick={close} autoFocus>
                <PixelIcon name="close" />
              </button>
            </div>
            <div className={styles.scroller}>
              {/* The full image as given by the Owner, not resized by the image optimiser. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.image}
                src={careerResumeImage.viewSrc}
                alt={careerResumeImage.alt}
                width={careerResumeImage.width}
                height={careerResumeImage.height}
              />
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

"use client";

/**
 * Full-screen slide viewer for one gallery frame's photos (Owner, 2026-12-24:
 * "กรอบรูปหนึ่งกรอบจะสไลด์ดูได้หลายภาพ"). A native <dialog> opened with
 * showModal(), like ResumeImageViewer: keys stop at the dialog.
 */
import NextImage from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { PENDING_SLIDES, PHOTO_PENDING, type GalleryAlbum } from "@/data/gallery";
import { PixelIcon } from "@/components/PixelIcon";
import { isShortcut, townKey } from "@/town/townKeys";
import styles from "./PhotoViewer.module.css";

/** Horizontal drag (CSS px) that counts as a swipe. */
const SWIPE_PX = 40;

export interface PhotoViewerProps {
  /** The open album; null keeps the viewer closed. */
  album: GalleryAlbum | null;
  onClose: () => void;
}

export default function PhotoViewer({ album, onClose }: PhotoViewerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const prevRef = useRef<HTMLButtonElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const pointersRef = useRef(new Set<number>());
  const swipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const albumId = album?.id ?? null;
  const [slide, setSlide] = useState<{ albumId: string | null; index: number; from: -1 | 0 | 1 }>({
    albumId,
    index: 0,
    from: 0,
  });
  // A newly opened album starts at its first slide, before anything is painted.
  if (slide.albumId !== albumId) setSlide({ albumId, index: 0, from: 0 });

  const { index, from } = slide;
  const count = album ? album.photos.length || PENDING_SLIDES : 0;
  const photo = album?.photos[index];

  const go = (delta: -1 | 1) => {
    const next = index + delta;
    if (next >= 0 && next < count) setSlide({ albumId, index: next, from: delta });
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (album && !dialog.open) dialog.showModal();
    if (!album && dialog.open) dialog.close();
  }, [album]);

  useEffect(() => {
    if (!album) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [album]);

  // A button that just became disabled hands its focus to the other one.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    const prev = prevRef.current;
    const next = nextRef.current;
    if (!prev || !next) return;
    const other = focused === prev && prev.disabled ? next : focused === next && next.disabled ? prev : null;
    if (other) (other.disabled ? closeRef.current : other)?.focus();
  }, [index]);

  useEffect(() => {
    for (const neighbour of [album?.photos[index - 1], album?.photos[index + 1]]) {
      if (neighbour) new Image().src = neighbour.src;
    }
  }, [album, index]);

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    // A held Enter or Space (the one that opened the viewer) must not press its buttons.
    if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
    if (isShortcut(e)) return;
    const key = townKey(e);
    if (e.key === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault();
      go(1);
    } else if (key === "x" || key === "b") {
      e.preventDefault();
      onClose();
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.add(e.pointerId);
    swipeRef.current = pointersRef.current.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    const start = swipeRef.current;
    if (!start || start.id !== e.pointerId) return;
    swipeRef.current = null;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - start.y)) go(dx < 0 ? 1 : -1);
  };

  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    swipeRef.current = null;
  };

  const motion = from === 1 ? styles.fromNext : from === -1 ? styles.fromPrev : "";

  return (
    <dialog
      ref={dialogRef}
      className={styles.viewer}
      aria-label={album?.titleTh}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The browser can still close a dialog itself (a second Esc): tell the owner.
      onClose={() => {
        if (album) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      {album && (
        <>
          <div className={styles.bar}>
            <h2 className={styles.title}>{album.titleTh}</h2>
            <p className={styles.counter} aria-live="polite">
              {index + 1} / {count}
            </p>
            <button ref={closeRef} type="button" className={styles.button} onClick={onClose} aria-label="ปิดหน้าดูภาพ">
              <PixelIcon name="close" />
            </button>
          </div>

          <div className={styles.stage} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
            {/* Keyed by slide, so the previous picture never shows in the new one's place. */}
            <div key={`${album.id}-${index}`} className={`${styles.slide} ${motion}`}>
              {photo ? (
                // `unoptimized`: the Owner's photo as given, not resized by the image optimiser.
                <NextImage
                  className={styles.photo}
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  unoptimized
                  loading="eager"
                  decoding="async"
                  draggable={false}
                />
              ) : (
                <div className={styles.pending}>
                  <strong>{PHOTO_PENDING}</strong>
                  <span>ภาพตัวอย่าง {index + 1}</span>
                </div>
              )}
            </div>
          </div>

          <div className={styles.foot}>
            <button
              ref={prevRef}
              type="button"
              className={styles.button}
              onClick={() => go(-1)}
              disabled={index === 0}
              aria-label="ภาพก่อนหน้า"
            >
              ‹ ก่อนหน้า
            </button>
            <p className={styles.caption}>{photo?.caption}</p>
            <button
              ref={nextRef}
              type="button"
              className={styles.button}
              onClick={() => go(1)}
              disabled={index >= count - 1}
              aria-label="ภาพถัดไป"
            >
              ถัดไป ›
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

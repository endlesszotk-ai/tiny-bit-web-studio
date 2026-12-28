/**
 * The photo gallery behind the chapel-turned-gallery door (Owner, 2026-12-24):
 * the albums behind the eight frames and the welcome from Jai, its host.
 */

import { galleryPhotoRows } from "./galleryPhotos.ts";

export interface GalleryPhoto {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption?: string;
}

export interface GalleryAlbum {
  id: string;
  titleTh: string;
  thumb?: string;
  photos: readonly GalleryPhoto[];
}

/** One album per frame; the photos and their files are listed in galleryPhotos.ts. */
export const galleryAlbums: readonly GalleryAlbum[] = galleryPhotoRows.map((rows, i) => ({
  id: `frame-${i + 1}`,
  titleTh: `กรอบที่ ${i + 1}`,
  thumb: `/gallery/frame-${i + 1}/thumb.webp`,
  photos: rows.map(([alt, width, height], n) => ({
    src: `/gallery/frame-${i + 1}/${String(n + 1).padStart(2, "0")}.webp`,
    alt,
    width,
    height,
  })),
}));

export const hasGalleryPhotos: boolean = galleryAlbums.some((a) => a.photos.length > 0);

/** Owner-approved copy, 2026-12-24. */
export const galleryHost: { name: string; pages: readonly string[] } = {
  name: "จ๋าย Analog Shooter",
  pages: [
    "สวัสดีครับ จ๋ายคนเดิม เพิ่มเติมคือสูท ส่วนกาแฟ... ขอถือไว้ก่อนนะครับ",
    "ทุกภาพผมถ่ายเองด้วยกล้องฟิล์ม กดแล้วลบไม่ได้ เลยต้องตั้งใจทุกใบครับ",
    "เดินไปหน้ากรอบรูปแล้วกด A ได้เลย กรอบหนึ่งมีหลายภาพ ส่วนผมขอจิบกาแฟรอตรงนี้ครับ",
  ],
};

export const GALLERY_FRAME_HINT = "กด A ดูภาพ";
export const GALLERY_EXIT_LABEL = "ทางออก";
export const PHOTO_PENDING = "รอภาพ";
/** Placeholder slides shown for an album that has no photo yet. */
export const PENDING_SLIDES = 3;

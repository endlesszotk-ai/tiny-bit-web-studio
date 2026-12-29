"use client";

/**
 * The film photo gallery in the list view: one card per album that has photos,
 * opening the same slide viewer as the gallery map's frames. Renders nothing
 * until there are real photos (`data/gallery.ts`).
 */
import NextImage from "next/image";
import { useCallback, useState } from "react";
import PhotoViewer from "@/components/town/PhotoViewer";
import { galleryAlbums, type GalleryAlbum } from "@/data/gallery";
import styles from "./GalleryPanel.module.css";

export function GalleryPanel({ level = 4 }: { level?: 3 | 4 }) {
  const [open, setOpen] = useState<GalleryAlbum | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const albums = galleryAlbums.filter((album) => album.photos.length > 0);
  if (albums.length === 0) return null;
  const Title = level === 3 ? "h3" : "h4";

  return (
    <>
      <ul className={styles.albums}>
        {albums.map((album) => {
          const cover = album.photos[0];
          return (
            <li key={album.id}>
              <Title className={styles.heading}>
                <button type="button" className={styles.albumButton} onClick={() => setOpen(album)}>
                  <NextImage
                    className={styles.cover}
                    src={album.thumb ?? cover.src}
                    alt={cover.alt}
                    width={cover.width}
                    height={cover.height}
                    unoptimized
                    loading="lazy"
                    decoding="async"
                  />
                  <span className={styles.name}>{album.titleTh}</span>
                  <span className={styles.count}>{album.photos.length} ภาพ</span>
                </button>
              </Title>
            </li>
          );
        })}
      </ul>
      <PhotoViewer album={open} onClose={close} />
    </>
  );
}

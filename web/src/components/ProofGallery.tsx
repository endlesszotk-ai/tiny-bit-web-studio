"use client";

import Image from "next/image";
import { KeepWords } from "@/components/KeepWords";
import type { ProofImage } from "@/data/proof";
import styles from "./ProofGallery.module.css";

export interface ProofGalleryProps {
  images: readonly ProofImage[];
  caption: string;
  note?: string;
}

export function ProofGallery({ images, caption, note }: ProofGalleryProps) {
  if (images.length === 0) {
    return null;
  }

  return (
    <div className={styles.gallery}>
      <div className={styles.grid}>
        {images.map((image) => (
          <figure key={image.src} className={styles.figure}>
            <Image
              src={image.src}
              alt={image.alt}
              width={image.width}
              height={image.height}
              className={styles.image}
              sizes="(max-width: 559px) 100vw, 46vw"
            />
          </figure>
        ))}
      </div>
      <p className={styles.caption}>
        <KeepWords text={caption} />
      </p>
      {note && (
        <p className={styles.note}>
          <KeepWords text={note} />
        </p>
      )}
    </div>
  );
}

"use client";

/**
 * The photo gallery map (Owner, 2026-12-24: "เปลี่ยนแมปเป็นแกลอรี่แบบ 8 บิทตาม
 * ธีมแมป ... ตอนเข้าแมปจะมีพนักงานต้อนรับอธิบายเป็นกรอบข้อความก่อน"): the hero
 * walks in through an iris, Jai in his suit (the host) welcomes them, each frame
 * opens its slides, and the door at the bottom (or "กลับเมือง") leads back to town.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import GameHost, { prefersReducedMotion } from "./games/GameHost";
import LazyBoundary from "./LazyBoundary";
import PhotoViewer from "./PhotoViewer";
import RoomScene, { HostPortrait, type RoomEntryProps, type RoomSpec } from "./RoomScene";
import {
  GALLERY_EXIT_LABEL,
  GALLERY_FRAME_HINT,
  galleryAlbums,
  galleryHost,
} from "@/data/gallery";
import {
  findGalleryTarget,
  GALLERY_COLS,
  GALLERY_FRAMES,
  GALLERY_HOST,
  GALLERY_ROWS,
  isAtExit,
  isGalleryTileSolid,
} from "@/town/galleryMap";
import { drawGallery, prerenderGallery } from "@/town/galleryRenderer";
import { readyGame } from "@/town/games/registry";
import { HERO_CHOICES, HOST_SPRITE, suitSprite } from "@/town/townCast";
import { promptFor } from "@/town/townDialog";
import { townAudio } from "@/town/townSound";
import { playsByTouch } from "./playsByTouch";

/**
 * A frame's cover, or null while it cannot be drawn. iPhone Safari can fire
 * `load` before the picture is decoded and then draws nothing (Owner,
 * 2026-12-24: "รูปไม่ขึ้นที่กรอบ"), so wait for the decode, check the result
 * and try again with a fresh image.
 */
async function loadThumb(src: string, wanted: () => boolean): Promise<HTMLCanvasElement | null> {
  for (let attempt = 0; attempt < 6 && wanted(); attempt += 1) {
    if (attempt > 0) await new Promise((done) => window.setTimeout(done, 100 * 2 ** attempt));
    const image = new Image();
    image.src = src;
    const ready = await image.decode().then(() => true, () => false);
    const thumb = ready ? coverThumb(image) : null;
    if (thumb) return thumb;
  }
  return null;
}

/** The picture cropped to fill the 22x16 opening; null when it came out blank. */
function coverThumb(image: HTMLImageElement): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = 22;
  c.height = 16;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const k = Math.max(c.width / image.naturalWidth, c.height / image.naturalHeight);
  const w = c.width / k;
  const h = c.height / k;
  ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) / 2, w, h, 0, 0, c.width, c.height);
  return ctx.getImageData(11, 8, 1, 1).data[3] > 0 ? c : null;
}

/** The darkroom, once its game can be played. */
const GAME = readyGame("gallery");

/** The gallery as a walk-in room; `thumbs` fills in as the covers load. */
function galleryRoom(thumbs: readonly (CanvasImageSource | null)[]): RoomSpec {
  return {
    title: "แกลเลอรี่",
    ariaLabel: "แกลเลอรี่ภาพถ่ายฟิล์ม ใช้ลูกศรหรือ WASD เดิน กด Enter หรือ Z เพื่อดูภาพในกรอบหรือคุยกับจ๋าย เดินลงประตูด้านล่างเพื่อออก",
    cols: GALLERY_COLS,
    rows: GALLERY_ROWS,
    // The hero walks in from the doorway.
    entryFromY: 16.6,
    entryTo: { x: 7, y: 15 },
    host: GALLERY_HOST,
    talk: { name: galleryHost.name, intro: galleryHost.pages.map((page) => promptFor(page, playsByTouch())), playLabel: GAME?.playLabel },
    hostSprite: HOST_SPRITE,
    heroSprite: (heroIndex) => suitSprite((HERO_CHOICES[heroIndex] ?? HERO_CHOICES[0]).sprite),
    isSolid: isGalleryTileSolid,
    findTarget: (hero) => findGalleryTarget(hero),
    isAtExit,
    prerender: prerenderGallery,
    draw: (ctx, { target, ...frame }) =>
      drawGallery(ctx, {
        ...frame,
        thumbs,
        hostSprite: HOST_SPRITE,
        nearFrame: target?.kind === "frame" ? target.index : null,
        nearGame: target?.kind === "game",
        hostName: galleryHost.name,
        frameHint: promptFor(GALLERY_FRAME_HINT, playsByTouch()),
        playHint: promptFor(GAME?.playHint ?? "", playsByTouch()),
        exitLabel: GALLERY_EXIT_LABEL,
      }),
  };
}

export type GallerySceneProps = RoomEntryProps;

export default function GalleryScene(props: GallerySceneProps) {
  /** The frame whose slides are open. */
  const [viewer, setViewer] = useState<number | null>(null);
  const viewerRef = useRef<number | null>(null);
  const [{ thumbs, room }] = useState(() => {
    const covers: (CanvasImageSource | null)[] = GALLERY_FRAMES.map(() => null);
    return { thumbs: covers, room: galleryRoom(covers) };
  });

  const openViewer = useCallback((index: number) => {
    viewerRef.current = index;
    setViewer(index);
  }, []);

  const closeViewer = useCallback(() => {
    if (viewerRef.current === null) return;
    viewerRef.current = null;
    setViewer(null);
    townAudio.play("close");
  }, []);

  useEffect(() => {
    let mounted = true;
    galleryAlbums.forEach(async (album, i) => {
      if (album.thumb) thumbs[i] = await loadThumb(album.thumb, () => mounted);
    });
    return () => {
      mounted = false;
    };
  }, [thumbs]);

  const [playing, setPlaying] = useState(false);
  // The list view takes over: the game is closed, not kept behind it.
  if (playing && !props.active) setPlaying(false);
  const openGame = useCallback(() => setPlaying(true), []);
  const closeGame = useCallback(() => setPlaying(false), []);

  return (
    <RoomScene
      {...props}
      room={room}
      paused={viewer !== null || playing}
      onFrame={openViewer}
      onPlay={GAME ? openGame : undefined}
    >
      {playing && GAME && (
        <LazyBoundary onFail={closeGame}>
          <GameHost
            game={GAME}
            art={props.art}
            heroIndex={props.heroIndex}
            onClose={closeGame}
            portrait={<HostPortrait art={props.art} sprite={room.hostSprite} reduced={prefersReducedMotion()} />}
          />
        </LazyBoundary>
      )}
      <PhotoViewer album={viewer === null ? null : (galleryAlbums[viewer] ?? null)} onClose={closeViewer} />
    </RoomScene>
  );
}

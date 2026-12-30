"use client";

/** The 7-second card handover ceremony canvas scene, loaded lazily inside the Festival frame. */
import { useEffect, useRef } from "react";
import styles from "./Festival.module.css";
import { festivalCopy } from "@/data/stampBook";
import { CEREMONY_SECONDS, HERO_SPOT, JAI_SPOT, handedOver } from "@/town/festival";
import { drawCeremony } from "@/town/festivalScene";
import type { TownArt } from "@/town/townArt";
import { canvasPixelRatio, computePixelScale, frameSeconds, type Season } from "@/town/townLogic";
import { TOWN_TILE } from "@/town/townMap";
import { createSnow, prerenderGround, stepSnow, type Flake } from "@/town/townRenderer";
import { townAudio } from "@/town/townSound";
import { drawsOnCpu } from "./cpuCanvas";

export interface FestivalSceneProps {
  art: TownArt;
  season: Season;
  heroIndex: number;
  reducedMotion: boolean;
  onLine: (index: number) => void;
  onDone: () => void;
}

export default function FestivalScene({ art, season, heroIndex, reducedMotion, onLine, onDone }: FestivalSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onLineRef = useRef(onLine);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onLineRef.current = onLine;
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!canvas || !ctx) return;
    const ground = prerenderGround(art, season);
    let scale = 1;
    let snow: Flake[] = [];
    const resize = () => {
      const { innerWidth: w, innerHeight: h } = window;
      const touch = window.matchMedia("(any-pointer: coarse)").matches;
      const ratio = canvasPixelRatio(w, h, window.devicePixelRatio, touch);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.imageSmoothingEnabled = false;
      scale = computePixelScale(canvas.width, canvas.height, TOWN_TILE, undefined, Math.min(w, h));
      const snowDensity = touch ? 2200 : 1200;
      snow = season === "winter" ? createSnow(Math.round((canvas.width * canvas.height) / scale / scale / snowDensity), canvas.width / scale, canvas.height / scale, Math.random) : [];
    };
    resize();
    window.addEventListener("resize", resize);

    let t = 0;
    let last = performance.now();
    let raf = 0;
    const midX = ((HERO_SPOT.x + JAI_SPOT.x) / 2 + 0.5) * TOWN_TILE;
    const midY = ((HERO_SPOT.y + JAI_SPOT.y) / 2 + 0.5) * TOWN_TILE;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = frameSeconds(now, last);
      last = now;
      const before = t;
      t += dt;
      if (t >= CEREMONY_SECONDS) {
        cancelAnimationFrame(raf);
        onDoneRef.current();
        return;
      }
      if (handedOver(before, t)) townAudio.play("fanfare");
      onLineRef.current(festivalCopy.lines.findLastIndex(([from]) => t >= from));
      const w = canvas.width / scale;
      const h = canvas.height / scale;
      if (!reducedMotion) stepSnow(snow, dt, w, h, t);
      const x = Math.round(midX - w / 2);
      const y = Math.round(midY - h * 0.55);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#1a2a1a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
      drawCeremony(ctx, { art, ground, season, heroIndex, t, reduced: reducedMotion, view: { x, y, w, h }, snow, labelFont: null, labelUnit: 1 });
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [art, heroIndex, reducedMotion, season]);

  return <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={festivalCopy.label} />;
}

"use client";

/** The lantern-lighting canvas scene, loaded lazily inside the Festival frame. */
import { useEffect, useRef } from "react";
import styles from "./Festival.module.css";
import { lanternCopy } from "@/data/lanternQuest";
import { SFX } from "@/town/games/fishing/sfx";
import { LANTERN_SECONDS, drawLanternNight, lanternCamera, lanternCue } from "@/town/lanternScene";
import type { TownArt } from "@/town/townArt";
import { cameraFor, canvasPixelRatio, computePixelScale, frameSeconds, type Season } from "@/town/townLogic";
import { TOWN_COLS, TOWN_ROWS, TOWN_TILE } from "@/town/townMap";
import { createSnow, prerenderGround, stepSnow, type Flake, type SceneState } from "@/town/townRenderer";
import { townAudio } from "@/town/townSound";
import { useTownTheme } from "./useTownTheme";
import { drawsOnCpu } from "./cpuCanvas";

export interface LanternSceneProps {
  art: TownArt;
  season: Season;
  heroIndex: number;
  reducedMotion: boolean;
  stamps: SceneState["stamps"];
  tank: SceneState["tank"];
  onLine: (index: number) => void;
  onDone: () => void;
}

export default function LanternScene({
  art,
  season,
  heroIndex,
  reducedMotion,
  stamps,
  tank,
  onLine,
  onDone,
}: LanternSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onLineRef = useRef(onLine);
  const onDoneRef = useRef(onDone);
  const stampsRef = useRef(stamps);
  const tankRef = useRef(tank);
  const [theme] = useTownTheme();

  useEffect(() => {
    onLineRef.current = onLine;
    onDoneRef.current = onDone;
    stampsRef.current = stamps;
    tankRef.current = tank;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!canvas || !ctx) return;
    const ground = prerenderGround(art, season);
    if (theme?.on) townAudio.setTownTheme(theme);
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
      snow =
        season === "winter"
          ? createSnow(Math.round((canvas.width * canvas.height) / scale / scale / snowDensity), canvas.width / scale, canvas.height / scale, Math.random)
          : [];
    };
    resize();
    window.addEventListener("resize", resize);

    let t = 0;
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = frameSeconds(now, last);
      last = now;
      const before = t;
      t += dt;
      if (t >= LANTERN_SECONDS) {
        cancelAnimationFrame(raf);
        onDoneRef.current();
        return;
      }
      if (!reducedMotion) {
        const cue = lanternCue(before, t);
        if (cue === "first") townAudio.play("chargeDing");
        else if (cue === "splash") townAudio.playNotes(SFX.splash);
      }
      onLineRef.current(lanternCopy.lines.findLastIndex(([from]) => t >= from));
      const w = canvas.width / scale;
      const h = canvas.height / scale;
      if (!reducedMotion) stepSnow(snow, dt, w, h, t);
      const c = lanternCamera(t, reducedMotion);
      const { x, y } = cameraFor(c.x, c.y, w, h, TOWN_COLS * TOWN_TILE, TOWN_ROWS * TOWN_TILE);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#1a2a1a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
      drawLanternNight(ctx, {
        art,
        ground,
        season,
        view: { x, y, w, h },
        snow,
        reduced: reducedMotion,
        heroIndex,
        t,
        stamps: stampsRef.current,
        tank: tankRef.current,
      });
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [art, heroIndex, reducedMotion, season, theme]);

  return <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={lanternCopy.label} />;
}

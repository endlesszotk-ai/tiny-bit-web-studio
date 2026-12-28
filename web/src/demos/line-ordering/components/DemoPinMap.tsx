"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  MAIN_ROAD_EVERY,
  MAP_SIZE_PX,
  SHOP_PIXEL,
  STREET_GAP_PX,
  clampPixel,
  pixelToPoint,
  pointToPixel,
  streetName,
  type MapPixel,
} from "@/demos/line-ordering/data/sampleMap";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

export type PinPoint = { lat: number; lng: number };

/** Same as the real PinMap: a report that lands on the current pin is not sent back. */
const SAME_PIXEL_EPSILON = 0.5;
const ZOOM_LEVELS = [0.6, 1, 1.6] as const;
/** Arrow keys move the map this many map pixels (Shift: five times as far). */
const KEY_STEP_PX = 12;

/**
 * DEMO CHANGE: stands in for the real components/PinMap.tsx, which draws OpenStreetMap tiles
 * with Leaflet. This one draws an invented town (data/sampleMap.ts) as an SVG, so nothing is
 * fetched from the network. It keeps the real behaviour: the pin stays fixed in the middle,
 * the customer drags the map under it, and the new centre is reported when the drag ends.
 * Same props as the real PinMap. New here: arrow keys move the map and the zoom buttons are
 * 44px so they work on a phone.
 */
export default function DemoPinMap({
  pin,
  onPick,
  label,
  startAt,
}: {
  pin: PinPoint | null | undefined;
  onPick: (pin: PinPoint) => void;
  label: string;
  /** Where the map opens when there is no pin yet (the shop). */
  startAt?: PinPoint | null;
}) {
  const { tr } = useLanguage();
  const [center, setCenter] = useState<MapPixel>(() => clampPixel(pointToPixel(pin ?? startAt ?? pixelToPoint(SHOP_PIXEL))));
  const [zoomIndex, setZoomIndex] = useState(pin ? 2 : 1);
  const zoom = ZOOM_LEVELS[zoomIndex];
  const drag = useRef<{ pointerId: number; startX: number; startY: number; from: MapPixel } | null>(null);
  const centerRef = useRef(center);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    centerRef.current = center;
    onPickRef.current = onPick;
  });

  // Pin changed from outside (saved address, current location, pasted coordinates): move the map there.
  const pinLat = pin?.lat;
  const pinLng = pin?.lng;
  useEffect(() => {
    if (pinLat === undefined || pinLng === undefined) return;
    const target = clampPixel(pointToPixel({ lat: pinLat, lng: pinLng }));
    const c = centerRef.current;
    if (Math.abs(c.x - target.x) < SAME_PIXEL_EPSILON && Math.abs(c.y - target.y) < SAME_PIXEL_EPSILON) return;
    setCenter(target);
  }, [pinLat, pinLng]);

  function report(next: MapPixel) {
    const point = pixelToPoint(next);
    if (pinLat !== undefined && pinLng !== undefined) {
      const current = pointToPixel({ lat: pinLat, lng: pinLng });
      if (Math.abs(current.x - next.x) < SAME_PIXEL_EPSILON && Math.abs(current.y - next.y) < SAME_PIXEL_EPSILON) return;
    }
    onPickRef.current(point);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, from: centerRef.current };
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    setCenter(clampPixel({ x: d.from.x - (e.clientX - d.startX) / zoom, y: d.from.y - (e.clientY - d.startY) / zoom }));
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    const next = clampPixel({ x: d.from.x - (e.clientX - d.startX) / zoom, y: d.from.y - (e.clientY - d.startY) / zoom });
    setCenter(next);
    // A tap without moving keeps the pin where it is.
    if (Math.abs(next.x - d.from.x) >= SAME_PIXEL_EPSILON || Math.abs(next.y - d.from.y) >= SAME_PIXEL_EPSILON) report(next);
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = (e.shiftKey ? KEY_STEP_PX * 5 : KEY_STEP_PX) / zoom;
    const move: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const delta = move[e.key];
    if (delta) {
      e.preventDefault();
      const next = clampPixel({ x: centerRef.current.x + delta[0], y: centerRef.current.y + delta[1] });
      setCenter(next);
      report(next);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1));
    } else if (e.key === "-") {
      e.preventDefault();
      setZoomIndex((z) => Math.max(0, z - 1));
    }
  }

  return (
    <div className="relative h-64 w-full overflow-hidden rounded-xl border border-border-subtle lod-map" role="group" aria-label={label}>
      <div
        tabIndex={0}
        className="lod-map-surface absolute inset-0 cursor-grab active:cursor-grabbing"
        aria-label={tr(
          "ลากแผนที่ หรือกดปุ่มลูกศรเพื่อเลื่อนหมุด (แผนที่วาดขึ้นสำหรับเดโม่)",
          "Drag the map or press the arrow keys to move the pin (a map drawn for the demo)",
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <div
          className="absolute left-1/2 top-1/2"
          style={{ transform: `translate(${-center.x * zoom}px, ${-center.y * zoom}px) scale(${zoom})`, transformOrigin: "0 0" }}
        >
          <SampleTown />
        </div>
      </div>

      <div className="absolute left-2 top-2 z-[2] flex flex-col overflow-hidden rounded-lg border border-border-strong bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
          disabled={zoomIndex === ZOOM_LEVELS.length - 1}
          aria-label={tr("ซูมเข้า", "Zoom in")}
          className="h-11 w-11 text-lg font-semibold text-foreground disabled:opacity-40 cursor-pointer border-b border-border-subtle"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => setZoomIndex((z) => Math.max(0, z - 1))}
          disabled={zoomIndex === 0}
          aria-label={tr("ซูมออก", "Zoom out")}
          className="h-11 w-11 text-lg font-semibold text-foreground disabled:opacity-40 cursor-pointer"
        >
          −
        </button>
      </div>

      <p className="pointer-events-none absolute bottom-1 right-1 z-[2] rounded bg-white/85 px-1.5 text-xs text-muted-foreground">
        {tr("แผนที่จำลองสำหรับเดโม่", "Sample map for the demo")}
      </p>

      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-[3] -translate-x-1/2 -translate-y-full">
        <svg width="32" height="40" viewBox="0 0 32 40" className="drop-shadow">
          <path d="M16 0C7.2 0 0 7 0 15.7 0 27 16 40 16 40s16-13 16-24.3C32 7 24.8 0 16 0z" style={{ fill: "var(--lod-danger)" }} />
          <circle cx="16" cy="15.5" r="5.5" style={{ fill: "var(--lod-surface)" }} />
        </svg>
      </div>
    </div>
  );
}

/** A small deterministic random number for block i (the same town every time). */
function seeded(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const PARK_BLOCKS = new Set(["7,3", "2,8"]);
const POND_BLOCK = "8,8";

/** The drawn town: original art made for the demo (streets, blocks, buildings, parks, a pond). */
function SampleTown() {
  const blocks = useMemo(() => {
    const out: React.ReactNode[] = [];
    const count = MAP_SIZE_PX / STREET_GAP_PX;
    for (let col = 0; col < count; col++) {
      for (let row = 0; row < count; row++) {
        const key = `${col},${row}`;
        const x = col * STREET_GAP_PX + 8;
        const y = row * STREET_GAP_PX + 8;
        const size = STREET_GAP_PX - 16;
        if (key === POND_BLOCK) {
          out.push(
            <g key={key}>
              <rect x={x} y={y} width={size} height={size} rx={6} className="lod-map-park" />
              <ellipse cx={x + size / 2} cy={y + size / 2} rx={size / 3} ry={size / 4} className="lod-map-water" />
            </g>,
          );
          continue;
        }
        if (PARK_BLOCKS.has(key)) {
          const trees = [0.25, 0.5, 0.75].flatMap((tx) => [0.3, 0.7].map((ty) => [tx, ty] as const));
          out.push(
            <g key={key}>
              <rect x={x} y={y} width={size} height={size} rx={6} className="lod-map-park" />
              {trees.map(([tx, ty], i) => (
                <circle key={i} cx={x + size * tx} cy={y + size * ty} r={6} className="lod-map-tree" />
              ))}
            </g>,
          );
          continue;
        }
        const seed = col * 31 + row * 17;
        const buildings: React.ReactNode[] = [];
        const half = (size - 6) / 2;
        for (let i = 0; i < 4; i++) {
          if (seeded(seed + i) < 0.18) continue;
          const bx = x + (i % 2) * (half + 6);
          const by = y + Math.floor(i / 2) * (half + 6);
          const inset = Math.round(seeded(seed + i + 9) * 6);
          buildings.push(
            <rect
              key={i}
              x={bx + inset}
              y={by + inset}
              width={half - inset * 2}
              height={half - inset * 2}
              rx={2}
              className={seeded(seed + i + 3) < 0.5 ? "lod-map-building" : "lod-map-building-alt"}
            />,
          );
        }
        out.push(
          <g key={key}>
            <rect x={x} y={y} width={size} height={size} rx={4} className="lod-map-block" />
            {buildings}
          </g>,
        );
      }
    }
    return out;
  }, []);

  const lines = useMemo(() => {
    const out: React.ReactNode[] = [];
    const count = MAP_SIZE_PX / STREET_GAP_PX;
    for (let i = 0; i <= count; i++) {
      const main = i % MAIN_ROAD_EVERY === 0;
      const at = i * STREET_GAP_PX;
      const cls = main ? "lod-map-main-road" : "lod-map-road";
      const width = main ? 14 : 8;
      out.push(<line key={`v${i}`} x1={at} y1={0} x2={at} y2={MAP_SIZE_PX} strokeWidth={width} className={cls} />);
      out.push(<line key={`h${i}`} x1={0} y1={at} x2={MAP_SIZE_PX} y2={at} strokeWidth={width} className={cls} />);
    }
    return out;
  }, []);

  const labels = useMemo(() => {
    const out: React.ReactNode[] = [];
    const count = MAP_SIZE_PX / STREET_GAP_PX;
    for (let i = MAIN_ROAD_EVERY; i < count; i += MAIN_ROAD_EVERY) {
      const at = i * STREET_GAP_PX;
      out.push(
        <text key={`hv${i}`} x={at + 150} y={at - 10} className="lod-map-label">
          {streetName(i, "horizontal")}
        </text>,
      );
      out.push(
        <text key={`vv${i}`} x={at + 12} y={at + 150} className="lod-map-label" transform={`rotate(90 ${at + 12} ${at + 150})`}>
          {streetName(i, "vertical")}
        </text>,
      );
    }
    return out;
  }, []);

  return (
    <svg width={MAP_SIZE_PX} height={MAP_SIZE_PX} viewBox={`0 0 ${MAP_SIZE_PX} ${MAP_SIZE_PX}`} aria-hidden="true" className="block select-none">
      <rect width={MAP_SIZE_PX} height={MAP_SIZE_PX} className="lod-map-land" />
      {blocks}
      {lines}
      {labels}
      <g transform={`translate(${SHOP_PIXEL.x + 18} ${SHOP_PIXEL.y + 18})`}>
        <rect x={-4} y={-4} width={40} height={40} rx={8} className="lod-map-shop" />
        <path d="M6 10h20l-2 16H8z" className="lod-map-shop-cup" />
        <path d="M11 6c0-2 2-2 2-4M17 6c0-2 2-2 2-4" className="lod-map-shop-steam" />
        <text x={16} y={52} textAnchor="middle" className="lod-map-shop-label">
          ร้านตัวอย่าง
        </text>
      </g>
    </svg>
  );
}

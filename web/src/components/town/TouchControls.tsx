"use client";

/*
 * On-screen touch controls of the town (Owner request, 2026-12-18): a floating
 * analog stick on the left (it appears where the thumb lands) and, on the
 * right, A/B or, during a Bug Hunt fight, a big class-icon ATTACK button with
 * DASH and DODGE above it, each with a cooldown ring. The stick now walks the
 * hero at any angle and any speed (Owner 2026-12-18: "เคลื่อนที่แบบหมุนได้รอบ
 * เหมือนการเคลื่อนไหวของอนาล็อคจอย") through `onStick`; `onDir` still reports
 * the nearest of 4 directions for the dialog cursor.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import styles from "./TouchControls.module.css";
import { clampKnob, stickDir, stickVector, STICK_DEAD, STICK_RADIUS } from "@/town/joystick";
import { isTap, type TapPoint } from "@/town/tapAct";
import type { Dir } from "@/town/townLogic";
import type { HeroClass } from "@/town/townAttack";

export interface CombatStatus {
  attack: number;
  dash: number;
  dodge: number;
  charge: number;
}

export interface TouchControlsProps {
  className?: string;
  rootRef?: Ref<HTMLDivElement>;
  inert?: boolean;
  fighting: boolean;
  heroClass: HeroClass;
  onDir: (dir: Dir | null) => void;
  /** Analog stick offset (length 0..1, screen y down); null when released. */
  onStick: (v: { x: number; y: number } | null) => void;
  /** Called when a press in the stick zone is a tap without leaving the dead zone. */
  onTap?: (clientX: number, clientY: number) => void;
  onA: () => void;
  onBDown: () => void;
  onBUp: () => void;
  onBCancel: () => void;
  onDash: () => void;
  onDodge: () => void;
  getStatus: () => CombatStatus;
  /** Jai's drill points at this one. */
  point?: "stick" | "attack" | "dash" | "dodge" | null;
}

/** An arrow over the button Jai speaks of (the same as in the mini-games). */
const arrow = (
  <svg className={styles.arrow} viewBox="-1 -1 14 14" shapeRendering="crispEdges">
    <path d="M4 0h4v5h4v2h-1v1h-1v1h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-2h4z" />
  </svg>
);

interface LiveState {
  props: TouchControlsProps;
  dir: Dir | null;
  pointerId: number | null;
  radius: number;
  cx: number;
  cy: number;
  down: TapPoint | null;
  moved: boolean;
}

function ClassIcon({ heroClass }: { heroClass: HeroClass }) {
  const cream = "#f4ebd8";
  const amber = "#d99b59";
  switch (heroClass) {
    case "archer": {
      const limb: [number, number][] = [
        [9, 1], [8, 2], [7, 3], [6, 4], [6, 5], [5, 6], [5, 7],
        [5, 8], [5, 9], [6, 10], [6, 11], [7, 12], [8, 13], [9, 14],
      ];
      return (
        <svg className={styles.icon} viewBox="0 0 16 16" shapeRendering="crispEdges">
          {limb.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={cream} />
          ))}
          <rect x={10} y={1} width={1} height={14} fill={amber} />
          <rect x={6} y={7} width={8} height={1} fill={cream} />
          <rect x={13} y={6} width={1} height={1} fill={amber} />
          <rect x={13} y={8} width={1} height={1} fill={amber} />
        </svg>
      );
    }
    case "mage":
      return (
        <svg className={styles.icon} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x={7} y={1} width={2} height={1} fill={amber} />
          <rect x={6} y={2} width={4} height={2} fill={amber} />
          <rect x={7} y={4} width={2} height={1} fill={amber} />
          <rect x={7} y={2} width={1} height={1} fill={cream} />
          <rect x={5} y={4} width={1} height={2} fill={cream} />
          <rect x={10} y={4} width={1} height={2} fill={cream} />
          <rect x={7} y={5} width={2} height={9} fill={cream} />
          <rect x={6} y={14} width={4} height={1} fill={amber} />
        </svg>
      );
    case "warrior": {
      const guard: [number, number][] = [[4, 7], [5, 8], [6, 9], [7, 10], [8, 11]];
      const grip: [number, number][] = [[5, 10], [4, 11], [3, 12]];
      return (
        <svg className={styles.icon} viewBox="0 0 16 16" shapeRendering="crispEdges">
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={12 - i} y={2 + i} width={2} height={1} fill={cream} />
          ))}
          {guard.map(([x, y]) => (
            <rect key={`g${x}`} x={x} y={y} width={1} height={1} fill={amber} />
          ))}
          {grip.map(([x, y]) => (
            <rect key={`h${x}`} x={x} y={y} width={1} height={1} fill={cream} />
          ))}
          <rect x={2} y={13} width={1} height={1} fill={amber} />
        </svg>
      );
    }
    case "cat":
      return (
        <svg className={styles.icon} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x={2} y={5} width={2} height={3} fill={cream} />
          <rect x={5} y={2} width={2} height={3} fill={cream} />
          <rect x={9} y={2} width={2} height={3} fill={cream} />
          <rect x={12} y={5} width={2} height={3} fill={cream} />
          <rect x={6} y={7} width={4} height={1} fill={amber} />
          <rect x={5} y={8} width={6} height={2} fill={amber} />
          <rect x={4} y={10} width={8} height={3} fill={amber} />
          <rect x={5} y={13} width={2} height={1} fill={amber} />
          <rect x={9} y={13} width={2} height={1} fill={amber} />
        </svg>
      );
  }
}

// SVG instead of CSS conic gradients and masks (Owner 2026-12-22: tablet GPU context lost in fights).
function CooldownWedge() {
  return (
    <svg className={styles.cool} viewBox="0 0 100 100">
      <circle cx={50} cy={50} r={25} strokeWidth={50} fill="none" pathLength={1} />
    </svg>
  );
}

export default function TouchControls(props: TouchControlsProps) {
  const { className, rootRef, inert, fighting, heroClass, point } = props;
  const [live] = useState<LiveState>(() => ({ props, dir: null, pointerId: null, radius: STICK_RADIUS, cx: 0, cy: 0, down: null, moved: false }));
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const attackRef = useRef<HTMLButtonElement>(null);
  const attackRingRef = useRef<SVGSVGElement>(null);
  const dashRef = useRef<HTMLButtonElement>(null);
  const dodgeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    live.props = props;
  });

  // Release the walking direction when the controls disappear.
  useEffect(() => {
    return () => {
      live.props.onStick(null);
      if (live.dir) {
        live.dir = null;
        live.props.onDir(null);
      }
    };
  }, [live]);

  // Poll the cooldowns and the charge while fighting, without re-rendering.
  useEffect(() => {
    if (!fighting) return;
    let frame = 0;
    const tick = () => {
      const status = live.props.getStatus();
      attackRef.current?.style.setProperty("--ready", String(status.attack));
      dashRef.current?.style.setProperty("--ready", String(status.dash));
      dodgeRef.current?.style.setProperty("--ready", String(status.dodge));
      attackRingRef.current?.style.setProperty("--charge", String(status.charge));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [fighting, live]);

  const setStickDir = (dir: Dir | null) => {
    if (dir === live.dir) return;
    live.dir = dir;
    live.props.onDir(dir);
  };

  const moveStick = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    const base = baseRef.current;
    const knob = knobRef.current;
    if (!zone || !base || !knob) return;
    const rect = zone.getBoundingClientRect();
    const dx = clientX - rect.left - rect.width / 2 - live.cx;
    const dy = clientY - rect.top - rect.height / 2 - live.cy;
    if (Math.hypot(dx, dy) >= STICK_DEAD) live.moved = true;
    const off = clampKnob(dx, dy, live.radius);
    knob.style.transform = `translate(${off.x}px, ${off.y}px)`;
    live.props.onStick(stickVector(dx, dy, live.radius));
    setStickDir(stickDir(dx, dy, live.dir));
  };

  const resetStick = () => {
    live.pointerId = null;
    live.down = null;
    live.moved = false;
    live.props.onStick(null);
    setStickDir(null);
    zoneRef.current?.removeAttribute("data-active");
    if (baseRef.current) baseRef.current.style.transform = "";
    if (knobRef.current) knobRef.current.style.transform = "";
  };

  const stickDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (live.pointerId !== null) return;
    const zone = zoneRef.current;
    const base = baseRef.current;
    const knob = knobRef.current;
    if (!zone || !base || !knob) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    live.pointerId = e.pointerId;
    live.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    live.moved = false;
    const rect = zone.getBoundingClientRect();
    live.cx = e.clientX - rect.left - rect.width / 2;
    live.cy = e.clientY - rect.top - rect.height / 2;
    const measured = (base.getBoundingClientRect().width - knob.getBoundingClientRect().width) / 2;
    live.radius = measured > 0 ? measured : STICK_RADIUS;
    base.style.transform = `translate(${live.cx}px, ${live.cy}px)`;
    knob.style.transform = "";
    zone.setAttribute("data-active", "true");
  };

  const stickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== live.pointerId) return;
    moveStick(e.clientX, e.clientY);
  };

  const stickEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== live.pointerId) return;
    const down = live.down;
    const moved = live.moved;
    resetStick();
    if (down && !moved && isTap(down, { x: e.clientX, y: e.clientY, t: performance.now() })) {
      live.props.onTap?.(e.clientX, e.clientY);
    }
  };

  const stickCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== live.pointerId) return;
    resetStick();
  };

  const tap = (action: () => void) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    action();
  };

  const holdHandlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      props.onBDown();
    },
    onPointerUp: () => props.onBUp(),
    onLostPointerCapture: () => props.onBUp(),
    onPointerCancel: () => props.onBCancel(),
  };

  return (
    <div ref={rootRef} className={`${styles.root} ${className ?? ""}`} inert={inert} aria-hidden="true">
      <div
        ref={zoneRef}
        className={styles.zone}
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickEnd}
        onPointerCancel={stickCancel}
        onLostPointerCapture={stickCancel}
      >
        <div ref={baseRef} className={styles.stickBase}>
          <div ref={knobRef} className={styles.stickKnob} />
        </div>
        {point === "stick" && <div className={styles.stickPoint}>{arrow}</div>}
      </div>

      {fighting ? (
        <div className={styles.combat}>
          <button
            ref={dodgeRef}
            type="button"
            tabIndex={-1}
            data-point={point === "dodge" || undefined}
            className={`${styles.btn} ${styles.dodge}`}
            onPointerDown={tap(props.onDodge)}
          >
            <CooldownWedge />
            <span className={styles.labelSmall}>หลบ</span>
            {point === "dodge" && arrow}
          </button>
          <button
            ref={dashRef}
            type="button"
            tabIndex={-1}
            data-point={point === "dash" || undefined}
            className={`${styles.btn} ${styles.dash}`}
            onPointerDown={tap(props.onDash)}
          >
            <CooldownWedge />
            <span className={styles.labelSmall}>แดช</span>
            {point === "dash" && arrow}
          </button>
          <button
            ref={attackRef}
            type="button"
            tabIndex={-1}
            data-point={point === "attack" || undefined}
            className={`${styles.btn} ${styles.attack}`}
            {...holdHandlers}
          >
            <svg ref={attackRingRef} className={styles.chargeRing} viewBox="0 0 100 100">
              {/* 6u of the 169u box = 3.55 of 100. */}
              <circle cx={50} cy={50} r={48.22} strokeWidth={3.55} fill="none" pathLength={1} />
            </svg>
            <ClassIcon heroClass={heroClass} />
          </button>
        </div>
      ) : (
        <div className={styles.ab}>
          <button type="button" tabIndex={-1} className={`${styles.btn} ${styles.btnA}`} onPointerDown={tap(props.onA)}>
            <span className={styles.labelBig}>A</span>
          </button>
          <button type="button" tabIndex={-1} className={`${styles.btn} ${styles.btnB}`} {...holdHandlers}>
            <span className={styles.labelBig}>B</span>
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

/**
 * The full-screen window every mini-game runs in: bar, picture, panel, one
 * main button. It owns the frame loop, input, focus, pause and layout; the
 * rules behind them are in town/games/shell.ts. A game gives it its words,
 * its drawing and its answers to a press, a direction and a tick.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { SHELL_TEXT } from "@/data/games/shell";
import { PixelIcon } from "@/components/PixelIcon";
import { createShell, fitScale, hotspotBox, type GameAux, type ShellGame, type Size, type StageRect } from "@/town/games/shell";
import type { GuideView } from "./useGuide";
import { drawsOnCpu } from "../cpuCanvas";
import styles from "./GameShell.module.css";

export interface Point {
  x: number;
  y: number;
}

/** A button over a part of the picture, in stage pixels. All tapping on the picture goes through these. */
export interface Hotspot extends StageRect {
  id: string;
  label: string;
  /** A short name shown at the foot of the spot; without it the spot is see-through. */
  caption?: string;
  /** Raises the name above the foot of the spot, as a part of its height. */
  captionLift?: number;
  pressed?: boolean;
  disabled?: boolean;
  /** False when the arrows and the main button already reach it, so Tab does not stop at every cell. */
  tab?: boolean;
  /** Smallest side in CSS px; 44 unless the spec grants an exception. */
  min?: number;
  /** On the way down; `at` is in stage pixels, null from a key or a screen reader. */
  onPress: (at: Point | null) => void;
  /** The finger moves or lifts anywhere after a press here; `onDrop` gets null when the system took it away. */
  onDrag?: (at: Point) => void;
  onDrop?: (at: Point | null) => void;
}

export interface GameShellProps extends Omit<ShellGame, "isResult"> {
  meta: { id: string; title: string; stampBar?: string };
  stamped: boolean;
  /** Short progress in the bar, such as "ขั้น 1/6". */
  chip?: ReactNode;
  /** The game's step, for audits (`data-step`). */
  step: string;
  /** Size of the picture in its own pixels; it may change between steps. */
  stage: Size;
  /** What the picture shows, for screen readers. */
  stageLabel: string;
  draw: (ctx: CanvasRenderingContext2D, clock: number, reduced: boolean) => void;
  hotspots?: readonly Hotspot[];
  isResult: ShellGame["isResult"];
  /** Jai's guided play (`useGuide().view`); null when there is nothing to teach. */
  guide?: GuideView | null;
  /** The panel between the picture and the buttons. */
  children: ReactNode;
}

/** CSS px the arrow needs above what it points at; with less it stands below. */
const ARROW_ROOM = 34;

const isText = (target: EventTarget) =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== "button");

/** While Jai shows a step: the clock waits, only "skip" stands beside the main button, and a tap meant for the moment before is let go. */
function guided(props: GameShellProps): GameShellProps {
  const { guide, main, hotspots, onDir, onKey, tick } = props;
  if (!guide) return props;
  const heard = <A extends unknown[]>(act: (...args: A) => void) => (...args: A) => {
    if (!guide.deaf()) act(...args);
  };
  return {
    ...props,
    timed: props.timed && !guide.holds(),
    main: guide.next ? { label: guide.next, onPress: heard(guide.onNext) } : { ...main, onPress: heard(main.onPress) },
    aux: !guide.skips ? [] : [{ id: "skip-guide", label: SHELL_TEXT.skipGuide, onPress: guide.onSkip }],
    hotspots: guide.firm ? [] : hotspots?.map((spot) => ({ ...spot, onPress: heard(spot.onPress) })),
    onDir: onDir && ((...args) => (guide.firm || guide.deaf() ? true : onDir(...args))),
    onKey: onKey && ((...args) => (guide.firm || guide.deaf() ? true : onKey(...args))),
    tick: (dt, clock) => tick(guide.holds() ? 0 : dt, clock),
  };
}

/** The arrow over what Jai speaks of, in 12 x 12 art pixels; it points down. */
const ARROW = "M4 0h4v5h4v2h-1v1h-1v1h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-2h4z";
const arrow = (
  <svg viewBox="-1 -1 14 14" aria-hidden="true" shapeRendering="crispEdges">
    <path d={ARROW} />
  </svg>
);

export default function GameShell(raw: GameShellProps) {
  const props = guided(raw);
  const { guide } = props;
  const { meta, stamped, chip, step, stage, stageLabel, main, aux = [], hotspots = [], onClose, children } = props;
  const [paused, setPaused] = useState(false);
  /** CSS px per stage pixel. */
  const [css, setCss] = useState(1);
  const propsRef = useRef(props);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainRef = useRef<HTMLButtonElement | null>(null);
  const reducedRef = useRef(false);
  /** The finger on a hotspot. */
  const dragRef = useRef<{ pointer: number; spot: string } | null>(null);
  const [shell] = useState(() => createShell(() => propsRef.current, () => setPaused(shell.isPaused())));
  const [redraw] = useState(() => {
    let cpu: boolean | null = null;
    return () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      cpu ??= drawsOnCpu();
      const ctx = canvas.getContext("2d", { willReadFrequently: cpu });
      if (!ctx) return;
      const scale = canvas.width / propsRef.current.stage.w;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      propsRef.current.draw(ctx, shell.clock(), reducedRef.current);
    };
  });

  useLayoutEffect(() => {
    propsRef.current = props;
  });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = query.matches;
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // The one game loop; it rests while the page is hidden.
  useEffect(() => {
    let frame = 0;
    let last: number | null = null;
    let wasPaused = false;
    let lastPausedDraw = 0;
    const loop = (time: number) => {
      shell.frame(last === null ? 0 : (time - last) / 1000);
      last = time;
      const isPaused = shell.isPaused();
      if (!isPaused) {
        wasPaused = false;
        redraw();
      } else if (!wasPaused || time - lastPausedDraw >= 500) {
        wasPaused = true;
        lastPausedDraw = time;
        redraw();
      }
      frame = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      last = null;
      wasPaused = false;
      lastPausedDraw = 0;
      if (document.hidden) shell.interrupt();
      else frame = requestAnimationFrame(loop);
    };
    const turned = window.matchMedia("(orientation: portrait)");
    restart();
    document.addEventListener("visibilitychange", restart);
    window.addEventListener("blur", shell.interrupt);
    turned.addEventListener("change", shell.interrupt);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("blur", shell.interrupt);
      turned.removeEventListener("change", shell.interrupt);
    };
  }, [shell, redraw]);

  // The canvas fills its box at a whole number of device pixels per stage pixel.
  useEffect(() => {
    const box = boxRef.current;
    const screen = screenRef.current;
    const canvas = canvasRef.current;
    if (!box || !screen || !canvas) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const scale = fitScale({ w: box.clientWidth, h: box.clientHeight }, { w: stage.w, h: stage.h }, dpr);
      // At once, not on the next render, so the picture never shows at a wrong size.
      screen.style.width = `${(stage.w * scale) / dpr}px`;
      screen.style.height = `${(stage.h * scale) / dpr}px`;
      setCss(scale / dpr);
      // Setting a canvas's size clears it, even to the same size.
      if (canvas.width === stage.w * scale && canvas.height === stage.h * scale) return;
      canvas.width = stage.w * scale;
      canvas.height = stage.h * scale;
      redraw();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    fit();
    return () => observer.disconnect();
  }, [stage.w, stage.h, redraw]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    mainRef.current?.focus();
    return () => dialog.close();
  }, []);

  // A focused button that left with its step hands focus back to the main button.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open && !dialog.contains(document.activeElement)) mainRef.current?.focus();
  });

  useEffect(() => {
    if (paused) mainRef.current?.focus();
  }, [paused]);

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    if (isText(e.target)) {
      // Typing stays with the field; Esc leaves it, not the game.
      if (e.key !== "Escape") return;
      e.preventDefault();
      mainRef.current?.focus();
      return;
    }
    const { key, code, repeat, ctrlKey, metaKey, altKey } = e;
    const onOtherButton = e.target instanceof HTMLButtonElement && e.target !== mainRef.current;
    if (shell.keyDown({ key, code, repeat, ctrlKey, metaKey, altKey, onOtherButton })) e.preventDefault();
  };

  const onKeyUp = (e: KeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    if (shell.keyUp(e.code)) e.preventDefault();
  };

  const finger = (e: PointerEvent) => `pointer ${e.pointerId}`;

  const onMainDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    shell.press(finger(e));
  };

  const onMainUp = (e: PointerEvent<HTMLButtonElement>) => shell.release(finger(e));

  // Pointers and keys act on the way down; a click is for assistive technology only.
  const byAssistant = (act: () => void) => (e: MouseEvent) => {
    if (e.detail === 0) act();
  };

  const stagePoint = (e: PointerEvent): Point => {
    const corner = canvasRef.current?.getBoundingClientRect();
    return { x: (e.clientX - (corner?.left ?? 0)) / css, y: (e.clientY - (corner?.top ?? 0)) / css };
  };

  const onSpotDown = (e: PointerEvent<HTMLButtonElement>, spot: Hotspot) => {
    if (e.button !== 0 || spot.disabled || dragRef.current) return;
    // Only a drag takes the picture for itself: two thumbs can tap two spots at once.
    if (spot.onDrag || spot.onDrop) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { pointer: e.pointerId, spot: spot.id };
    }
    spot.onPress(stagePoint(e));
  };

  const onSpotMove = (e: PointerEvent<HTMLButtonElement>, spot: Hotspot) => {
    if (dragRef.current?.pointer === e.pointerId && dragRef.current.spot === spot.id) spot.onDrag?.(stagePoint(e));
  };

  const onSpotUp = (e: PointerEvent<HTMLButtonElement>, spot: Hotspot) => {
    if (dragRef.current?.pointer !== e.pointerId || dragRef.current.spot !== spot.id) return;
    dragRef.current = null;
    spot.onDrop?.(e.type === "pointerup" ? stagePoint(e) : null);
  };

  /** Where the last press in the window began. */
  const downOn = useRef<Node | null>(null);
  const auxButton = ({ id, label, pressed, disabled, onPress }: GameAux) => (
    <button
      key={id}
      type="button"
      className={styles.button}
      // Out of sight but in place while paused: were the main button to grow over
      // it, the tap that resumes would end on this one and press it too.
      style={paused ? { visibility: "hidden" } : undefined}
      aria-pressed={pressed}
      aria-disabled={disabled}
      onClick={(e) => {
        // On a phone the click that ends a tap lands on whatever has slid under the finger since.
        const from = downOn.current;
        downOn.current = null;
        if (e.detail > 0 && from && !e.currentTarget.contains(from)) return;
        if (!disabled) onPress();
      }}
    >
      {label}
    </button>
  );

  return (
    <dialog
      ref={dialogRef}
      className={styles.game}
      aria-label={meta.title}
      data-game={meta.id}
      onPointerDownCapture={(e) => {
        downOn.current = e.target as Node;
      }}
      data-step={step}
      data-paused={paused || undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The browser can still close a dialog itself (a second Esc): tell the owner.
      onClose={() => {
        if (!dialogRef.current?.open) onClose();
      }}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onContextMenu={(e) => {
        if (!isText(e.target)) e.preventDefault();
      }}
    >
      <div className={styles.bar}>
        <h2 className={styles.title}>{meta.title}</h2>
        {stamped && <span className={styles.stamp}>{meta.stampBar}</span>}
        {chip !== undefined && <span className={styles.chip}>{chip}</span>}
        <button type="button" className={styles.button} onClick={onClose} aria-label={SHELL_TEXT.close}>
          <PixelIcon name="close" />
        </button>
      </div>

      <div className={styles.body}>
        <div ref={boxRef} className={styles.stage}>
          <div ref={screenRef} className={styles.screen}>
            <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={stageLabel} />
            {!paused &&
              hotspots.map((spot) => {
                const { x, y, w, h } = hotspotBox(spot, stage, css, spot.min);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    className={styles.hotspot}
                    style={{ left: x, top: y, width: w, height: h }}
                    data-spot={spot.id}
                    aria-label={spot.label}
                    aria-pressed={spot.pressed}
                    aria-disabled={spot.disabled}
                    tabIndex={spot.tab === false ? -1 : undefined}
                    // Focus stays on the main button, or Space would press the last spot clicked. A field being typed in lets go of it.
                    onMouseDown={(e) => {
                      if (spot.tab === false || !document.activeElement || !isText(document.activeElement)) e.preventDefault();
                    }}
                    onPointerDown={(e) => onSpotDown(e, spot)}
                    onPointerMove={(e) => onSpotMove(e, spot)}
                    onPointerUp={(e) => onSpotUp(e, spot)}
                    onPointerCancel={(e) => onSpotUp(e, spot)}
                    onLostPointerCapture={(e) => onSpotUp(e, spot)}
                    onClick={byAssistant(() => {
                      if (!spot.disabled) spot.onPress(null);
                    })}
                  >
                    {spot.caption && (
                      <span className={styles.caption} style={spot.captionLift ? { bottom: `${spot.captionLift * 100}%` } : undefined}>
                        {spot.caption}
                      </span>
                    )}
                  </button>
                );
              })}
            {!paused && guide?.at && guide.at !== "main" && (
              <span
                key={guide.step}
                className={guide.at.y * css < ARROW_ROOM ? `${styles.pointer} ${styles.pointerBelow}` : styles.pointer}
                style={{ left: guide.at.x * css, top: guide.at.y * css, width: guide.at.w * css, height: guide.at.h * css }}
              >
                {!guide.at.plain && arrow}
              </span>
            )}
          </div>
          {paused && (
            <p className={styles.paused} role="status">
              {SHELL_TEXT.paused}
            </p>
          )}
        </div>

        <div
          className={styles.panel}
          // After a mouse or finger on a side button, Space and Enter are the main button's again; Tab users stay put.
          onClick={(e) => {
            if (e.detail > 0 && (e.target as Element).closest("button")) mainRef.current?.focus();
          }}
        >
          <div className={styles.info} inert={paused}>
            {guide && (
              <div className={styles.guide} data-guide={guide.step} aria-live="polite">
                <span className={styles.portrait}>{guide.portrait}</span>
                <div>
                  <p>{guide.say}</p>
                  {guide.keys && <p className={styles.guideKeys}>{guide.keys}</p>}
                </div>
              </div>
            )}
            {children}
          </div>

          <div className={styles.controls}>
            <button
              ref={mainRef}
              type="button"
              className={guide?.at === "main" ? `${styles.main} ${styles.pointed}` : styles.main}
              aria-disabled={!paused && main.disabled === true}
              onPointerDown={onMainDown}
              onPointerUp={onMainUp}
              onPointerCancel={onMainUp}
              onLostPointerCapture={onMainUp}
              onClick={byAssistant(shell.click)}
            >
              {guide?.at === "main" && !paused && <span className={`${styles.pointer} ${styles.pointerMain}`}>{arrow}</span>}
              {paused ? SHELL_TEXT.resume : main.label}
            </button>
            {aux.map(auxButton)}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export interface ResultLine {
  id: string;
  ok: boolean;
  text: ReactNode;
}

export interface GameResultProps {
  title: string;
  lines?: readonly ResultLine[];
  /** Under the lines, such as the last try to compare with. */
  note?: ReactNode;
  /** Jai's words. */
  children: ReactNode;
  portrait: ReactNode;
  /** The stamp's words, on the result that meets the goal. */
  earned?: string;
}

/** The result card: a verdict, what was right and wrong, and Jai's one hint. */
export function GameResult({ title, lines = [], note, children, portrait, earned }: GameResultProps) {
  return (
    <div className={styles.card}>
      <h3 className={styles.verdict}>{title}</h3>
      {lines.length > 0 && (
        <ul className={styles.lines}>
          {lines.map(({ id, ok, text }) => (
            <li key={id} className={ok ? styles.ok : styles.bad}>
              <span className={styles.mark} role="img" aria-label={ok ? "ผ่าน" : "ไม่ผ่าน"}>
                <PixelIcon name={ok ? "check" : "close"} />
              </span>
              {text}
            </li>
          ))}
        </ul>
      )}
      {note && <p className={styles.previous}>{note}</p>}
      <div className={styles.hint}>
        <span className={styles.portrait}>{portrait}</span>
        <div>{children}</div>
      </div>
      {earned && <p className={styles.earned}>{earned}</p>}
    </div>
  );
}

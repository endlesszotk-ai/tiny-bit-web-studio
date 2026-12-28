const MAX_CACHE_ENTRIES = 64;
const spriteCache = new Map<string, HTMLCanvasElement>();

export interface GlowCtx {
  fillStyle: string | CanvasGradient | CanvasPattern;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
  getTransform?: () => DOMMatrix;
}

function readScale(ctx: GlowCtx): number {
  if (typeof ctx.getTransform !== "function") return 1;
  const a = Math.abs(ctx.getTransform().a);
  return Number.isFinite(a) && a > 0 ? a : 1;
}

function getGlowSprite(inner: string, outer: string, radiusPx: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${inner}|${outer}|${radiusPx}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const size = radiusPx * 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const off = canvas.getContext("2d");
  if (!off) return null;

  const grad = off.createRadialGradient(radiusPx, radiusPx, 0, radiusPx, radiusPx, radiusPx);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  off.fillStyle = grad;
  off.fillRect(0, 0, size, size);

  if (spriteCache.size >= MAX_CACHE_ENTRIES) spriteCache.clear();
  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Draws a radial glow centred at (x, y) with radius r using the caller's
 * current globalAlpha and globalCompositeOperation without changing them.
 */
export function drawGlow(
  ctx: GlowCtx,
  x: number,
  y: number,
  r: number,
  inner: string,
  outer: string,
): void {
  if (r > 0) {
    const radiusPx = Math.ceil(r * readScale(ctx));
    const sprite = radiusPx > 0 ? getGlowSprite(inner, outer, radiusPx) : null;
    if (sprite) {
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      return;
    }
  }
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

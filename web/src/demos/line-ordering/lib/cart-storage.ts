import type { CartItem, SelectedOptionSnapshot } from "../types/ordering.ts";

/**
 * Keeps the cart on this device so a reload (or LINE reopening the page) does
 * not empty it (UX review 2026-12-07). Nothing personal is stored; amounts in
 * the saved lines are display hints only, the server re-prices every cart.
 */
/** DEMO CHANGE: own key, so the demo cart never mixes with other pages of this site. */
export const CART_STORAGE_KEY = "line-ordering-demo.cart";
const CART_VERSION = 1;
export const CART_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_LINES = 50;

function isInt(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0;
}

function optionOrNull(raw: unknown): SelectedOptionSnapshot | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.groupId !== "string" || typeof o.groupName !== "string" || typeof o.valueId !== "string" || typeof o.label !== "string") return null;
  if (typeof o.priceDeltaSatang !== "number" || !Number.isInteger(o.priceDeltaSatang)) return null;
  return {
    groupId: o.groupId,
    groupName: o.groupName,
    groupNameEn: typeof o.groupNameEn === "string" ? o.groupNameEn : null,
    valueId: o.valueId,
    label: o.label,
    labelEn: typeof o.labelEn === "string" ? o.labelEn : null,
    priceDeltaSatang: o.priceDeltaSatang,
  };
}

function lineOrNull(raw: unknown): CartItem | null {
  if (typeof raw !== "object" || raw === null) return null;
  const l = raw as Record<string, unknown>;
  if (typeof l.id !== "string" || typeof l.productId !== "string" || typeof l.productName !== "string") return null;
  if (!isInt(l.quantity) || l.quantity < 1 || !isInt(l.basePriceSatang) || !isInt(l.unitTotalSatang) || !isInt(l.lineTotalSatang)) return null;
  if (!Array.isArray(l.selectedOptions)) return null;
  const options = l.selectedOptions.map(optionOrNull);
  if (options.some((o) => o === null)) return null;
  return {
    id: l.id,
    productId: l.productId,
    productName: l.productName,
    productNameEn: typeof l.productNameEn === "string" ? l.productNameEn : null,
    productImageUrl: typeof l.productImageUrl === "string" ? l.productImageUrl : "",
    fallbackGradient: typeof l.fallbackGradient === "string" ? l.fallbackGradient : "",
    basePriceSatang: l.basePriceSatang,
    selectedOptions: options as SelectedOptionSnapshot[],
    quantity: l.quantity,
    note: typeof l.note === "string" ? l.note : undefined,
    unitTotalSatang: l.unitTotalSatang,
    lineTotalSatang: l.lineTotalSatang,
  };
}

/** Parses a stored cart; anything unexpected, old or empty gives an empty cart. */
export function parseStoredCart(raw: string | null, now: number = Date.now()): CartItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; savedAt?: unknown; items?: unknown };
    if (parsed.v !== CART_VERSION || typeof parsed.savedAt !== "number" || !Array.isArray(parsed.items)) return [];
    if (now - parsed.savedAt > CART_MAX_AGE_MS || parsed.savedAt > now + 60_000) return [];
    const lines = parsed.items.slice(0, MAX_LINES).map(lineOrNull);
    return lines.every((l) => l !== null) ? (lines as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function serializeCart(items: CartItem[], now: number = Date.now()): string {
  return JSON.stringify({ v: CART_VERSION, savedAt: now, items });
}

export function loadCart(): CartItem[] {
  try {
    return parseStoredCart(window.localStorage.getItem(CART_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** An empty cart removes the entry. Storage that is unavailable is ignored (the cart just stays in memory). */
export function saveCart(items: CartItem[]): void {
  try {
    if (items.length === 0) window.localStorage.removeItem(CART_STORAGE_KEY);
    else window.localStorage.setItem(CART_STORAGE_KEY, serializeCart(items));
  } catch {
    /* ignore */
  }
}

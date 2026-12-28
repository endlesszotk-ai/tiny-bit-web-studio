import type { PublicCatalog } from "../../../line-ordering/lib/catalog/types.ts";

import { addLine, buildLine, POS_MAX_LINES, selectionProblems, type PosCartLine } from "./cart.ts";
import type { PosServiceMode } from "./types.ts";

/**
 * Carts parked at the counter ("พักบิล", docs/POS_SHELL_PLAN.md Q4, BUSINESS_RULES §10.10).
 * Kept in this device's localStorage only: menu items, options, quantity, notes, channel and
 * dine-in/takeaway. Never a phone number, name or member, never sent to the server: a parked
 * cart is not an order, has no queue number, takes no stock and holds no money. When it is
 * opened again the lines are rebuilt from the current menu, and the server prices the order
 * as usual when it is saved.
 */

export const PARKED_CARTS_KEY = "kradok.pos.parked-carts.v1";
export const MAX_PARKED_CARTS = 20;

export type ParkedLine = Omit<PosCartLine, "key">;

export type ParkedCart = {
  id: string;
  /** ISO time it was parked. */
  parked_at: string;
  channel_code: string;
  channel_name: string;
  service_mode: PosServiceMode;
  lines: ParkedLine[];
  /**
   * Idempotency-Key of this bill's last send when that send got no answer (the shop may have
   * saved it). Opening the bill again reuses it, so sending the same bill cannot save a second
   * order. A random id only: no customer, member or payment data is stored.
   */
  pending_key?: string;
  /**
   * Staff user id that sent with `pending_key`, and when the key was made (ISO). The server keeps
   * a used key per staff member for 24 hours only, so the key protects a resend only for the same
   * staff member, within that time (`openParkedBill`). Kept only together with `pending_key`.
   */
  pending_by?: string;
  pending_at?: string;
};

/** An unanswered send kept with a parked bill: its key, who sent it and when the key was made. */
export type ParkedSend = { key: string; by: string; at: string };

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const isString = (v: unknown): v is string => typeof v === "string";
const SEND_KEY = /^[A-Za-z0-9_-]{16,128}$/;
const STAFF_ID = /^[A-Za-z0-9_-]{1,64}$/;
const isTime = (v: unknown): v is string => isString(v) && v.length <= 40 && Number.isFinite(Date.parse(v));
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

function cleanLine(raw: unknown): ParkedLine | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  if (!isString(l.productId) || !isString(l.name) || !isCount(l.unitSatang) || !isCount(l.quantity) || l.quantity < 1) return null;
  if (!Array.isArray(l.optionValueIds) || !l.optionValueIds.every(isString)) return null;
  if (!Array.isArray(l.optionLabels) || !l.optionLabels.every(isString)) return null;
  return {
    productId: l.productId,
    name: l.name.slice(0, 200),
    unitSatang: l.unitSatang,
    quantity: l.quantity,
    optionValueIds: l.optionValueIds,
    optionLabels: l.optionLabels,
    note: isString(l.note) ? l.note.slice(0, 140) : "",
  };
}

function cleanCart(raw: unknown): ParkedCart | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (!isString(c.id) || !isString(c.parked_at) || !isString(c.channel_code) || !isString(c.channel_name)) return null;
  if (c.service_mode !== "DINE_IN" && c.service_mode !== "TAKEAWAY") return null;
  if (!Array.isArray(c.lines)) return null;
  const lines = c.lines.map(cleanLine).filter((l): l is ParkedLine => l !== null).slice(0, POS_MAX_LINES);
  if (lines.length === 0) return null;
  // Only the known fields are kept, so nothing else ever lands in storage.
  const base: ParkedCart = { id: c.id, parked_at: c.parked_at, channel_code: c.channel_code, channel_name: c.channel_name, service_mode: c.service_mode, lines };
  if (!isString(c.pending_key) || !SEND_KEY.test(c.pending_key)) return base;
  return {
    ...base,
    pending_key: c.pending_key,
    ...(isString(c.pending_by) && STAFF_ID.test(c.pending_by) ? { pending_by: c.pending_by } : {}),
    ...(isTime(c.pending_at) ? { pending_at: new Date(c.pending_at).toISOString() } : {}),
  };
}

/** Parked carts on this device, newest first. Broken or unknown entries are skipped. */
export function readParkedCarts(storage: StorageLike | null): ParkedCart[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(PARKED_CARTS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(cleanCart)
      .filter((c): c is ParkedCart => c !== null)
      .sort((a, b) => b.parked_at.localeCompare(a.parked_at))
      .slice(0, MAX_PARKED_CARTS);
  } catch {
    return [];
  }
}

function writeParkedCarts(storage: StorageLike, carts: ParkedCart[]): boolean {
  try {
    storage.setItem(PARKED_CARTS_KEY, JSON.stringify(carts));
    return true;
  } catch {
    return false;
  }
}

export type ParkResult = { ok: true; cart: ParkedCart } | { ok: false; reason: "EMPTY" | "FULL" | "STORAGE" };

/** Park the current cart on this device. */
export function parkCart(
  storage: StorageLike | null,
  input: { id: string; now: Date; channelCode: string; channelName: string; serviceMode: PosServiceMode; lines: PosCartLine[]; pending?: ParkedSend | null },
): ParkResult {
  if (input.lines.length === 0) return { ok: false, reason: "EMPTY" };
  if (!storage) return { ok: false, reason: "STORAGE" };
  const existing = readParkedCarts(storage);
  if (existing.length >= MAX_PARKED_CARTS) return { ok: false, reason: "FULL" };
  const cart = cleanCart({
    id: input.id,
    parked_at: input.now.toISOString(),
    channel_code: input.channelCode,
    channel_name: input.channelName,
    service_mode: input.serviceMode,
    lines: input.lines.map((l) => ({ productId: l.productId, name: l.name, unitSatang: l.unitSatang, quantity: l.quantity, optionValueIds: l.optionValueIds, optionLabels: l.optionLabels, note: l.note })),
    ...(input.pending ? { pending_key: input.pending.key, pending_by: input.pending.by, pending_at: input.pending.at } : {}),
  });
  if (!cart) return { ok: false, reason: "EMPTY" };
  return writeParkedCarts(storage, [cart, ...existing]) ? { ok: true, cart } : { ok: false, reason: "STORAGE" };
}

/** Remove one parked cart (deleted by staff, or opened again). */
export function removeParkedCart(storage: StorageLike | null, id: string): ParkedCart[] {
  if (!storage) return [];
  const rest = readParkedCarts(storage).filter((c) => c.id !== id);
  writeParkedCarts(storage, rest);
  return rest;
}

/**
 * Rebuild a parked cart's lines from the menu as it is now. A line whose product is gone, not
 * orderable, or whose options no longer satisfy the product's rules is left out and counted;
 * prices are the current menu's (still an estimate, the server prices the order).
 */
export function restoreParkedLines(catalog: PublicCatalog, lines: readonly ParkedLine[]): { lines: PosCartLine[]; dropped: number } {
  let restored: PosCartLine[] = [];
  let dropped = 0;
  for (const line of lines) {
    const product = catalog.products.find((p) => p.id === line.productId);
    if (!product || !product.is_orderable) {
      dropped += 1;
      continue;
    }
    const selected: Record<string, string[]> = {};
    for (const group of product.option_groups) {
      const ids = group.values.filter((v) => line.optionValueIds.includes(v.id)).map((v) => v.id);
      if (ids.length > 0) selected[group.id] = ids;
    }
    const known = Object.values(selected).flat().length;
    if (known !== line.optionValueIds.length || Object.keys(selectionProblems(product, selected)).length > 0) {
      dropped += 1;
      continue;
    }
    restored = addLine(restored, buildLine(product, selected, line.note, line.quantity));
  }
  return { lines: restored, dropped };
}

/** Rough total of a parked cart at the prices it was parked with (display only). */
export function parkedEstimate(cart: ParkedCart): number {
  return cart.lines.reduce((sum, l) => sum + l.unitSatang * l.quantity, 0);
}

/** This browser's localStorage, or null where it cannot be used (private mode, blocked). */
export function deviceStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

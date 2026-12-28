// DEMO CHANGE: the real file imports this type from ./handlers (server route code that is not
// part of the demo); the type is copied unchanged into ./types.ts.
import type { SavedCheckoutDetails } from "./types.ts";

/** A delivery address a customer keeps for later orders (F-ADDR). Stored inside customer_checkout_details. */
export type SavedAddress = SavedCheckoutDetails & {
  id: string;
  label: string | null;
  last_used_at: string;
};

export const MAX_SAVED_ADDRESSES = 5;
export const MAX_ADDRESS_LABEL_LENGTH = 30;

function norm(text: string | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** The same place: same address text and the same pin (to ~1 m). */
export function isSameAddress(a: SavedCheckoutDetails, b: SavedCheckoutDetails): boolean {
  const pin = (v: number | null) => (v === null ? "-" : v.toFixed(5));
  return norm(a.address_text) === norm(b.address_text) && pin(a.lat) === pin(b.lat) && pin(a.lng) === pin(b.lng);
}

/**
 * Remembers an address used for an order. The same place only refreshes its details and
 * "last used"; a new place is added, and when the list is full the least recently used
 * address that is not the default is dropped.
 */
export function upsertAddress(
  list: SavedAddress[],
  details: SavedCheckoutDetails,
  defaultId: string | null,
  nowIso: string,
  newId: string,
): SavedAddress[] {
  if (!norm(details.address_text)) return list;
  const existing = list.find((a) => isSameAddress(a, details));
  if (existing) {
    return list.map((a) => (a.id === existing.id ? { ...a, ...details, id: a.id, label: a.label, last_used_at: nowIso } : a));
  }
  let next = list;
  if (next.length >= MAX_SAVED_ADDRESSES) {
    const droppable = next.filter((a) => a.id !== defaultId).sort((x, y) => x.last_used_at.localeCompare(y.last_used_at));
    const drop = droppable[0];
    next = drop ? next.filter((a) => a.id !== drop.id) : next.slice(1);
  }
  return [...next, { ...details, id: newId, label: null, last_used_at: nowIso }];
}

/** Trimmed label, or null to clear; `undefined` when invalid. */
export function parseLabel(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const t = value.trim();
  if (t.length > MAX_ADDRESS_LABEL_LENGTH) return undefined;
  return t || null;
}

export function removeAddress(list: SavedAddress[], defaultId: string | null, id: string): { list: SavedAddress[]; defaultId: string | null } {
  return { list: list.filter((a) => a.id !== id), defaultId: defaultId === id ? null : defaultId };
}

/** The address to pre-fill: the customer's default, else the one used most recently. */
export function pickAddress(list: SavedAddress[], defaultId: string | null): SavedAddress | null {
  return (
    list.find((a) => a.id === defaultId) ??
    list.slice().sort((x, y) => y.last_used_at.localeCompare(x.last_used_at))[0] ??
    null
  );
}

/** Reads the stored JSON defensively; entries that do not look right are ignored. */
export function readStoredAddresses(raw: unknown): SavedAddress[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedAddress[] = [];
  for (const e of raw as Array<Record<string, unknown>>) {
    if (!e || typeof e !== "object") continue;
    if (typeof e.id !== "string" || typeof e.recipient_name !== "string" || typeof e.recipient_phone !== "string") continue;
    out.push({
      id: e.id,
      label: typeof e.label === "string" ? e.label : null,
      recipient_name: e.recipient_name,
      recipient_phone: e.recipient_phone,
      address_text: typeof e.address_text === "string" ? e.address_text : null,
      lat: typeof e.lat === "number" ? e.lat : null,
      lng: typeof e.lng === "number" ? e.lng : null,
      handoff_method: e.handoff_method === "HAND_TO_RECIPIENT" || e.handoff_method === "LEAVE_AT_LOCATION" ? e.handoff_method : null,
      delivery_instructions: typeof e.delivery_instructions === "string" ? e.delivery_instructions : null,
      last_used_at: typeof e.last_used_at === "string" ? e.last_used_at : "1970-01-01T00:00:00.000Z",
    });
  }
  return out.slice(0, MAX_SAVED_ADDRESSES);
}

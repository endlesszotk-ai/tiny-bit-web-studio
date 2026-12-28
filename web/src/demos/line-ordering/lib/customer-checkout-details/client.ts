import type { CheckoutFormState } from "../../types/ordering.ts";
import { demoDelay, demoServer } from "../demo-server/server.ts";

// DEMO CHANGE: the type lives in ./types (the real ./handlers is server code).
import type { SavedCheckoutDetails } from "./types.ts";
import type { SavedAddress } from "./saved-addresses.ts";

export type SavedCheckoutBook = {
  details: SavedCheckoutDetails | null;
  addresses: SavedAddress[];
  defaultAddressId: string | null;
};

/** What this customer saved on earlier orders (latest details and kept addresses), or null (not reachable). */
export async function fetchSavedCheckoutDetails(): Promise<SavedCheckoutBook | null> {
  // DEMO CHANGE: asks the in-browser demo server instead of GET /api/me/checkout-details.
  try {
    await demoDelay();
    const body = demoServer.getCheckoutDetails();
    return { details: body.details ?? null, addresses: body.addresses ?? [], defaultAddressId: body.default_address_id ?? null };
  } catch {
    return null;
  }
}

type AddressBookResult = { addresses: SavedAddress[]; defaultAddressId: string | null } | null;

// DEMO CHANGE: the real version sends PATCH/DELETE /api/me/saved-addresses/:id with fetch;
// here the in-browser demo server applies the same change.
async function changeAddress(id: string, init: { method: "PATCH"; body: string } | { method: "DELETE" }): Promise<AddressBookResult> {
  try {
    await demoDelay();
    const res = init.method === "PATCH" ? demoServer.patchSavedAddress(id, JSON.parse(init.body)) : demoServer.deleteSavedAddress(id);
    if (res.status !== 200) return null;
    const body = res.body;
    return { addresses: body.addresses ?? [], defaultAddressId: body.default_address_id ?? null };
  } catch {
    return null;
  }
}

/** Rename (`label`, blank clears) and/or set/unset the default. Returns the new list, or null on failure. */
export const updateSavedAddress = (id: string, change: { label?: string | null; is_default?: boolean }) =>
  changeAddress(id, { method: "PATCH", body: JSON.stringify(change) });

export const deleteSavedAddress = (id: string) => changeAddress(id, { method: "DELETE" });

/** Best effort: remember what the customer entered so the next order is pre-filled. */
export async function saveCheckoutDetails(details: SavedCheckoutDetails, keepAddress = false): Promise<void> {
  // DEMO CHANGE: kept by the in-browser demo server (memory only) instead of PUT /api/me/checkout-details.
  try {
    await demoDelay();
    demoServer.putCheckoutDetails(details, keepAddress);
  } catch {
    // The order is already placed; saving is a convenience only.
  }
}

/** What to save after an order: a pickup keeps the saved address and pin, a delivery replaces them. */
export function detailsToSave(form: CheckoutFormState, previous: SavedCheckoutDetails | null): SavedCheckoutDetails {
  const base = { recipient_name: form.recipientName.trim(), recipient_phone: form.phone.trim() };
  if (form.fulfillment === "PICKUP") {
    return {
      ...base,
      address_text: previous?.address_text ?? null,
      lat: previous?.lat ?? null,
      lng: previous?.lng ?? null,
      handoff_method: previous?.handoff_method ?? null,
      delivery_instructions: previous?.delivery_instructions ?? null,
    };
  }
  return {
    ...base,
    address_text: form.address.trim() || null,
    lat: form.pin?.lat ?? null,
    lng: form.pin?.lng ?? null,
    handoff_method: form.handoffMethod || null,
    delivery_instructions: form.deliveryInstructions.trim() || null,
  };
}

/** Pre-fills an untouched form from saved details; a form the customer already started is left alone. */
export function applySavedDetails(form: CheckoutFormState, saved: SavedCheckoutDetails, describe: (pin: { lat: number; lng: number }) => string): CheckoutFormState {
  const untouched = !form.recipientName && !form.phone && !form.address && !form.pinInput && !form.deliveryInstructions;
  if (!untouched) return form;
  const pin = saved.lat !== null && saved.lng !== null ? { lat: saved.lat, lng: saved.lng } : null;
  return {
    ...form,
    recipientName: saved.recipient_name,
    phone: saved.recipient_phone,
    address: saved.address_text ?? "",
    pin,
    pinInput: pin ? describe(pin) : "",
    handoffMethod: saved.handoff_method ?? form.handoffMethod,
    deliveryInstructions: saved.delivery_instructions ?? "",
  };
}

/** The customer picked a kept address: replaces the recipient, address, pin, hand-off and note on the form. */
export function applyKeptAddress(form: CheckoutFormState, address: SavedCheckoutDetails, describe: (pin: { lat: number; lng: number }) => string): CheckoutFormState {
  const pin = address.lat !== null && address.lng !== null ? { lat: address.lat, lng: address.lng } : null;
  return {
    ...form,
    recipientName: address.recipient_name,
    phone: address.recipient_phone,
    address: address.address_text ?? "",
    pin,
    pinInput: pin ? describe(pin) : "",
    handoffMethod: address.handoff_method ?? form.handoffMethod,
    deliveryInstructions: address.delivery_instructions ?? "",
  };
}

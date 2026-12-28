// DEMO CHANGE: copied unchanged from the real lib/customer-checkout-details/handlers.ts
// (only the types; the route handlers are server code the demo does not have).
import type { SavedAddress } from "./saved-addresses.ts";

export type SavedCheckoutDetails = {
  recipient_name: string;
  recipient_phone: string;
  address_text: string | null;
  lat: number | null;
  lng: number | null;
  handoff_method: "HAND_TO_RECIPIENT" | "LEAVE_AT_LOCATION" | null;
  delivery_instructions: string | null;
};

/** The customer's kept delivery addresses (F-ADDR): up to 5, one may be the default. */
export type SavedAddressBook = { addresses: SavedAddress[]; default_address_id: string | null };

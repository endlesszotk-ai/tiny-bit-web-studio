import type { CartLineInput } from "../pricing/engine.ts";

/** Customer checkout input for POST /api/checkout/quote (validated). */
export type CheckoutInput = {
  /** PICKUP (F-PICK): the customer collects at the shop; the server fills in the shop address and pin. */
  fulfillment: "DELIVERY" | "PICKUP";
  lines: CartLineInput[];
  promo_code: string | null;
  recipient_name: string;
  recipient_phone: string;
  address_text: string;
  lat: number;
  lng: number;
  handoff_method: "HAND_TO_RECIPIENT" | "LEAVE_AT_LOCATION";
  delivery_instructions: string | null;
};

export type GeoPoint = { lat: number; lng: number };

/** Road/driving distance. Never a straight-line estimate. */
export type DistanceResult =
  | { ok: true; meters: number }
  | { ok: false; reason: "NOT_CONFIGURED" | "UNAVAILABLE" | "NO_ROUTE" };

export type DistanceProvider = (origin: GeoPoint, destination: GeoPoint) => Promise<DistanceResult>;

/** Live external delivery quote (Phase 1: Lalamove quotation only; booking is manual). */
export type ExternalQuoteResult =
  | {
      ok: true;
      fee_satang: number;
      provider_quotation_id: string;
      expires_at: Date;
      service_type: string;
      /** Provider's own route distance, kept to learn its pricing (never used for the fee). */
      provider_distance_meters?: number | null;
      /** Provider's price parts in satang (e.g. base, extraMileage, surcharge, total), same purpose. */
      price_breakdown_satang?: Record<string, number>;
    }
  | { ok: false; reason: "NOT_CONFIGURED" | "UNAVAILABLE" | "UNSUPPORTED" };

export type ExternalQuoteProvider = (input: {
  pickup: GeoPoint & { address: string };
  dropoff: GeoPoint & { address: string; recipient_name: string; recipient_phone: string };
}) => Promise<ExternalQuoteResult>;

export type UnavailableReason =
  | "DELIVERY_NOT_CONFIGURED"
  | "DISTANCE_UNAVAILABLE"
  | "OUT_OF_IN_HOUSE_RANGE"
  | "EXTERNAL_DISABLED"
  | "EXTERNAL_UNAVAILABLE";

export type DeliveryDecision =
  | { kind: "IN_HOUSE"; road_distance_meters: number }
  | {
      kind: "EXTERNAL";
      fee_satang: number;
      provider_quotation_id: string;
      provider_expires_at: Date;
      service_type: string;
      road_distance_meters: number | null;
      provider_distance_meters?: number | null;
      price_breakdown_satang?: Record<string, number>;
    }
  | { kind: "PICKUP"; road_distance_meters: null }
  | { kind: "MANUAL_FEE_REQUIRED"; reason: UnavailableReason; road_distance_meters: number | null };

export type DeliverySettingsSnapshot = {
  in_house_enabled: boolean;
  capacity_available: boolean;
  external_delivery_enabled: boolean;
  store_location: (GeoPoint & { address: string }) | null;
};

import { IN_HOUSE_MAX_ROAD_DISTANCE_METERS } from "../delivery-settings/types.ts";

import type {
  CheckoutInput,
  DeliveryDecision,
  DeliverySettingsSnapshot,
  DistanceProvider,
  ExternalQuoteProvider,
} from "./types.ts";

/**
 * Decide how this checkout can be delivered (BUSINESS_RULES §4, §9.2).
 *
 * 1. Free in-house delivery only when in-house is enabled, the capacity switch
 *    is on, the store is open (checked by the caller), and the ROAD distance is
 *    at most 2 km. An unavailable distance never falls back to straight line.
 * 2. Otherwise an enabled external provider's live quote.
 * 3. Otherwise the shop sets the fee manually (customer confirms later).
 */
export async function decideDelivery(
  input: CheckoutInput,
  settings: DeliverySettingsSnapshot,
  providers: { distance: DistanceProvider; external: ExternalQuoteProvider },
): Promise<DeliveryDecision> {
  const origin = settings.store_location;
  if (!origin || (!settings.in_house_enabled && !settings.external_delivery_enabled)) {
    return { kind: "MANUAL_FEE_REQUIRED", reason: "DELIVERY_NOT_CONFIGURED", road_distance_meters: null };
  }
  const destination = { lat: input.lat, lng: input.lng };

  let roadMeters: number | null = null;
  let distanceFailed = false;
  if (settings.in_house_enabled && settings.capacity_available) {
    const distance = await providers.distance(origin, destination).catch(() => ({ ok: false as const, reason: "UNAVAILABLE" as const }));
    if (distance.ok && Number.isFinite(distance.meters) && distance.meters >= 0) {
      roadMeters = Math.round(distance.meters);
      if (roadMeters <= IN_HOUSE_MAX_ROAD_DISTANCE_METERS) {
        return { kind: "IN_HOUSE", road_distance_meters: roadMeters };
      }
    } else {
      distanceFailed = true;
    }
  }

  if (settings.external_delivery_enabled) {
    const quote = await providers
      .external({
        pickup: origin,
        dropoff: { ...destination, address: input.address_text, recipient_name: input.recipient_name, recipient_phone: input.recipient_phone },
      })
      .catch(() => ({ ok: false as const, reason: "UNAVAILABLE" as const }));
    if (quote.ok && Number.isSafeInteger(quote.fee_satang) && quote.fee_satang >= 0) {
      return {
        kind: "EXTERNAL",
        fee_satang: quote.fee_satang,
        provider_quotation_id: quote.provider_quotation_id,
        provider_expires_at: quote.expires_at,
        service_type: quote.service_type,
        road_distance_meters: roadMeters,
        ...(quote.provider_distance_meters !== undefined ? { provider_distance_meters: quote.provider_distance_meters } : {}),
        ...(quote.price_breakdown_satang !== undefined ? { price_breakdown_satang: quote.price_breakdown_satang } : {}),
      };
    }
    return { kind: "MANUAL_FEE_REQUIRED", reason: "EXTERNAL_UNAVAILABLE", road_distance_meters: roadMeters };
  }

  if (distanceFailed) return { kind: "MANUAL_FEE_REQUIRED", reason: "DISTANCE_UNAVAILABLE", road_distance_meters: null };
  if (roadMeters !== null) return { kind: "MANUAL_FEE_REQUIRED", reason: "OUT_OF_IN_HOUSE_RANGE", road_distance_meters: roadMeters };
  // In-house enabled but capacity off, and external disabled.
  return { kind: "MANUAL_FEE_REQUIRED", reason: "EXTERNAL_DISABLED", road_distance_meters: null };
}

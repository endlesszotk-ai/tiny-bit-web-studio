/** Delivery settings (M5a). The 2 km road-distance rule is fixed, not editable. */

export const IN_HOUSE_MAX_ROAD_DISTANCE_METERS = 2000;

export type StoreLocation = { lat: number; lng: number; address: string };

export type DeliverySettings = {
  in_house_enabled: boolean;
  /** Manual capacity switch (Owner decision 2026-12-01). */
  capacity_available: boolean;
  external_delivery_enabled: boolean;
  store_location: StoreLocation | null;
  in_house_max_distance_meters: number;
  /** delivery_updated_at: version for saving these settings. */
  version: string;
};

export type DeliverySettingsDatabase = {
  load(): Promise<DeliverySettings>;
  save(
    actorId: string,
    input: { in_house_enabled: boolean; external_delivery_enabled: boolean; store_location: StoreLocation | null; expected_updated_at: string },
  ): Promise<{ delivery_updated_at: string }>;
  setCapacity(actorId: string, available: boolean): Promise<{ capacity_available: boolean }>;
};

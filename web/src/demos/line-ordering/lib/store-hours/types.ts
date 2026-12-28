/**
 * Store hours & availability (M4). Times are local wall-clock "HH:MM" in the
 * shop timezone; "24:00" means end of day. Weekday is ISO (1 = Monday).
 */

export type StoreAvailabilityStatus = "OPEN" | "CLOSED" | "PAUSED";

/** Public availability (GET /api/storefront/availability). */
export type StoreAvailability = {
  status: StoreAvailabilityStatus;
  timezone: string;
  /** End of the current window when OPEN. */
  closes_at: string | null;
  /** Next window start (within 14 days) when CLOSED; null when PAUSED or none. */
  next_opens_at: string | null;
  /** Shop pin (lat/lng only, no address) so the delivery map can start at the shop; null when not set. */
  shop_location?: { lat: number; lng: number } | null;
  /** Today's opening window ("HH:MM", shop timezone) from the same schedule that decides OPEN/CLOSED; null when closed all day or unreadable. */
  today_hours?: TodayHours | null;
};

export type TodayHours = { opens_at: string; closes_at: string };

export type WeeklyHours = {
  weekday: number;
  is_closed: boolean;
  opens_at: string | null;
  closes_at: string | null;
};

export type ScheduleException = {
  service_date: string;
  is_closed: boolean;
  opens_at: string | null;
  closes_at: string | null;
  reason: string | null;
  updated_at: string;
};

/** Staff view (GET /api/admin/store-hours). */
export type AdminStoreHours = {
  timezone: string;
  /** store_settings.updated_at: version for saving the weekly schedule. */
  version: string;
  order_acceptance: {
    paused: boolean;
    reason: string | null;
    paused_at: string | null;
  };
  weekly: WeeklyHours[];
  exceptions: ScheduleException[];
  availability: StoreAvailability;
};

export type StoreErrorCode = "FORBIDDEN" | "STALE" | "EXISTS" | "NOT_FOUND" | "INVALID";

export class StoreSaveError extends Error {
  readonly code: StoreErrorCode;
  constructor(code: StoreErrorCode) {
    super(code);
    this.name = "StoreSaveError";
    this.code = code;
  }
}

export type StoreHoursDatabase = {
  getAvailability(): Promise<StoreAvailability>;
  load(): Promise<AdminStoreHours>;
  saveWeekly(actorId: string, input: { timezone: string; weekly: WeeklyHours[]; expected_updated_at: string }): Promise<{ updated_at: string }>;
  saveException(
    actorId: string,
    input: Omit<ScheduleException, "updated_at"> & { expected_updated_at: string | null },
  ): Promise<{ service_date: string; updated_at: string }>;
  deleteException(actorId: string, serviceDate: string, expectedUpdatedAt: string): Promise<void>;
  setOrderAcceptance(actorId: string, paused: boolean, reason: string | null): Promise<{ order_acceptance: string }>;
};

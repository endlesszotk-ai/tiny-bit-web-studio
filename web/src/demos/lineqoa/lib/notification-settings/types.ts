/** LINE notification recipients and the send log, managed by staff. */

/** The same limits as the database functions. */
export const MAX_DISPLAY_NAME_LENGTH = 100;
export const LINE_TARGET_ID = /^[UC][0-9a-f]{32}$/;

export const MAX_SEARCH_LENGTH = 50;
/** Followers may be many customers, so only the newest inactive ones are listed. */
export const INACTIVE_USER_LIMIT = 50;
export const LOG_LIMIT = 50;

export type NotificationErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "EXISTS"
  | "STALE"
  | "STATE"
  | "NOT_CONFIGURED";

export class NotificationError extends Error {
  readonly code: NotificationErrorCode;
  constructor(code: NotificationErrorCode) {
    super(code);
    this.name = "NotificationError";
    this.code = code;
  }
}

export type NotificationEvent =
  | "SLIP_SUBMITTED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_REJECTED"
  | "BOOKING_CANCELLED"
  | "TEST"
  | "VISIT_30_MIN"
  | "VISIT_10_MIN"
  | "VISIT_ENDED";
export type NotificationAudience = "CUSTOMER" | "STAFF";
export type NotificationStatus = "PENDING" | "SENT" | "FAILED" | "SKIPPED";

/** One send log row as shown on its booking. */
export type NotificationNotice = {
  id: string;
  event_type: NotificationEvent;
  audience: NotificationAudience;
  status: NotificationStatus;
  error: string | null;
};

export type NotificationRecipient = {
  id: string;
  display_name: string;
  target_type: "GROUP" | "USER";
  /** The last 4 characters of the LINE ID. The full ID never leaves the server. */
  line_id_hint: string;
  is_active: boolean;
  notify_on_slip_submitted: boolean;
  notify_on_confirmed: boolean;
  /** The optimistic lock. Passed through as text to keep its microseconds. */
  updated_at: string;
};

export type RecipientList = { recipients: NotificationRecipient[]; line_configured: boolean };

export type NewRecipient = { line_target_id: string; display_name: string };

export type RecipientUpdate = {
  is_active: boolean;
  notify_on_slip_submitted: boolean;
  notify_on_confirmed: boolean;
  expected_updated_at: string;
};

export type NotificationLog = NotificationNotice & {
  created_at: string;
  sent_at: string | null;
  booking_code: string | null;
  target_name: string | null;
  can_resend: boolean;
};

export type SendResult = { status: NotificationStatus; error: string | null };

export type NotificationDatabase = {
  /** `search` narrows only the inactive users, by name; empty means all. */
  listRecipients(search: string): Promise<NotificationRecipient[]>;
  addRecipient(actorId: string, recipient: NewRecipient): Promise<string>;
  updateRecipient(actorId: string, recipientId: string, update: RecipientUpdate): Promise<void>;
  /** Returns the id of the queued log row. */
  queueTest(actorId: string, recipientId: string): Promise<string>;
  listLogs(): Promise<NotificationLog[]>;
  resend(actorId: string, logId: string): Promise<void>;
};

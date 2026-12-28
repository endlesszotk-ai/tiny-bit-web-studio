/** The shop's PromptPay account and the private slip bucket, shared by booking and order payments. */

import type { ProofImageType } from "./image.ts";

export type PaymentSettings = {
  promptpay_id: string | null;
  promptpay_account_name: string | null;
  updated_at: string;
};

/** The errors `admin_save_payment_settings` can raise. */
export type PaymentSettingsErrorCode = "FORBIDDEN" | "INVALID" | "STALE" | "CONFLICT";

export class PaymentSettingsError extends Error {
  readonly code: PaymentSettingsErrorCode;
  constructor(code: PaymentSettingsErrorCode) {
    super(code);
    this.name = "PaymentSettingsError";
    this.code = code;
  }
}

/** Server-only (service role) data access for the PromptPay account and slip objects. */
export type PaymentSettingsDatabase = {
  readPaymentSettings(): Promise<PaymentSettings>;
  savePaymentSettings(actorId: string, promptpayId: string | null, accountName: string | null, expectedUpdatedAt: string): Promise<{ updated_at: string }>;
  uploadProofObject(path: string, bytes: Uint8Array, contentType: ProofImageType): Promise<void>;
  removeProofObject(path: string): Promise<void>;
};

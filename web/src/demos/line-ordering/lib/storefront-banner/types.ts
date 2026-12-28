/** Storefront banner (shop info) editable in Admin. A null text means "use the built-in default". */

export const BANNER_LIMITS = { subtitle: 80, description: 300, info: 120 } as const;

export type BannerTexts = {
  subtitle: string | null;
  subtitle_en: string | null;
  description: string | null;
  description_en: string | null;
  info: string | null;
  info_en: string | null;
};

/** What the Admin screen loads: texts, the stored image path and the save version. */
export type AdminBanner = BannerTexts & { image_path: string | null; image_url: string | null; version: string };

/** What the customer storefront receives. */
export type PublicBanner = BannerTexts & { image_url: string | null };

export type BannerSaveInput = BannerTexts & { expected_updated_at: string };

/** Shop details printed on the POS receipt (P2-2). Only the OWNER may save them (enforced in the database). */
export const RECEIPT_LIMITS = { shop_name: 80, address: 200, footer: 120 } as const;

export type ReceiptInfo = { shop_name: string | null; address: string | null; footer: string | null };

export type AdminReceiptInfo = ReceiptInfo & { version: string };

export type ReceiptSaveInput = ReceiptInfo & { expected_updated_at: string };

export type StorefrontBannerDatabase = {
  loadReceipt(): Promise<AdminReceiptInfo>;
  /** OWNER only; a MANAGER gets StoreSaveError FORBIDDEN from the database. */
  saveReceipt(actorId: string, input: ReceiptSaveInput): Promise<{ receipt_updated_at: string }>;
  load(): Promise<AdminBanner>;
  save(actorId: string, input: BannerSaveInput): Promise<{ banner_updated_at: string }>;
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** Audited; returns the previous path so the old file can be deleted. */
  setImagePath(actorId: string, path: string | null): Promise<{ banner_updated_at: string; previous_path: string | null }>;
};

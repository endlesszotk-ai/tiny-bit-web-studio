/**
 * The shop is live only where APP_ENV is exactly "production". Anywhere else, also when it is not
 * set, the app says that it is a test and never shows an account that could take real money: a
 * made-up PromptPay number can belong to a stranger. Server only.
 */
export function isTestMode(appEnv: string | undefined = process.env.APP_ENV): boolean {
  return appEnv?.trim() !== "production";
}

/** Shown instead of the shop's account. The QR holds plain text, not a payment code, so no bank app can pay with it. */
export const TEST_PROMPTPAY = {
  id_display: "ไม่มีเลขพร้อมเพย์ในระบบทดสอบ",
  account_name: "ทดสอบ ห้ามโอนเงินจริง",
  qr_payload: "LINEQOA TEST - DO NOT PAY",
};

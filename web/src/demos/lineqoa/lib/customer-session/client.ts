/**
 * Browser-side customer sign-in (M3). Pure logic with injected dependencies so
 * it is unit-testable; the LIFF SDK is wired in `liff-client.ts`.
 *
 * The browser never decides identity: it only hands the LINE ID token to
 * `POST /api/auth/line/session`, and the server verifies it and sets the
 * session cookie. The ID token and session secret are never stored in
 * localStorage.
 */

import { pick, type Language } from "../i18n/language.ts";

export type LiffLike = {
  init(config: { liffId: string }): Promise<void>;
  isLoggedIn(): boolean;
  login(config?: { redirectUri?: string }): void;
  logout(): void;
  getIDToken(): string | null;
  getLanguage?(): string;
};

export type SignInResult =
  | { status: "signed_in"; displayName: string | null; /** LINE app language (`liff.getLanguage()`), when LIFF was initialised. */ language?: string | null }
  | { status: "redirecting" }
  | { status: "error"; code: string };

export type SignInDeps = {
  liffId: string;
  liff: LiffLike;
  fetchFn: typeof fetch;
  redirectUri: string;
  /** Guards against login redirect loops (one forced re-login per tab session). */
  retryGuard: { has(): boolean; set(): void; clear(): void };
};

type SessionBody = {
  authenticated?: boolean;
  display_name?: string | null;
  error?: { code?: string };
};

async function readBody(response: Response): Promise<SessionBody> {
  try {
    return (await response.json()) as SessionBody;
  } catch {
    return {};
  }
}

/** Token problems that a fresh LINE login can fix. */
const RELOGIN_CODES = new Set([
  "LINE_ID_TOKEN_EXPIRED",
  "LINE_ID_TOKEN_REPLAYED",
  "LINE_ID_TOKEN_INVALID",
  "LINE_ID_TOKEN_EXPIRATION",
]);

export async function ensureCustomerSession(
  deps: SignInDeps,
): Promise<SignInResult> {
  const { liff, fetchFn } = deps;

  // 1. An existing server session needs no new LINE token (and re-posting a
  //    token would be rejected as a replay).
  try {
    const existing = await fetchFn("/api/auth/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (existing.ok) {
      const body = await readBody(existing);
      if (body.authenticated === true) {
        deps.retryGuard.clear();
        return { status: "signed_in", displayName: body.display_name ?? null };
      }
    }
  } catch {
    return { status: "error", code: "NETWORK" };
  }

  // 2. Sign in with LINE.
  try {
    await liff.init({ liffId: deps.liffId });
  } catch {
    return { status: "error", code: "LIFF_INIT_FAILED" };
  }

  if (!liff.isLoggedIn()) {
    liff.login({ redirectUri: deps.redirectUri });
    return { status: "redirecting" };
  }

  const idToken = liff.getIDToken();
  if (!idToken) {
    return { status: "error", code: "NO_ID_TOKEN" };
  }

  let response: Response;
  try {
    response = await fetchFn("/api/auth/line/session", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id_token: idToken }),
    });
  } catch {
    return { status: "error", code: "NETWORK" };
  }

  const body = await readBody(response);
  if (response.ok && body.authenticated === true) {
    deps.retryGuard.clear();
    let language: string | null = null;
    try {
      language = liff.getLanguage?.() ?? null;
    } catch {
      /* the language hint is optional */
    }
    return { status: "signed_in", displayName: body.display_name ?? null, language };
  }

  const code = body.error?.code ?? "SIGN_IN_FAILED";
  if (RELOGIN_CODES.has(code) && !deps.retryGuard.has()) {
    // The cached LINE token is stale or already used: discard it and ask LINE
    // for a fresh one, once.
    deps.retryGuard.set();
    liff.logout();
    liff.login({ redirectUri: deps.redirectUri });
    return { status: "redirecting" };
  }
  return { status: "error", code };
}

export function describeSignInError(code: string, lang: Language = "th"): string {
  switch (code) {
    case "NETWORK":
      return pick(lang, "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่", "Cannot reach the server. Please check your internet connection and try again.");
    case "LIFF_INIT_FAILED":
      return pick(lang, "เปิดระบบเข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาเปิดผ่านแอป LINE แล้วลองใหม่", "LINE sign-in could not start. Please open this page in the LINE app and try again.");
    case "ORIGIN_NOT_ALLOWED":
    case "ORIGIN_MISSING":
      return pick(lang, "ระบบยังไม่อนุญาตให้ใช้งานจากที่อยู่นี้ กรุณาติดต่อร้าน", "This address is not allowed to use the service yet. Please contact the shop.");
    case "LINE_VERIFY_UNAVAILABLE":
      return pick(lang, "ระบบยืนยันตัวตนของ LINE ใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง", "LINE identity check is temporarily unavailable. Please try again.");
    default:
      return pick(lang, "เข้าสู่ระบบด้วย LINE ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "LINE sign-in failed. Please try again.");
  }
}

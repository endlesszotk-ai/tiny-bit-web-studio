import { demoFetch } from "../demo-server/server.ts";

/**
 * Browser-side client for the Admin APIs. The server decides identity,
 * permissions, and validity; this module only shapes requests and responses.
 * Same-origin fetch sends the Origin header the server checks on mutations.
 *
 * DEMO CHANGE: trimmed to what the POS screens use (the session types, the shared request,
 * the staff session and the Thai failure text); the sign-in, MFA and menu-editing calls are
 * left out. Requests go to the in-browser demo server (`demoFetch`) instead of `fetch`.
 */

export type StaffSession = {
  user_id: string;
  role: "OWNER" | "MANAGER" | "STAFF";
  email: string | null;
  permissions: string[];
};

export type ApiFailure = {
  ok: false;
  status: number;
  code: string;
  problems: string[];
};

export type ApiResult<T> = { ok: true; value: T } | ApiFailure;

/** Shared JSON fetch for Admin APIs (exported for other Admin client modules). */
export async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  let response: Response;
  try {
    // DEMO CHANGE: answered by the in-browser demo server, never the network.
    response = await demoFetch(path, {
      ...init,
      cache: "no-store",
      headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
    });
  } catch {
    return { ok: false, status: 0, code: "NETWORK", problems: [] };
  }
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: undefined })
    | { error?: { code?: string; details?: { problems?: string[] } } }
    | null;
  if (!response.ok) {
    const error = (body as { error?: { code?: string; details?: { problems?: string[] } } } | null)?.error;
    return {
      ok: false,
      status: response.status,
      code: error?.code ?? "UNKNOWN",
      problems: Array.isArray(error?.details?.problems) ? error.details.problems : [],
    };
  }
  return { ok: true, value: body as T };
}

export function fetchStaffSession(): Promise<ApiResult<StaffSession>> {
  return request<StaffSession>("/api/admin/session");
}

/** Thai message for a failed Admin API call. */
export function describeAdminFailure(failure: ApiFailure): string {
  switch (failure.code) {
    case "NETWORK":
      return "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่";
    case "UNAUTHENTICATED":
    case "AUTH_FAILED":
      return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
    case "NOT_STAFF":
    case "INACTIVE":
      return "บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานหลังร้าน";
    case "FORBIDDEN":
      return "บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้";
    case "MFA_REQUIRED":
      return "ต้องยืนยันตัวตนสองขั้นตอนก่อน กรุณาเข้าสู่ระบบใหม่";
    case "MFA_CODE_INVALID":
      return "รหัส 6 หลักไม่ถูกต้องหรือหมดอายุ กรุณาลองใหม่";
    case "STALE_UPDATE":
      return "มีผู้อื่นแก้ไขรายการนี้ไปก่อนแล้ว กรุณาโหลดข้อมูลล่าสุดแล้วแก้ไขอีกครั้ง";
    case "ALREADY_EXISTS":
      return "รายการนี้ถูกบันทึกไปแล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "NOT_FOUND":
      return "ไม่พบรายการนี้แล้ว กรุณาโหลดข้อมูลล่าสุด";
    case "INVALID_STATE":
      return "คำขอนี้เปลี่ยนสถานะไปแล้ว (ลูกค้ายืนยัน ยกเลิก หรือหมดเวลา) กรุณาโหลดข้อมูลล่าสุด";
    case "CODE_TAKEN":
      return "มีโค้ดส่วนลดนี้อยู่แล้ว กรุณาใช้โค้ดอื่น";
    case "CATEGORY_NOT_FOUND":
      return "ไม่พบหมวดหมู่ที่เลือก กรุณาโหลดข้อมูลล่าสุด";
    case "IN_USE":
      return "ลบไม่ได้เพราะยังมีเมนูใช้งานอยู่ กรุณาย้ายหรือลบเมนูเหล่านั้นก่อน";
    case "VALIDATION_FAILED":
      return "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบรายการด้านล่าง";
    case "ORIGIN_MISSING":
    case "ORIGIN_NOT_ALLOWED":
      return "คำขอถูกปฏิเสธเพื่อความปลอดภัย กรุณาเปิดหน้านี้จากที่อยู่เว็บของร้าน";
    case "RATE_LIMITED":
      return "ลองหลายครั้งเกินไป กรุณารอประมาณ 10 นาทีแล้วลองใหม่";
    default:
      return "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
  }
}

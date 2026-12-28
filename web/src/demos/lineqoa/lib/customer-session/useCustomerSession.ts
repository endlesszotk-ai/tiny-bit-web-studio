"use client";

/**
 * DEMO CHANGE: Fixed demo customer session replacing LIFF sign-in.
 * Removes the LIFF SDK import so the demo has zero LINE SDK dependency.
 */

import { DEMO_CUSTOMER_NAME } from "../demo-server/server.ts";

export type CustomerSessionState =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "redirecting" }
  | { status: "signed_in"; displayName: string | null; language?: string | null }
  | { status: "error"; code: string };

export function useCustomerSession(_attempt = 0): CustomerSessionState {
  void _attempt;
  return { status: "signed_in", displayName: DEMO_CUSTOMER_NAME, language: "th" };
}

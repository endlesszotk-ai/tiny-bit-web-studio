// DEMO CHANGE: requests go to the in-browser demo server.
import { demoFetch } from "../demo-server/runtime.ts";

/** Has the signed-in customer accepted the current terms? null = could not be read. */
export async function fetchPolicyAcceptance(): Promise<{ policy_version: string; accepted: boolean } | null> {
  try {
    const res = await demoFetch("/api/me/policy-acceptance", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as { policy_version: string; accepted: boolean };
  } catch {
    return null;
  }
}

/** Records the acceptance of the version the customer was shown. */
export async function acceptPolicy(policyVersion: string): Promise<boolean> {
  try {
    const res = await demoFetch("/api/me/policy-acceptance", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ policy_version: policyVersion }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

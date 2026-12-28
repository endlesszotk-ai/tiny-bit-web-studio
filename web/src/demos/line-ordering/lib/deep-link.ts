// Copied as is from Line-direct-order @ 3aad793 web/src/lib/deep-link.ts. See ../SOURCE.md.
/**
 * Rich Menu / LIFF deep links: `?view=orders` opens "My orders", `?view=member` opens the
 * membership page. LIFF may hand the query over wrapped in `liff.state`
 * (e.g. `?liff.state=%3Fview%3Dorders`).
 */
export type DeepLinkView = "orders" | "member";

export function deepLinkView(search: string): DeepLinkView | null {
  const params = new URLSearchParams(search);
  const pick = (value: string | null): DeepLinkView | null => (value === "orders" || value === "member" ? value : null);
  const direct = pick(params.get("view"));
  if (direct) return direct;
  const state = params.get("liff.state");
  if (!state) return null;
  const inner = state.startsWith("?") ? state.slice(1) : state.includes("?") ? state.slice(state.indexOf("?") + 1) : state;
  return pick(new URLSearchParams(inner).get("view"));
}

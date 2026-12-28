/**
 * DEMO CHANGE: the real app builds a Supabase Storage URL from an env value.
 * The demo's menu pictures are files in this site's public folder: seven are the
 * Owner's own Kradok Matcha drink photos, strawberry milk is a drawn sample (SOURCE.md).
 */
export const MENU_IMAGE_BASE = "/demos/line-ordering/menu";

/** Public URL of a menu image, or "" when there is none (the cup icon shows instead). */
export function menuImageUrl(path: string | null | undefined): string {
  if (!path) return "";
  return `${MENU_IMAGE_BASE}/${path}`;
}

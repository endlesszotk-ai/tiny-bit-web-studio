/**
 * Keyboard helpers for the town. Pure, no DOM.
 */

/**
 * The key the town binds to, whatever the keyboard layout. A Latin letter
 * keeps its own letter (AZERTY, Dvorak); any other layout (Thai) falls back to
 * the physical key, so WASD and the action letters still work. Thai Shift+W
 * types `"`, and Shift means dash, so the physical key must win there too.
 */
export function townKey(e: { key: string; code: string }): string {
  if (/^[a-zA-Z]$/.test(e.key)) return e.key.toLowerCase();
  const physical = /^Key([A-Z])$/.exec(e.code);
  if (physical) return physical[1].toLowerCase();
  return e.key.toLowerCase();
}

/** A browser or OS shortcut (Ctrl+A, Cmd+S): the town must leave it alone. */
export function isShortcut(e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
  return e.ctrlKey || e.metaKey || e.altKey;
}

/**
 * Pure focus-trap target selection and DOM helpers for modal dialogs.
 */

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Picks the next focus target for Tab / Shift+Tab inside a modal.
 * Returns null when the container has no focusable elements, or when
 * focus is already strictly inside the container and not at either end
 * (so the browser can handle native order such as radio groups).
 */
export function nextTabTarget<T>(
  items: readonly T[],
  active: T | null,
  shiftKey: boolean,
): { action: "focus"; target: T } | { action: "container" } | { action: "native" } {
  if (items.length === 0) return { action: "container" };
  const index = active === null ? -1 : items.indexOf(active);
  if (index === -1) {
    return { action: "focus", target: shiftKey ? items[items.length - 1] : items[0] };
  }
  if (shiftKey && index === 0) {
    return { action: "focus", target: items[items.length - 1] };
  }
  if (!shiftKey && index === items.length - 1) {
    return { action: "focus", target: items[0] };
  }
  return { action: "native" };
}

function isHiddenElement(el: HTMLElement): boolean {
  if (el.hidden || el.closest("[hidden]") !== null) return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (el.closest("[inert]") !== null) return true;
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return true;
  }
  return false;
}

/** Returns all currently tab-focusable elements inside `container`, in DOM order. */
export function getFocusable(container: HTMLElement): HTMLElement[] {
  const nodes = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  const out: HTMLElement[] = [];
  for (const el of nodes) {
    if (el.hasAttribute("disabled")) continue;
    if (el.tabIndex < 0 || el.getAttribute("tabindex") === "-1") continue;
    if (isHiddenElement(el)) continue;
    out.push(el);
  }
  return out;
}

/**
 * Handles a Tab keydown inside `container`.
 * Returns true if the event was handled (prevented and focus moved).
 */
export function trapTabKey(event: KeyboardEvent, container: HTMLElement | null): boolean {
  if (event.key !== "Tab" || !container) return false;
  const items = getFocusable(container);
  const active =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const decision = nextTabTarget(items, active, event.shiftKey);
  if (decision.action === "native") return false;
  event.preventDefault();
  if (decision.action === "container") {
    container.focus({ preventScroll: true });
  } else {
    decision.target.focus({ preventScroll: true });
  }
  return true;
}

/**
 * True when `container` is the topmost open modal (not covered by a native
 * open `<dialog>` or a later `[aria-modal="true"]` overlay).
 */
export function isTopModal(container: HTMLElement | null): boolean {
  if (!container || typeof document === "undefined") return false;
  if (isHiddenElement(container)) return false;

  const openDialogs = document.querySelectorAll("dialog[open]");
  for (const dlg of openDialogs) {
    if (dlg !== container && !dlg.contains(container) && !container.contains(dlg)) {
      return false;
    }
  }

  const modals = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(
    (el) => !isHiddenElement(el),
  );
  if (modals.length > 0) {
    const top = modals[modals.length - 1];
    if (top !== container && !container.contains(top)) {
      return false;
    }
  }

  return true;
}

/** Captures the currently focused element if it is a meaningful target to restore later. */
export function captureFocus(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return null;
  if (el === document.body || el === document.documentElement) return null;
  return el;
}

/** Restores focus to `el` if it is still connected, visible, enabled, and not inert. */
export function restoreFocus(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  if (el === document.body || el === document.documentElement) return false;
  if (el.hasAttribute("disabled")) return false;
  if (isHiddenElement(el)) return false;
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])';

/**
 * Keeps Tab inside an open sheet. Sheets can be stacked, each with its own listener, so focus that sits somewhere
 * else outside this panel belongs to another sheet and is left alone: the lower sheet must not steal it.
 * Focus on the body means the focused control disappeared, and is brought back.
 */
export function trapTab(event: KeyboardEvent, panel: HTMLElement | null): void {
  if (event.key !== "Tab" || event.defaultPrevented || !panel) return;
  const active = document.activeElement;
  const lost = active === document.body;
  if (!lost && !panel.contains(active)) return;

  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (item) => item.getClientRects().length > 0 && item.getAttribute("tabindex") !== "-1",
  );
  if (items.length === 0) {
    if (!lost) {
      event.preventDefault();
      panel.focus();
    }
    return;
  }

  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (lost || active === first || active === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (lost || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

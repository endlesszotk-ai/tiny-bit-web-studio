/**
 * The quest board is mounted twice on the home page: once in the list view
 * (always in the DOM, hidden while the town shows) and once in the guild
 * window beside the shop. Radio buttons with the same `name` outside a form
 * form one group across the whole document, so two boards sharing one fixed
 * name ("quest-scope") fought over a single checked radio: React put back the
 * hidden board's checked radio after every click, which cleared the one the
 * visitor had just picked (summary changed, circle stayed empty).
 *
 * Each board therefore names its radio group from its own React `useId()`.
 */
export function questScopeGroupName(instanceId: string): string {
  return `quest-scope-${instanceId}`;
}

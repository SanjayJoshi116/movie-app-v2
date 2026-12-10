/**
 * Whether the page is in front of the user. A browser that never reports
 * visibility counts as visible, so callers fall back to always-on behavior.
 */
export function isPageVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

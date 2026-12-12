/** Keys typed into a field, or pressed in a dialog, popover, menu or drawer
 *  open over the page, belong there, not to a page-level shortcut behind it.
 *  Shared by the rate page's keys, the poster grids' keys and the `?` list. */
export function isForeignTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable
    || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
    || target.closest('[role="dialog"], [role="menu"], .ant-popover, .ant-dropdown, .ant-drawer') != null;
}

/** Ctrl, Alt or Meta held: the key belongs to the browser or the system. */
export function hasCommandModifier(e: { ctrlKey: boolean; altKey: boolean; metaKey: boolean }): boolean {
  return e.ctrlKey || e.altKey || e.metaKey;
}

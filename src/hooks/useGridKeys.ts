import { useCallback } from "react";
import type { KeyboardEvent } from "react";
import { useScrollBehavior } from "./useScrollBehavior";
import { hasCommandModifier, isForeignTarget } from "../utils/keyTargets";

/** Keys that move focus between cards. */
const MOVE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

/** Card keys: the focused card's button with this `data-card-action` is clicked. */
const CARD_ACTIONS: Record<string, string> = { w: "watchlist", m: "watched" };

/** The container's child that holds `node` (a grid cell, antd's `Col`). */
function cellOf(container: HTMLElement, node: Element): Element | null {
  let el: Element | null = node;
  while (el && el.parentElement !== container) el = el.parentElement;
  return el;
}

/** Each cell's card link (`.card-link`, the poster or the whole card), in DOM order. */
function cardLinks(container: HTMLElement): { link: HTMLElement; cell: Element }[] {
  const seen = new Set<Element>();
  const out: { link: HTMLElement; cell: Element }[] = [];
  container.querySelectorAll<HTMLElement>(".card-link").forEach((link) => {
    const cell = cellOf(container, link);
    if (!cell || seen.has(cell)) return;
    seen.add(cell);
    out.push({ link, cell });
  });
  return out;
}

/** The card below (`dir` 1) or above (`dir` -1): the nearest row band in that
 *  direction, then the card there closest by horizontal center. */
function verticalNeighbor(links: HTMLElement[], from: number, dir: 1 | -1): number | null {
  const rects = links.map((l) => l.getBoundingClientRect());
  const here = rects[from];
  if (!here) return null;
  const tolerance = Math.max(4, here.height / 2);
  let rowTop: number | null = null;
  for (const r of rects) {
    const ahead = dir === 1 ? r.top > here.top + tolerance : r.top < here.top - tolerance;
    if (ahead && (rowTop == null || (dir === 1 ? r.top < rowTop : r.top > rowTop))) rowTop = r.top;
  }
  if (rowTop == null) return null;
  const center = here.left + here.width / 2;
  let best: number | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (!r || Math.abs(r.top - rowTop) > tolerance) continue;
    const distance = Math.abs(r.left + r.width / 2 - center);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

function targetIndex(links: HTMLElement[], from: number, key: string): number | null {
  const last = links.length - 1;
  switch (key) {
    case "ArrowLeft": return from > 0 ? from - 1 : null;
    case "ArrowRight": return from < last ? from + 1 : null;
    case "Home": return 0;
    case "End": return last;
    case "ArrowDown": return verticalNeighbor(links, from, 1);
    case "ArrowUp": return verticalNeighbor(links, from, -1);
    default: return null;
  }
}

/**
 * Keyboard movement for a poster grid (`keyboard-grids`): pass the returned
 * handler as the grid container's `onKeyDown`. With focus on a card (its link
 * or any of its buttons), the arrows move to a neighboring card's link by
 * position on screen (no column count, so no JS width check), Home/End to the
 * first and last loaded card; `w`/`m` click the card's own
 * `data-card-action` button, so the action and its message are the button's
 * (a card leaves the marker off a button whose action shouldn't have a key,
 * as `MediaCard` does on Unmark watched).
 * Tab order is untouched. Keys in fields, dialogs, drawers and menus, and with
 * Ctrl/Alt/Meta held, are left alone (`keyTargets.ts`).
 */
export function useGridKeys(): (e: KeyboardEvent<HTMLElement>) => void {
  const behavior = useScrollBehavior();
  return useCallback((e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented || hasCommandModifier(e) || isForeignTarget(e.target)) return;
    const container = e.currentTarget;
    const target = e.target;
    // React bubbles events out of portals (a card's dialog); only keys from
    // inside the grid's own DOM count.
    if (!(target instanceof Element) || !container.contains(target)) return;
    const cell = cellOf(container, target);
    if (!cell) return;

    const action = CARD_ACTIONS[e.key];
    if (action) {
      if (e.repeat || e.shiftKey) return;
      const button = cell.querySelector<HTMLButtonElement>(`[data-card-action="${action}"]`);
      if (!button || button.disabled) return;
      e.preventDefault();
      button.click();
      return;
    }

    if (!MOVE_KEYS.has(e.key) || e.shiftKey) return;
    const cards = cardLinks(container);
    const from = cards.findIndex((c) => c.cell === cell);
    if (from < 0) return;
    // Handled even at an edge, so an arrow there doesn't scroll the page instead.
    e.preventDefault();
    const links = cards.map((c) => c.link);
    const to = targetIndex(links, from, e.key);
    const link = to == null || to === from ? undefined : links[to];
    if (!link) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior });
  }, [behavior]);
}

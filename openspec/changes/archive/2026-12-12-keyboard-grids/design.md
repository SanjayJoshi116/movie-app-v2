## Context

Poster grids are antd `Row`/`Col` with responsive spans (`xs`/`sm`/`md`/`lg`), so the number of columns comes from CSS breakpoints; the app forbids JS width checks (`Grid.useBreakpoint`, `window.innerWidth`). Cards open their page through `CardLink` (`.card-link`, a real `<a>`); `MediaCard` (browse, Search, company/keyword pages) has the poster link plus watched, watchlist and "Know more" buttons, already named per title. `LibraryItemCard`'s buttons come from each page and differ. The rate page has its own keys (`1`–`0`, `s`, `u`) through a window listener guarded by a local `isForeignTarget()` (fields, dialogs, menus, popovers, drawers). Programmatic scrolls take `behavior` from `useScrollBehavior()`. Infinite scroll loads the next page when a sentinel enters view.

## Goals / Non-Goals

**Goals:**
- Arrow movement across every poster grid, `w`/`m` on browse cards, a `?` key list.
- Nothing changes for mouse, touch or Tab users, or for screen-reader browse mode.

**Non-Goals:**
- A TV layout or d-pad focus styling (idea 72's later half, only if someone uses a TV).
- `role="grid"` semantics: a full ARIA grid needs cell navigation, roving tabindex and row/column counts; plain links with arrow shortcuts keep today's well-tested link semantics.
- `w`/`m` on library cards, Home strips.

## Decisions

- **Movement by position, not columns.** `useGridKeys(containerRef)` (`src/hooks/useGridKeys.ts`) handles `keydown` on the grid container (bubbling from the focused link or button). It collects the container's `.card-link` elements (the poster links), finds the one whose card holds the event target, and picks the next by `getBoundingClientRect()`: Left/Right by DOM order; Up/Down the nearest card whose top is in the previous/next row band, by horizontal center distance. Reading card positions is not a breakpoint check, so the no-JS-width rule holds. Then `focus({ preventScroll: true })` and `scrollIntoView({ block: "nearest", behavior })` with `useScrollBehavior()`.
- **Which grids.** The hook is applied once in each grid host: `Movies.tsx`, `TVShows.tsx` (which Anime uses), `SearchPage`'s three tab grids, `DiscoverByPage`, `PeoplePage`, `MediaGrid` (library pages) and `MediaCardGrid` (detail, person, collection). A grid whose cards have no `.card-link` is skipped.
- **Card keys through the card's own buttons.** `MediaCard`'s watched and watchlist buttons get `data-card-action="watched"` / `"watchlist"`; `w`/`m` find the focused card's button and `.click()` it, so the action, the explicit add/remove, the Mark as Watched dialog and the toast are exactly the button's. Only cards that carry the markers respond, which limits the keys to browse and search cards. Single-letter keys active only on a focused component satisfy WCAG 2.1.4 (Character Key Shortcuts). The watched button carries the marker only while it would mark (`m` never unmarks: unmarking deletes the watch's date, zone, runtime and platform, and a stray key is easy; found in review).
- **Shared guard.** `isForeignTarget()` moves from `RateQueuePage.tsx` to `src/utils/keyTargets.ts` and is used by the rate page, the grid hook and the `?` listener; modifiers (Ctrl, Alt, Meta) and `e.repeat` for letter keys are ignored.
- **Key list.** A shell-level `keydown` listener opens `KeyboardHelp` (an antd `Modal`, title "Keyboard shortcuts") on `?` (`e.key === "?"`), listing grid keys, card keys and the rate page's keys as a definition list. antd's Modal restores focus to the element that had it on close.
- **Screen readers.** In browse mode the reader consumes arrow keys itself, so nothing conflicts; in focus mode the arrows move between cards, which is the intent. No live announcements: focus moving to a named link is announced by the reader.

## Risks / Trade-offs

- [Arrow keys inside a card's own control] → Card buttons are plain buttons; no card contains a slider or select. The guard skips menus and dropdowns.
- [Up/Down at the loaded edge with more pages to come] → Down on the last row does nothing; scrolling (by the focused card's `scrollIntoView`) already brings the infinite-scroll sentinel into view, so the next page loads and Down works again.
- [Virtualized grids later] → The hook only knows what's in the DOM; a future windowing change would need it to load before moving.
- [`?` with non-US layouts] → `e.key` is the produced character, so any layout that types `?` opens it.

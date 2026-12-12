## 1. Movement

- [x] 1.1 Move `isForeignTarget()` to `src/utils/keyTargets.ts`; the rate page imports it.
- [x] 1.2 `src/hooks/useGridKeys.ts`: container `keydown`, card lookup through `.card-link`, Left/Right by DOM order, Up/Down by row band and horizontal center, Home/End, edges do nothing, guard and modifiers, focus + `scrollIntoView` with `useScrollBehavior()`.
- [x] 1.3 Apply it in `Movies.tsx`, `TVShows.tsx`, `SearchPage` (three tabs), `DiscoverByPage`, `PeoplePage`, `MediaGrid` and `MediaCardGrid`.
- [x] 1.4 Jest (stubbed `getBoundingClientRect` for a 3-column layout): Right at a row end goes to the next row; Down picks the card below; Home/End; edges; a key in an input or a dialog does nothing; Tab order unchanged.

## 2. Card keys and the key list

- [x] 2.1 `MediaCard`: `data-card-action="watched"` / `"watchlist"` on its two buttons; `useGridKeys` handles `w`/`m` (no repeat, no modifiers) by clicking the focused card's button.
- [x] 2.2 `KeyboardHelp` modal in the shell, opened by `?` outside fields, dialogs, drawers and menus; lists grid, card and rate-page keys.
- [x] 2.3 Jest: `w` adds then removes through the card's own path (message text as the button's); `m` opens Mark as Watched for an unwatched title and does nothing on a watched one; nothing without a focused card; `?` opens and Escape closes with focus restored. Add `KeyboardHelp` to `dialogsAxe.test.tsx`.

## 3. Checks and docs

- [x] 3.1 e2e `e2e/keyboard-grids.spec.ts` (desktop project): arrows across the Movies grid, `w` on a focused card adds to the watchlist (mocked write), `?` opens the key list. No unmocked app API call.
- [x] 3.2 `npm run typecheck`, `npm run lint`, the Jest tests of the changed files.
- [x] 3.3 CLAUDE.md (a new poster grid applies `useGridKeys`; card keys go through `data-card-action` buttons, never a second write path; key guards through `keyTargets.ts`), README, features.txt; `ideas.md` 72 notes the grids as built and the TV layout as still open.

## 1. One rating write path (242)

- [x] 1.1 Confirm `WelcomePage.test.tsx` passes with the folded handlers now that the file has a 20 s timeout (the earlier failure was the 5 s default). If it still fails, check `resetMocks` emptying `mockRatings.get` and fix the mock setup.
- [x] 1.2 Add `src/hooks/useRateTitle.ts`: `useRateTitle({ onSaved?, onRemoved? })` → `{ save(target, score, review), remove(target) }`. Label via `mediaLabel`, toasts "Rated {label} {score}/10" / "Removed your rating of {label}" after the await, `getApiError` fallbacks "Failed to save rating." / "Failed to remove rating.", rethrow.
- [x] 1.3 Jest tests for the hook: success toasts, error toast + rethrow, a blank title sent as "Untitled (#id)", `onSaved`/`onRemoved` called only on success.
- [x] 1.4 Switch `WatchlistPage`, `WelcomePage` (`onSaved`/`onRemoved` → `markRated`) and `RatingsPage` (dialog and row Delete) to the hook.
- [x] 1.5 Update `RatingsPage.test.tsx`, `e2e/write-feedback.spec.ts` and `e2e/python/test_ratings.py` to the new texts.

## 2. Shared detail header (212)

- [x] 2.1 Add `useTitleActions(summary, { nudgeCandidates })`: dialog open state, nudge state (opened by `useRateTitle`'s `onSaved` at `NUDGE_MIN_RATING`), explicit add/remove watchlist and watched handlers with the current toasts, `openRating`, `openMarkWatched`.
- [x] 2.2 Add `DetailHeader` (hero, Back via `goBack`, poster or `PosterPlaceholder`, title, action row with `useActionIconColor`, rate button named per type, `DidNotFinishButton`, `extraActions` slot, follow nudge, `children` slot) and its `TitleDialogs` (Rating, Add to List, Mark as Watched).
- [x] 2.3 Move `MovieDetails` onto them: collection link as `extraActions`, overview/facts/descriptions/genres as children.
- [x] 2.4 Move `TVShowDetails` onto them: facts, descriptions and the episode tracker as children; the finish-show offer calls `openMarkWatched`.
- [x] 2.5 Jest: `DetailHeader` renders the same action names and order for a movie and a show; the collection link only when given; mark-watched opens the dialog and unmark doesn't. Keep the existing detail-page tests passing unchanged, apart from toast text.

## 3. Checks

- [x] 3.1 `npm run typecheck`, `npm run lint`, and the Jest tests of the changed files.
- [x] 3.2 See it running: `npm run dev`, open movie 550 and a TV show, compare the header with the previous version (buttons, order, dialogs, nudge after a 9, finish-show offer), then delete the throwaway verify script.
- [x] 3.3 CLAUDE.md: replace the two-copies note under "Detail-page sections" with `DetailHeader`/`useTitleActions`, and add `useRateTitle` as the one rating write path.

## Why

The top half of a detail page (backdrop, Back, poster, title, the watchlist/watched/rate/add-to-list/Didn't finish actions and their three dialogs) is written twice, in `MovieDetails.tsx` (445 lines) and `TVShowDetails.tsx` (625). The two copies agree today only because every change has been made twice. `merge-media-cards` removed the same kind of drift from the cards. The next detail-page features ("Your take", ideas.md 210) would have to be added twice again (ideas.md F4, idea 212).

The rating dialog has the same problem in more places. Five callers wire `RatingModal` to the ratings context by hand: the movie page, the TV page, Watchlist, Welcome and the Ratings page. Their toasts have already drifted: "Rated X 8/10", "Rating saved", "Rating removed", "Removed your rating of X" and "Rating deleted" all report the same two actions (ideas.md F4, idea 242, from BUG_BACKLOG item 67).

## What Changes

- One `DetailHeader` component renders the backdrop, Back, poster, title, action row and the rating, add-to-list and mark-watched dialogs for both detail pages. It takes a movie/TV-neutral summary plus slots for type-specific content: the movie's collection link, the facts row and the descriptions, and the TV page's episode tracker and finish-show offer.
- One `useRateTitle(id, type, label, { onSaved, onRemoved })` hook returns the `onSave`/`onRemove` pair every `RatingModal` caller passes. All five callers use it, so saving and removing a rating report the same way everywhere:
  - saved: "Rated {title} {score}/10"
  - removed: "Removed your rating of {title}"
  - errors through `getApiError` with one fallback each
- The Ratings page's row delete button uses the same remove path, so it reports "Removed your rating of {title}" too.
- No visible change to either detail page besides the toast wording. The buttons, their order, their names ("Rate this movie" / "Rate this show") and the dialogs stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ratings`: saving or removing a rating reports with the same message wherever it was done.
- `title-details`: movie and TV pages offer the same title actions, in the same order.

## Impact

- New `src/components/DetailHeader.tsx` and `src/hooks/useRateTitle.ts`.
- `MovieDetails.tsx` and `TVShowDetails.tsx` shrink to their type-specific parts.
- `WatchlistPage.tsx`, `WelcomePage.tsx` and `RatingsPage.tsx` switch to the hook.
- Jest tests that assert the old toast strings ("Rating saved", "Rating removed", "Rating deleted") and e2e specs that read them are updated.
- No API, backend or dependency change.

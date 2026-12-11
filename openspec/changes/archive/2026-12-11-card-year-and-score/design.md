## Context

`MediaCard` (memoized, flat props from `toMediaSummary`) renders `Card.Meta` with `MarqueeTitle` as the title and a description row: the TMDB score `Tag` on the left; the watched and watchlist icon buttons and a "Details" button on the right. On a phone (`xs: 12`, about 170px per card) that row is already full. `MediaCard` reads the watched and watchlist contexts. The ratings context (`useRatingsContext().get(id, type)`) is loaded on every signed-in page.

## Goals / Non-Goals

**Goals:**
- Year and own score on every `MediaCard`, at every width, with no request.

**Non-Goals:**
- `MediaCardGrid` (detail-page recommendations/similar/credits), `LibraryItemCard`, Home strips and Welcome tiles. Library cards show the user's own titles, which already carry their context. Adding the line there is a later choice, not part of this change.
- A genre or runtime line.

## Decisions

1. **A second meta line under the title, not more items in the action row.** The action row has no room on a phone. The new line is caption-size: the year in secondary text and "You 8" beside it, separated by a gap rather than a "·" (which would read as one string to a screen reader and as template chrome). It always renders, with a non-breaking space when empty, so cards in a row keep equal height. That matters because `MediaGrid`/antd `Col` stretch only the wrapper.
2. **`year` lives in `MediaSummary`, computed once in `toMediaSummary`.** It is the first four characters of the date string when they are digits (`/^\d{4}/`), else `null`. It is never parsed through `Date`: a `yyyy-01-01` date read as UTC midnight would turn into the previous year west of UTC (the `user-local-dates` rule). Being a flat string prop keeps `memo`'s shallow compare valid.
3. **The user's score is read inside `MediaCard`**, like watched and watchlist state, not passed by callers. It reads the ratings context optionally (`useContext(RatingsContext)?.get`), as the Didn't finish shelf is read elsewhere, so a card rendered outside the providers shows no mark instead of throwing. A rating change re-renders the cards through context, as a watchlist change already does. The mark is visible text "You 8" inside a `span` named "Your rating: 8" (`aria-label` with `role="img"`, so the short text isn't read on its own). It takes the theme-scoped `.accent-figure` color, never `RATING_GOLD` inline.

## Risks / Trade-offs

- [Every card gets taller by one caption line] → About 18px per card. This was accepted when the idea was chosen over a hover quick look. The `e2e/responsive.spec.ts` layout checks run in CI.
- [Re-render of a long grid on every rating change] → Same cost as the existing watched/watchlist re-render. A rating is a single user action, not a stream.
- [The `ratings` context isn't provided in some card tests] → The optional read covers them. `MediaCard.test.tsx` provides a ratings value only where it tests the mark.

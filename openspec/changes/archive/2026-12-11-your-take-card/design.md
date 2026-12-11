## Context

`ReviewsSection` (37 lines) takes TMDB reviews and returns `null` when there are none. It is rendered last on both detail pages. The user's rating (`RatingEntry`: `userRating`, `review`, `ratedAt`) is already in the ratings context that both pages read (`getRating`). After `shared-detail-header`, each page holds `useTitleActions`, whose `openRating()` opens the one rating dialog.

## Goals / Non-Goals

**Goals:**
- The user's own rating and review appear on the title they're about, from data already loaded.

**Non-Goals:**
- Editing the review inline on the card. Edit opens the existing dialog, which already handles busy state, failure and removal.
- Showing other app users' reviews. There is no such data.
- Changing the Ratings page.

## Decisions

1. **A slot in `ReviewsSection`, not a new section.** `ReviewsSection({ reviews, yourTake })` renders the header when either exists, and the card first. Both pages pass `yourTake={rating && <YourTakeCard rating={rating} onEdit={actions.openRating} />}`. Placing it here keeps the section order the CLAUDE.md "Detail-page sections" rule fixes (Reviews last), and keeps the user's take next to the other reviews it's comparable with.
2. **The date goes through `formatDateInTz(ratedAt)`, not `formatDateDMY`.** The idea named `formatDateDMY`, but `ratedAt` is a UTC instant. `formatDateDMY` takes its date part as written, which is the UTC day, so a rating made late in the evening west of UTC would show the next day. `formatDateInTz` gives the device's day, as the Ratings page's "Rated …" does (the `user-local-dates` rule).
3. **The card's look follows the TMDB review cards** (`Card size="small"`, the same `ellipsis={{ rows: 4, expandable: true, symbol: "more" }}`). The score shows as a star in the theme-scoped `.accent-figure` class (never `RATING_GOLD` inline, which fails contrast in light mode). It is marked apart from the TMDB cards by its heading "Your take" (an `h5`, under the section's `h4` heading) and a full-width column. The Edit button is named "Edit your rating" so it can't be confused with the header's Rate.

## Risks / Trade-offs

- [The three detail-page Jest tests mock `ReviewsSection` to `null`] → They keep doing so. The card gets its own test, plus one detail-page test that renders the real section.
- [The card repeats the score already on the Rate button] → Intended: the button is an action and the card is the record. The idea accepted this.

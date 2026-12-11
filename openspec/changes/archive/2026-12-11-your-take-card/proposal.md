## Why

A detail page shows the user's own score only as the Rate button's label ("8/10"). The review they wrote appears nowhere on the title it's about: it is visible only on the Ratings page, or by opening the rating dialog. The Reviews section shows strangers' TMDB reviews and not the one the user wrote (ideas.md F4, idea 210).

## What Changes

- The Reviews section of the movie and TV pages starts with a "Your take" card when the user has rated the title. It shows their score, their review (shortened, with "more" like the TMDB reviews), the day they rated it, and an Edit button that opens the same rating dialog as the header's Rate button.
- A rated title without a review shows the score and offers "Add a review" in place of Edit.
- The Reviews section appears when the user has rated the title, even if TMDB has no reviews. With neither, it stays hidden as today.
- An unrated title shows no card. Saving, changing or removing a rating updates the card at once, from the ratings already loaded. No new request.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `title-details`: a detail page shows the user's own rating and review in its Reviews section.

## Impact

- `src/components/ReviewsSection.tsx` gains a `yourTake` slot, and a new `YourTakeCard` component.
- `MovieDetails.tsx` and `TVShowDetails.tsx` pass the user's rating and `openRating` from `useTitleActions`. **Depends on `shared-detail-header`**, which moves the rating dialog's state where the Reviews section can reach it. Apply that change first.
- No API, backend or dependency change.

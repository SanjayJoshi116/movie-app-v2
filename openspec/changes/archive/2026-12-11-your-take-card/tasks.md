## 1. Card

- [x] 1.1 Add `src/components/YourTakeCard.tsx`: "Your take" heading, score with a star in `.accent-figure`, review with the TMDB cards' ellipsis, "Rated {formatDateInTz(ratedAt)}", an "Edit your rating" button (or "Add a review" when the review is blank) calling `onEdit`.
- [x] 1.2 `ReviewsSection` takes an optional `yourTake` node: render the section when it or any review exists, the card first in a full-width column.
- [x] 1.3 Both detail pages pass `yourTake` from `getRating(id, type)` and `actions.openRating` (needs `shared-detail-header`).

## 2. Tests

- [x] 2.1 Jest `YourTakeCard`: score, review, date through `formatDateInTz(ratedAt)` (mocked: the device zone is the Jest process's, and `formatDate.test.ts` covers the zone math), the "Add a review" variant, Edit calls `onEdit`.
- [x] 2.2 Jest `ReviewsSection`: hidden with neither, shown with the card alone, card before the TMDB reviews.
- [x] 2.3 One detail-page Jest test with the real `ReviewsSection`: rated → card shown; saving a new score updates card and Rate button; removing hides it.
- [x] 2.4 One e2e check in `e2e/detail-and-nav.spec.ts` with a mocked rating: the card shows on the movie page and Edit opens the dialog with the stored review. No new API call (the ratings load is in the base mocks).

## 3. Checks

- [x] 3.1 `npm run typecheck`, `npm run lint`, and the Jest tests of the changed files.
- [x] 3.2 See it running in both themes on movie 550 (rated, rated without review, unrated), then delete the throwaway verify script.

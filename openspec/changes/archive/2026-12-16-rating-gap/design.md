## Context

`YourTakeCard({ rating, onEdit })` is rendered by both detail components inside `ReviewsSection`. Each already has `vote_average` from the loaded detail. TMDB sends 0 with `vote_count` 0 for an unvoted title. `rating_habits` in Stats compares with the score stored on the library row, which can be older than the page's.

## Goals / Non-Goals

**Goals:** one line, correct against the numbers on screen.

**Non-Goals:** a distribution or percentile (TMDB publishes neither); a minimum number of votes; showing the gap on cards.

## Decisions

- **Compute from the displayed score.** `scoreGap(userRating, voteAverage, voteCount)` rounds TMDB's score to one decimal first, then subtracts and rounds again, so 9 and 6.8 always read 2.2 and never 2.1999. It returns null when the count or the score isn't above 0.
- **Words, not a colored plus or minus.** "2.2 above TMDB's 6.8" needs no color to read and works in a screen reader and in forced colors. It uses the card's secondary text.
- **The page's live score, not the stored one.** It's the one shown at the top of the same page. Stats may briefly differ until the snapshot refresh, which this same visit triggers.

## Risks / Trade-offs

- [A title with three votes gives a meaningless gap] → the page already shows that same score without a caveat; a hidden threshold would be harder to explain.

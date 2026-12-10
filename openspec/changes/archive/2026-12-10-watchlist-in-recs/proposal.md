## Why

The watchlist is the clearest statement of what a user wants to watch next, and recommendations ignore it twice over (ideas.md 141, parts 2 and 3; part 1 shipped as `taste-seed`): nothing is recommended *from* it, and titles already on it keep taking slots in For You, where the only useful action left on the card is one the user already took.

## What Changes

- A new For You section per recently added watchlist title, "Because {title} is on your watchlist", for up to the 2 most recently added watchlist titles that aren't watched, rated or shelved: one TMDB similar/recommendations call each, like "Because you watched". These sections come after the "Because you watched/rated" sections, so watched and loved titles keep first claim on shared candidates.
- Titles on the watchlist are no longer recommended in any For You or personalized section: excluded when computed, and removed when served, so a title added to the watchlist leaves the stored recommendations at once without a recompute.
- A watchlist change does **not** schedule a recommendation refresh. The serve-time removal covers the visible effect; the watchlist sections catch up at the next refresh (the 12-hour expiry or any watched/rating/shelf change).

## Capabilities

### New Capabilities

### Modified Capabilities
- `recommendation-sections`: watchlist titles seed their own sections and are never recommended.
- `recommendation-refresh`: watchlist changes are explicitly not refresh triggers; served sections drop titles added to the watchlist since the compute.

## Impact

- Backend: `recommendations.py` (`SeedData` loads watchlist keys and the 2 newest eligible entries; `excluded_keys` adds watchlist; watchlist sections in `_compute_for_you`; a serve-time filter in `_recommendations_response` shared with later changes); tests.
- TMDB calls per refresh: +0 to 2, no title-details fetches (the similar call needs no genres), so no budget or fill-cap change.
- Frontend: none (a card whose title is added to the watchlist stays until the next load, as today); e2e unaffected.

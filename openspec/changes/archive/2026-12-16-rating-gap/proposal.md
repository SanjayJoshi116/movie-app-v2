## Why

Stats lists the titles where a user and TMDB disagree most, but the title's own page never says so: "Your take" shows only the user's score, and TMDB's sits far above it (ideas.md 3a, a follow-up of hot takes).

## What Changes

- The "Your take" card adds how the user's score compares with TMDB's, for example "2.2 above TMDB's 6.8", or "Same as TMDB's 8.0".
- Nothing is added when TMDB has no votes for the title.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `title-details`: the user's own take includes the comparison with TMDB's score.

## Impact

- `YourTakeCard.tsx`, its two callers (`MovieDetails.tsx`, `TVShowDetails.tsx`) and a small helper. No request: the detail answer already carries `vote_average` and `vote_count`. No backend change.

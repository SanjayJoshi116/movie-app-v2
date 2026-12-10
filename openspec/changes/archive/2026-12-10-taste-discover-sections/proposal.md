## Why

Three For You ideas are the same move: ask TMDB's `/discover` in the user's own top genre family with one more filter, instead of a generic list or a per-title lookup. Hidden Gems is identical for every user (ideas.md 66); nothing answers "something short tonight" (145); and Stats already shows which decades and languages the user never watches without the recommendations acting on it (146). All three cost a fixed, small number of discover calls per background refresh and no per-title fetch, so they fit the existing compute and the daily title budget untouched.

## What Changes

- **Personal hidden gems (66):** the Hidden Gems section keeps its vote window (7.5+, 50–1,500 votes) but asks each media type in the user's top genre family that type has. An empty answer falls back to the current genre-less query, so the section never disappears for a niche taste. Same section key; label "Hidden gems for you".
- **Under 100 minutes (145):** a new movies-only section, "Under 100 minutes: {family}", from one discover call with a 60–100 minute runtime window in the user's top family that movies have. No series version (no list answer carries episode counts).
- **Blind spots (146):** up to two new sections per refresh, at most one per kind: "Nothing from the {decade} yet" (the most recent decade from the 1960s up to the last full decade with no watched title) and "You haven't watched anything in {language}" (the first of a fixed list of widely produced languages with no watched title). Each is one discover call per media type in the user's top family. Only for accounts with at least 20 watched titles whose year and language are known, and only shown with at least 6 titles.
- Every new section excludes watched, rated and shelved titles and reserves only what it shows, like the rest.
- Live TMDB query-sanity checks for each new query.

## Capabilities

### New Capabilities

### Modified Capabilities
- `recommendation-sections`: hidden gems follow the user's taste; new short-movie and blind-spot sections.
- `tmdb-live-checks`: the new discover queries are checked against live data.

## Impact

- Backend: `recommendations.py` `_compute_for_you` (gems call params, two new section blocks, `BLIND_SPOT_*` constants and a language-name map), `tmdb_client` discover helper taking extra params; tests in `test_rec_sections_b5.py` (or a new `test_taste_discover.py`); `test_tmdb_live.py` checks.
- TMDB calls per refresh: +1 (short movies) and +0 to 4 (blind spots); gems +0 normally, +1 per type only when the scoped answer is empty. Background only, never in a request.
- Frontend: none (sections render generically); e2e unaffected.

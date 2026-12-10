## 1. Backend

- [x] 1.1 `tmdb_client.discover(..., extra=None)`; `_first_family_for(media_type, top_genres)` in `recommendations.py`
- [x] 1.2 Hidden gems: scoped per type with the vote window, genre-less fallback only on an empty answer; label "Hidden gems for you"
- [x] 1.3 Short movies section (`short-movies`, 60–100 min, movies only) after the genre sections
- [x] 1.4 Blind spots: `BLIND_SPOT_MIN_TITLES`/`BLIND_SPOT_MIN_ITEMS`/`BLIND_SPOT_LANGUAGES` + names, decade and language picks from `data.watched`, per-type queries, 6-title floor with reservation only when kept
- [x] 1.5 Tests: gems per-type family and fallback, short movies params and omission, blind-spot gate/picks/floor/labels/keys, failures mark health, no new call when there are no seeds

## 2. Live checks and docs

- [x] 2.1 `test_tmdb_live.py`: gems, short movies, decade and language query-sanity checks through `backend_call`; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb`
- [x] 2.2 README For You sections, ideas.md 66/145/146 status
- [x] 2.3 Run changed backend tests and ruff

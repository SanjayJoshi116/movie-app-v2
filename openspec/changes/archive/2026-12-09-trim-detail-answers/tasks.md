## 1. Trim step in the proxy

- [x] 1.1 Add `DETAIL_CAST_LIMIT = 15`, `DETAIL_BACKDROP_LIMIT = 10` and the exact detail path pattern (`^(movie|tv)/\d+$`) to `tmdb_proxy_views.py`, with a comment naming the components that read each part
- [x] 1.2 Add a `trim_detail(tmdb_path, data)` helper: backdrops to the first 10, posters and logos dropped; `credits.cast` first 15 and `credits.crew` only `job == "Director"`; `aggregate_credits.cast` first 15 and `crew` emptied; a non-dict part or non-list list left as sent; returns a new dict, never mutates TMDB's
- [x] 1.3 Call it in `tmdb_proxy` on a `200` answer for a detail path, before `_cache_set` and the response, so the cached and returned bodies are the same

## 2. Tests

- [x] 2.1 `test_tmdb_proxy.py`: a movie detail answer with 75 cast, crew of several jobs (two directors), 117 backdrops, posters and logos comes back trimmed per the spec, and every other part unchanged
- [x] 2.2 TV detail: 15 cast, no crew, `created_by` unchanged; a second identical request is a cache `HIT` with the same trimmed body and no TMDB call
- [x] 2.3 Untouched cases: `movie/550/credits`, `person/287/images`, `tv/1396/season/1`, a `404`; a `null` `credits` and a non-list `cast` pass through and the request still returns `200`
- [x] 2.4 `test_tmdb_live.py`: the movie and TV detail checks also assert cast ≤ 15, backdrops ≤ 10, no posters/logos, and (movie) every crew member's job is Director; record the measured body sizes in the change notes

## 3. Docs and checks

- [x] 3.1 `CLAUDE.md` detail-page bullet: the proxy trims detail answers (`trim_detail`); a section that shows more cast, crew or images raises the limits there
- [x] 3.2 Run `ruff check backend/`, `makemigrations --check --dry-run` (expect no changes), the backend pytest suite with `DEBUG=True`, and `RUN_LIVE_TMDB=1 pytest -m live_tmdb`

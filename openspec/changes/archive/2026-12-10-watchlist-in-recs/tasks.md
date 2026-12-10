## 1. Backend

- [x] 1.1 `SeedData`: `watchlist_keys`, `watchlist_seeds` (newest 2 eligible, bounded read); `excluded_keys` includes watchlist
- [x] 1.2 Watchlist sections in `_compute_for_you` after "Because you watched/rated", reusing `fetch_similar`, key `watchlist-<type>-<id>`, `media_label` names
- [x] 1.3 `_serve_sections(user, sections)`: one watchlist query on the row's ids, drop matching items and emptied sections; used by both endpoints
- [x] 1.4 Tests: sections and their order, eligibility (rated/watched/shelf skipped), 404 no section and no outage, compute exclusion in both computes, serve-time removal after a later add, followed-people sections untouched, no refresh scheduled by any watchlist write

## 2. Docs

- [x] 2.1 CLAUDE.md recommendation-refresh bullet (watchlist excluded through `excluded_keys` and `_serve_sections`, no trigger), README For You sections, ideas.md 141 status
- [x] 2.2 Run changed backend tests and ruff

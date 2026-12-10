## 1. Backend

- [x] 1.1 `SECTION_RESERVE = 24`; `filter_new` returns head (reserved) + tail (not reserved, ≤24)
- [x] 1.2 Clusters keep `scored[:36]`; `_add_or_merge_section` merges heads then tails, ≤36, returns the shown head
- [x] 1.3 `_serve_sections`: after watchlist/dismissed removal, drop tail items shown in any head or held by an earlier tail
- [x] 1.4 Tests: head reservation unchanged (existing pins pass), tails collected without extra TMDB calls, merge order, serve-time disjointness, removal promotes a tail item, 12-item legacy rows served unchanged

## 2. Frontend

- [x] 2.1 `SectionRow` window of 12 with Show others (named for the section), wrap-around, back to the first window when the page is past the end, off for followed sections
- [x] 2.2 Filters apply to the whole section before the window; dismissal refills from the tail
- [x] 2.3 Jest: rotation and wrap, no button at ≤12, filter across the tail, refill after dismissal

## 3. e2e and docs

- [x] 3.1 TS e2e: a section with 20 items rotates (CI runs it)
- [x] 3.2 CLAUDE.md (reservation sentence in the recommendation bullet), README, ideas.md 142 status
- [x] 3.3 Run typecheck, lint, changed Jest files, changed backend tests, ruff

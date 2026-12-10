## Context

`SeedData` (one per refresh) holds seeds, ratings, watched rows and `excluded_keys` (watched ∪ rated ∪ shelf), the one candidate filter both computes use. "Because you watched" uses `fetch_similar` (`/movie/{id}/similar`, `/tv/{id}/recommendations`, a 404 is no section). The endpoints serve `for_you_json`/`personalized_json` as stored. Watchlist writes trigger nothing today.

## Goals / Non-Goals

**Goals:** watchlist-seeded sections at a fixed call cost; watchlist titles never take a recommendation slot, immediately.

**Non-Goals:** weighting watchlist genres into the taste clusters or genre sections (a watchlist is intent, not experience; it would let an aspirational list override what the user actually watches); removing watchlist titles from "New from" sections (those are news about followed people, where being on the watchlist is useful context).

## Decisions

- **Seeds:** `SeedData.watchlist_seeds`: the newest 2 `WatchlistEntry` rows by `(-added_at, -id)` whose key isn't in `excluded_keys` (read with a small limit, e.g. 50 rows, then filtered in Python, so a long run of rated watchlist titles doesn't scan the table). `SeedData.watchlist_keys` loads only `(media_id, media_type)` for the exclusion.
- **Sections** reuse `fetch_similar` (its 404 handling and health marking included), keyed `watchlist-<type>-<id>`, labelled through `media_label`. Built right after the "Because you watched" loop so reservation favours watched/loved sections.
- **Exclusion at compute:** `excluded_keys |= watchlist_keys`, so both computes skip watchlist titles and fill the slot with the next candidate.
- **Exclusion at serve:** `_serve_sections(user, sections)` in `recommendations.py`, called by `_recommendations_response` on the stored sections: collects the ids in the row, runs one `WatchlistEntry.objects.filter(user=user, media_id__in=ids)` query, drops matching `(id, type)` items, and drops sections left empty. It is the one place later changes (dismissals, rotation) add serve-time rules. The followed-people endpoint doesn't use it.
- **No refresh trigger** for watchlist writes. A refresh costs ~20 TMDB calls; watchlist adds are the most frequent write in the app (every browse grid has the button). Serve-time removal gives the visible effect instantly; the seeds lag until the next refresh, which the 12-hour expiry bounds. The spec states this so a later change doesn't add a signal back by habit.
  - Alternative: signals like `WatchedEntry`. Rejected for the cost above.

## Risks / Trade-offs

- [Watchlist seeds up to 12 hours stale] → accepted; stated in the spec.
- [Serve-time query per answer] → one indexed `IN` query over at most a few hundred ids.
- [A removed watchlist title doesn't come back until the next refresh] → it was excluded at compute; it returns at the next one. Acceptable for a recommendation list.

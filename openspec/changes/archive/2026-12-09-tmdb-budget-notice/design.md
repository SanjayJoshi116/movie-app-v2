## Context

`tmdb_budget.take(user_id, n)` grants background title fetches from a `TmdbTitleBudget` row (`day`, `used`; 1,000 per UTC day). Two spenders: `metadata_backfill` (watched-title genres, language, year; at most `MAX_PER_RUN` per run; triggered from Stats when `entry_needs_metadata` holds for any entry) and the recommendations fill (`SeedData.rows`, one `_fill_media_cache` per refresh, at most `MAX_FILL_PER_RUN` = 200). A short grant is not a failure (`save_recommendations` doesn't treat it as an outage). Stats already walks every watched entry and calls `entry_needs_metadata`. A recommendation answer is served from the stored `UserRecommendationCache` row; computing "how many seeds lack details" at answer time would need the seed list and a cache lookup on every poll.

## Goals / Non-Goals

**Goals:**
- Explain thin Stats charts and a partial For You after a large import, from data already at hand.

**Non-Goals:**
- Changing the budget, the per-run caps or the fetch order.
- A progress bar or ETA (the fill rate depends on visits, not a schedule).
- Showing the note while the budget still has room: the gap then fills on the next visits on its own.

## Decisions

- **Two facts, decided on the page:** the answers carry a count and a `tmdbBudgetSpent` flag; the page shows the note only when both say so. Keeps the rule testable on each side and the answer honest when only one holds.
- **`tmdb_budget.spent_today(user_id)`**: one read, `row.day == today and row.used >= DAILY_TITLE_FETCHES`; no row or an earlier day is "not spent". No lock and no write (read-only, a stale read only delays the note by one visit). Called only when the count is above 0.
- **Stats count = entries where `entry_needs_metadata` holds**, the same predicate that triggers the backfill, so the note and the backfill agree. Settled entries (TMDB 404) don't count.
- **Recommendations count is computed at refresh and stored** (`UserRecommendationCache.details_pending`, `PositiveIntegerField(default=0)`, migration `0038`): seeds whose `SeedData.rows` value is `None` after the fill (never cached and not fetched this run, or a fetch that failed). Stored with the sections in `save_recommendations`' write; a kept row (outage, superseded) keeps its own count with its own sections, so the two always describe the same result. Alternative rejected: computing it per poll (a seed query plus a chunked cache lookup over up to 20,000 titles on every poll).
- **Same count for both endpoints** (one row serves both); the note shows on For You only, once.
- **"Tomorrow" means the next UTC day**, when the budget resets. The note says "more tomorrow" without a time; at most a few hours off in the user's zone, which is acceptable for a soft note.
- **UI:** an antd `Alert` (`type="info"`, `showIcon`) above the charts on Stats and above the sections on For You, text from `FONT_SIZE` tokens, no new colors; announced politely. Titles counted with the locale's number format.

## Risks / Trade-offs

- [The stored count lags until the next refresh] → a refresh follows data changes and stale rows; the note is a hint, not a gauge.
- [The note mixes two spenders' effects (backfill and fill)] → both draw from the one budget the note talks about; the wording doesn't name either.
- [Migration on a large `UserRecommendationCache` table] → one row per user, an added column with a default: fast on PostgreSQL.

## Migration Plan

Deploy runs migration `0038` (adds `details_pending`, default 0). Existing rows read 0 until their next refresh, so no note shows for them before then. Rollback: `migrate userdata 0037` drops the column; the older image doesn't read it.

## Why

The bell only knows people. A user tracking a show through episode progress learns about a new episode or a newly dated season only by opening the show's page (ideas.md 136, which absorbed "follow a show for season news" (50) and the season link of "season and episode pages" (201)). `EpisodeProgress` already lists the shows they care about, and one TMDB show-details answer carries both facts needed: `last_episode_to_air` and `next_episode_to_air`.

## What Changes

- Two new kinds of bell item for shows the user tracks (has episode progress on) and hasn't marked watched:
  - **New episode**: "<Show>: S3E4 is out" when the show's latest aired episode is past the user's progress and aired in the last 30 days. Each newer episode is a new item; only the latest is shown per show.
  - **Season dated**: "<Show>: Season 3 starts dd-mm-yyyy" when TMDB lists the next episode as a season's episode 1, dated today or later.
- Items name episodes by number only, never by title (spoiler rule), and link to the show page opened on that season (`/tv/:id?season=n`).
- The TV page reads `?season=n` (validated through `parseIntParam`); the Episode Guide opens on that season when the show has it, ahead of the progress season. The spoiler shield still applies.
- Show facts are fetched by the notifications poll, one show-details call per uncached show, cached for every user in a new `show_status` cache alias (6 h), at most 20 uncached shows per poll, under the poll's **existing** 15 s budget shared with person credits (the budget pin is unchanged). Failures aren't cached; a 404 is cached as "nothing to report".
- Unread and mark-seen work as for releases: show items have their own keys in the stored seen set (no migration).
- The poll considers the 500 most recently updated tracked shows.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `notifications`: show news items, their fetch cap and shared budget, cache rules, unread keys.
- `spoiler-shield`: the guide opens on a season named in the address before the progress season.

## Impact

- Backend: `notifications_views.py` (show-news items in the poll and mark-seen, shared deadline), a `show_news.py` module (cache-only reads, fetch of `/tv/{id}` through `tmdb_client`, cleaned to the fields used, on `FOLLOWED_POOL`), `_fetch_followed_people_credits` takes an absolute deadline so both fetch sets share one budget, `settings.py` cache alias `show_status` (LocMem with its own `LOCATION` under DEBUG, `DatabaseCache` table `show_status_cache` in prod, made by the existing `createcachetable` step), `backend/conftest.py` clears it; tests and a `test_tmdb_live` shape check for `next_episode_to_air`/`last_episode_to_air` and `seasons[].episode_count`.
- Frontend: `NewReleaseNotification` gains `kind` (`release` | `episode` | `season`), `season`, `episode`; `NotificationBell` renders the new kinds and links; `TVDetailPage`/`TVShowDetails` pass `?season` to `EpisodeGuide`; Jest.
- e2e mocks: notification items gain `kind: "release"`.
- Shares its show cache with the future Up Next hub (13).

## Context

`EpisodeProgress` is one pointer per show: the episode the user is on (Track starts at S1 E1). `show_news.py` fetches `/tv/{id}` per tracked show through a `DeadlineFetcher` into the `show_status` cache for 6 hours, shared by all users, and keeps the name, poster, status, and the last and next episode as `[season, episode, date]`. The bell's poll fetches at most 20 uncached shows within its 15-second budget, on `FOLLOWED_POOL`. `_tracked_shows` picks the 500 most recently updated rows that aren't watched. `ContinueWatchingStrip` reads 12 progress rows and then asks the proxy for six full detail answers, for names and posters only. The sidebar has no room for another entry.

## Goals / Non-Goals

**Goals:** one answer for the page and the strip, computed on the server from facts it already caches.

**Non-Goals:** marking an episode seen from the list; a finish date; notifications (the bell has them); progress per episode; a sidebar entry.

## Decisions

- **`GET /api/up-next/?limit=N`** (1 to 500, default 500, read through a serializer) answers `{ items, pending }`. Each item has the show's id, title, poster, season, episode, `updatedAt`, `status` (`behind`, `stalled`, `caught_up`, `unknown`, `unchecked`), `behind` (a number or null), `next` (`{ season, episode, date }` or null) and `ended`. `pending` counts shows without facts. The strip sends `limit=6`, so a Home visit fetches at most six shows.
- **Status is computed on the server**, where the facts and the device's day (`local_today`) both are. The client only words it.
- **Facts gain `seasons`**: `[[number, episode_count], …]` for regular seasons, cleaned and capped, from the same answer. The cache key goes to `show:v2:` so an old entry is never read as having none.
- **Counting:** in the same season, last minus tracked. Across seasons, what is left of the tracked season, plus the whole seasons between, plus the last episode's number. A missing count gives null ("more episodes aired"). So does an episode number past its season's count: some long shows number on across seasons, so it isn't a position in the season. When the last episode TMDB names is a special (season 0), the position can't be judged, so the show is `unknown`, with the next episode's date if there is one. `unchecked` is only for shows without facts, the ones asking again can help.
- **The tracked episode may not be watched yet** ("Currently on S3 E3"; Track starts at S1 E1), so a show with nothing after it is "On the latest episode", not "Caught up". The wire value stays `caught_up`.
- **A last episode dated after the device's today** is the next one. The facts don't say how many before it share its date (whole-season releases), so nothing of its season is counted: earlier seasons' episodes make the show `behind` without a number, otherwise it is `unknown`.
- **Expired facts are kept 7 days** in a second entry per show (`DeadlineFetcher(keep=…)`) and answer when no newer ones were fetched, as the proxy's saved copies did for the old strip. The bell and mark-seen read them too, so mark-seen still records what the poll showed.
- **A next episode dated today** is worded "airs today", and one dated before today (a cached answer a few hours old) counts as aired: one more behind.
- **Stalled needs both 90-day tests.** Progress age alone would call a show stalled when its new season starts after a year's wait.
- **Deadline:** 10 seconds, at most 20 uncached shows per request, pinned under gunicorn's `--timeout` by a test as the poll is. Its own `up_next` throttle scope (`UserRateThrottle`, 30 a minute).
- **Show selection moves** out of `notifications_views` into `show_news` as `tracked_shows`, so the bell and this page agree. Up Next additionally leaves out shelved shows; whether the bell should is a separate question, left as it is.
- **Page:** one `MediaCardGrid` per group under a `SectionHeader`, with the status in the subtitle. Cards, keyboard grid and naming come with it. The route is `lazyPage`, reached from the strip's "See all"; no sidebar or phone-menu entry. "Check again" re-requests while the current list stays up.
- **Strip:** the same request replaces `getRecentEpisodeProgress` and the six detail requests. A show without facts is named "Untitled (#id)" through `mediaLabel`, as now when its details fail.
- **Cross-tab and clearing the library:** the page and the strip reload on the episode-progress event both already send (`useEpisodeProgressChanged`), keeping the current list up meanwhile.

## Risks / Trade-offs

- [Home waits on TMDB for a cold cache, up to the deadline] → at most six shows run at once, the strip has its own placeholder, and the bell usually warmed the cache already.
- [Mark-seen records show news from cached facts, so a show first fetched by Up Next could be marked seen without having been in the bell] → it needs a poll that had missed that show, and the user has then just seen it listed here as behind.
- [TMDB's season counts include announced episodes] → only whole seasons before the latest aired one are summed, and those are complete.
- [The bell and Up Next share `FOLLOWED_POOL`] → both run under deadlines, and a fetch one starts is cached for the other.

## Context

`WatchlistEntry` stores no dates, runtime or genres. `DeadlineFetcher` fetches and caches facts per id for all users under a caller's deadline, with a kept copy for outages; show news, Up Next and studio news use it. The poll has one 15-second deadline shared by people, shows and studios. The calendar covers 7 days and its followed-people part reads saved data only.

Checked against live TMDB on 2026-12-16:

- A movie with `release_dates` and `watch/providers` was 81 to 98 kB (51 and 100 countries), so it must be trimmed before caching. A show with providers was 28 kB instead of 4 kB.
- Of 30 popular movies from March to September 2026, 29 have a digital date (type 4) in the US, 18 in Germany, 9 in the UK and 6 in India. Cinema dates (types 2 and 3) exist for 20 to 27 of them.
- A country can list several digital dates, and an old film's only one can be a re-release: Fight Club (1999) has 2026-05-12 in the US.
- `episode_run_time` was empty for five of six shows tried; `last_episode_to_air.runtime` was there for all, though a finale can be long.

## Goals / Non-Goals

**Goals:** one TMDB request per title and refresh period, whoever asks; a poll whose time limit doesn't grow.

**Non-Goals:** "now on one of your services" alerts (TMDB has no date for it; `tonight-filters` answers the question as a filter); news about re-releases; cinema releases in the bell; storing dates in the database.

## Decisions

- **Facts are cached per title with every region, and the request names its region.** The cache is shared by all users, so a copy per region would multiply requests. Per movie: title, poster, first release day, runtime, genre ids, and per region the first cinema day, the first digital day and the ids of streaming, free and ad-supported services. Kept 24 hours, with the 7-day fallback copy shows have.
- **An own cache alias** (`title_facts`), with its LocMem location, production table and clear in `backend/conftest.py`: it grows with users' watchlists.
- **Watchlist shows use the show facts**, extended with genres, the latest episode's length and services per region. The key becomes `show:v3:`. Tracked shows then cost 28 kB instead of 4 kB per refresh; a second request per show would cost more.
- **The digital date is the earliest one in the region, and it counts only within two years of the film's first release.** The first rule handles several dates, the second drops re-releases of old films like the example above. A film that really takes longer than two years is missed, which is better than announcing a 1999 film.
- **No digital date in the region falls back to the US one, and the item says so**, as Where to Watch does. Without it, users in some regions would rarely get an item (6 of 30 in India). When the region's own date appears later, that is a new item.
- **Only dates on or after the day the title was added are announced.** Whoever adds a film already out knows it is out, and an import of 500 titles would otherwise fill the bell.
- **The poll fetches the watchlist last**, in what is left of the same deadline: at most 10 uncached titles per poll, among 200 (pinned first, then newest), leaving out watched and muted ones. Mark-seen reads the cache only, through the same selection.
- **The region travels as a query parameter** of the poll and mark-seen, checked as two capital letters; a missing one means the US. A digital item's second key slot is `movie:digital:<region>`, so it can't collide with a release's `(id, "movie")`. A season item reuses the tracked shows' key, so a show that is both gives one item and stays seen.
- **`GET /api/watchlist/upcoming/?from&to&region` fetches, unlike the followed one.** Nothing else is sure to have filled the cache: up to 20 uncached titles within 10 seconds, at most 500 titles considered, and `unchecked` says how many had no facts yet. Own throttle scope.
- **The calendar shows a movie's cinema or digital day and a show's next episode**, by number only. The label says which one it is.

## Risks / Trade-offs

- [A large watchlist takes several polls to learn] → 10 per poll, pinned and newest first; titles without facts are simply not news yet.
- [With 7 days, the calendar switch often adds nothing] → the page says so when the switch is on and nothing matched; the bell is the half that matters.
- [TMDB's digital dates are incomplete] → the US fallback with its label; no item is better than a guessed one.
- [The larger show request slows a cold poll] → the per-poll count and the deadline are unchanged.
- [Changing a region re-announces] → at most the titles from the last 30 days, and rarely done.

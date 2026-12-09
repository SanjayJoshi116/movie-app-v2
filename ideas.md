# Ideas

Feature directions from four explore rounds (2026-10-19, ideas 1–39, ordered by priority in tiers), one brainstorm per module (2026-11-24, ideas 40–76, not yet ranked against the tiers), a B1 deep dive and second pass (2026-11-24 and 2026-12-03, ideas 77–104; reviewed 2026-12-07 and merged with 40–42 into one B1 section, all built by 0.36.0 and now under Done), a B2 deep dive (2026-12-03, ideas 105–116; reviewed 2026-12-07 and merged with 43–45 into one B2 section, all built in 0.37.0 and now under Done), a B3 deep dive (2026-12-03, ideas 117–127; reviewed 2026-12-07 and merged with 46–48 into one B3 section), a B4 deep dive (2026-12-03, ideas 128–139; reviewed 2026-12-07 and merged with 49–51 into one B4 section), a B5 deep dive (2026-12-03, ideas 140–152; reviewed 2026-12-07 and merged with 52–54 into one B5 section), a B6 deep dive (2026-12-03, ideas 153–162; reviewed 2026-12-07 and merged with 55–57 into one B6 section), a B7 deep dive (2026-12-03, ideas 163–173; reviewed 2026-12-07 and merged with 58 and 60 into one B7 section), an F1 deep dive (2026-12-03, ideas 174–185; reviewed 2026-12-07 and merged with 61 into one F1 section), an F2 deep dive (2026-12-03, ideas 186–196; reviewed 2026-12-07 and merged with 63–64 into one F2 section), an F3 deep dive (2026-12-03, ideas 197–207, P1–P3), an F4 deep dive (2026-12-03, ideas 208–218, P1–P3), an F5 deep dive (2026-12-03, ideas 219–229, P1–P3) and an I1 deep dive (2026-12-03, ideas 230–241, P1–P3), with duplicates merged, plus two follow-ups from the 0.36.0 review (2026-12-09, ideas 242–243). Each needs an OpenSpec change before work starts; a proposed item names its change.

Priority weighs value against effort and fit with the current architecture, and puts foundations ahead of the ideas that depend on them. Effort: S (small), M (medium), L (large).

## Current limits these ideas work around

How the app works today, where an idea depends on it. Each fact names the ideas it affects; drop a fact once no open idea depends on it.

- `WatchedEntry`, `RatingEntry` and `WatchlistEntry` are one row per title (`unique_together(user, media_id, media_type)`), so no rewatches. → 20, 21
- `UserListItem` has no position: lists are unordered. → 16
- `EpisodeProgress` is one pointer per show, with no air-date awareness. → 13, 136
- No relationships between users; "follow" means TMDB people only. → 49, parked ideas
- `src/api/tmdb.ts` sends no `language` param: all TMDB data is English. → 18
- Movie details already append `release_dates`, so digital release dates are fetched. → 10
- Stats already counts watch platforms (`stats_views.py`). → 12
- No service worker, no scheduler in the Docker stack, no LLM, no live deployment yet. → 27 (and 28, 29), 30, 31, 76

---

## Tier 1: quick wins

Small, self-contained, and they fit the existing patterns.

- **1a. Hide the score on hidden episode rows** (S, follow-up of 1, BUG_BACKLOG item 47). A standout rating (9.9 among 8.x) can mark the big episode. Runtime and air date are weaker hints; keep them. Changes the `spoiler-shield` spec.
- **1b. Shield specials** (S, follow-up of 1, BUG_BACKLOG item 47). A post-finale special's title and overview can spoil the ending, but specials have no place in the progress order. Options: hide all specials while the shield is on, or only those that aired after the tracked episode. Changes the `spoiler-shield` spec.
- **3a. Rating gap on the detail page** (S, follow-up of 3). The hot-takes gap per title: "you 9 · TMDB 6.8". TMDB gives only `vote_average` and `vote_count`, no score distribution, so a "where you fall among voters" strip isn't possible.

4. **On this day** (S). "One year ago today you watched Dune, rated 9." Home strip; day from `entry_day`, so zone-correct.
5. **Paste a link** (S). An IMDb / Letterboxd / JustWatch URL pasted into search resolves through TMDB `/find/{imdb_id}?external_source=imdb_id` and opens the detail page.
6. **Provenance and notes** (S). Record where a watchlist add came from (rec section, person page, search) plus an optional one-line note, and allow the same note on a list item ("watch with dad", "the director's cut"). Answers "why is this on my list?" two years later.
7. **"Why you'll like it" lines** (S–M). One templated sentence per recommendation card from existing cluster data ("shares director and tone with 3 titles you rated 9"). No LLM.
8. **Completion tracking** (S–M). "7 of 10 Nolan films seen" on person pages (from cached `person_credits`) and "23/33 seen" for franchises (`belongs_to_collection`, release vs chronological order).

## Tier 2: foundation and high-value features

9. **"My services" setting** (S, foundation). The streaming services you pay for, stored per account. Unlocks items 10, 11 and 12.
10. **Availability alerts and release radar** (M). One feature for "can I watch it yet?":
    - unreleased watchlist titles with countdowns;
    - "hits digital in your region on <date>" from `release_dates` type 4;
    - a watchlist title just landed on one of your services.
    
    Goes through the notifications poll and its budgets.
11. **Smart lists and "Tonight"** (M). Saved rules instead of picked items ("unwatched, < 100 min, TMDB ≥ 7.5, on my services"), stored as query JSON. "Tonight" is a preset of the same engine: minutes available + mood → 3 picks from your watchlist, with a "surprise me" random pick.
12. **Subscription rotation planner** (M). Per service: watches in the last 90 days vs watchlist titles available there → keep / pause / "binge next month, then cancel". Novel: no similar app does it.
13. **"Up Next" TV hub with binge planner** (M). In-progress shows grouped as Behind (aired episodes waiting), Caught up (next air date from `next_episode_to_air`) and Stalled (90 days without progress: "still watching?"), plus "4 seasons left = 14 h, finish on 03-11". One TMDB show detail per tracked show, so it falls under the budget and deadline rules.
14. **Imports from other services** (M). One importer family on the paced lookup and `bulk_import`:
    - Letterboxd and IMDb exports (title + year → TMDB id);
    - Netflix `ViewingActivity.csv` (title + date only; episode rows grouped into the show).
    
    Fuzzy matches get a review step before the write. Best way to bring in new users.
15. **Fix my library** (M). One page for:
    - rows without a poster (paced re-lookup through `lookupImportPosters`);
    - watches without runtime (Hours Watched undercounts);
    - zone-less old watches: stamp them with a zone the user picks (their home zone), so a trip abroad stops moving their days in Stats, which the device-zone fallback does today;
    - shows on Watched with progress mid-season.
16. **Ranked and tier lists** (M). A `position` field with drag to reorder, plus a tier-list layout (S/A/B/C/D rows) for any list.
17. **Undo instead of confirm** (S–M). "Removed from watchlist · Undo" replaces the `ConfirmIconButton` popconfirm. Rules to keep:
    - success shows only after `await`;
    - the per-item inflight slot covers the undo write (the inverse queues in the same slot, so the order rules hold);
    - undoing a removal puts the row back as it was (a watch's date, zone, runtime and platform; a rating's review and time). The single add stamps "now", so the undo goes through the bulk endpoint, which keeps them.
18. **Localized TMDB data** (M). A language preference next to region: titles, overviews and posters through `language` + `include_image_language`. Proxy cache keys already include params. UI text stays English.
19. **Stats additions** (S–M):
    - a taste timeline (genre share per year as a stream chart);
    - challenges (one per decade, 20 countries, 50 in a year);
    - rhythms from `entry_local`: busiest weekday and hour, longest daily streak, binge weekends (3+ titles), average gap between watches;
    - period comparison: "this year vs last year" on each card (titles, hours, average rating, top genre), from the same queries with a date range.

## Tier 3: big bets

Large, or they need new infrastructure first.

20. **Diary and rewatches** (L). Split "seen" (set) from viewing events (1..n per title: time, zone, rating, company, place, mood). Unlocks "watched 4×", rating history and a personal diary calendar. Touches `WatchedContext`, imports, backups, Stats and recommendation seeding.
21. **Year in Review ("Wrapped")** (M, better after 20 and 23). A story-style sequence: longest binge, genre of the year, most-watched director, hot takes.
22. **"Faces you keep seeing"** (M–L). Recurring cast and crew across watched titles you don't follow ("14 films with Brian Cox. Follow?"). Credits come from a paced backfill under a `tmdb_budget` grant, never in the request.
23. **Image share renderer** (M, foundation). One renderer for lists, a rating with review, hot takes, tier lists and Wrapped. Check TMDB image CORS first: without it a client canvas is tainted.
24. **Per-user secret URL tokens** (M, foundation). Create, rotate, revoke, redact in the nginx `redacted` log format, own throttle scope. Unlocks 25 and 26.
25. **Subscribable calendar feed** (M, needs 24). `webcal://` feed of followed people's releases and watchlist titles, replacing the one-shot `.ics`.
26. **Plex/Jellyfin scrobble** (M, needs 24). Per-user webhook: finished playback marks the title watched (runtime, platform "Plex").
27. **Scheduler in the Docker stack** (M, foundation). Unlocks 28, guest cleanup (29) and push-style alerts.
28. **Weekly email digest** (M, needs 24 and 27). New from followed people, availability alerts, your week in watching. Opt-in with an unsubscribe token link.
29. **Guest demo mode** (M–L, needs 27, once deployed). "Try it" creates a seeded 24-hour account. Own throttle scope, a cap on live guests, no email or TMDB connect.
30. **Vibe search (LLM)** (M). "The movie where a guy grows potatoes on Mars": Claude maps the query to TMDB discover params or candidates, each verified against TMDB. Key in `.env`, own throttle scope, budget and off switch.
31. **PWA with offline library and share target** (M–L). Service worker plus a cached library. A manifest `share_target` adds links shared from other apps to the watchlist. Watch the CSP (`worker-src`), nginx cache rules and auth. A first step without the service worker: queue writes made offline and replay them when back online, under `sessionGuard` so they can't land in another account.

## Tier 4: nice to have

32. **Watchlist triage** (S–M). One poster at a time (keep / drop / mark seen), headed by "your watchlist = 312 h". A trailer mode turns it into a vertical swipe feed of trailers from the watchlist and recommendations.
33. **Pairwise bracket** (M). "Which did you like more?" builds an Elo ranking and suggests rating changes where picks contradict scores.
34. **Compare view** (S–M). Two or three titles side by side: runtime, scores, your services, taste overlap.
35. **Episode ratings with a season heat grid** (M).
36. **Command palette, Ctrl+K** (M). Jump to a page or title, or run actions ("mark watched: Dune").
37. **Ambient theming** (M). Detail gradient from the poster's dominant color, within the no-color-literal and contrast-floor rules.
38. **Play** (S–M). A backdrop quiz from your own watched titles, and a six-degrees cast path (watch the TMDB budget).
39. **Ops page, owner only** (M). Proxy cache hit rate (and since 0.37.0, saved copies served as `STALE` and circuit-breaker pauses), `tmdb_budget` use, refresh backoffs, notification budget overruns. Needs a staff-only gate.

## Modules

The 13 modules that idea rounds are grouped by (the same split as the review sweep at the end). B1–B6 files are in `backend/userdata/`.

| # | Module | Paths |
|---|---|---|
| B1 | Auth & account | `auth_views.py`, `serializers.py`, `secret_fields.py`, `tmdb_views.py` |
| B2 | TMDB access | `tmdb_proxy_views.py`, `tmdb_client.py`, `tmdb_budget.py`, `timezones.py`, `logging.py` |
| B3 | Library CRUD | `watchlist_views.py`, `watched_views.py`, `ratings_views.py`, `lists_views.py`, `bulk_import.py`, `pagination.py`, `views.py`, `urls.py`, `health_views.py` |
| B4 | Social & notifications | `social_views.py`, `notifications_views.py` |
| B5 | Recommendations & stats | `recommendations.py`, `metadata_backfill.py`, `genre_families.py`, `stats_views.py`, `signals.py` |
| B6 | Data layer | `models.py`, `migrations/`, `management/` |
| B7 | Config & startup | `backend/cinedb/`, `backend/start.py`, `backend/warmup.py`, `backend/docker-entrypoint.sh` |
| F1 | API, auth & session | `src/api`, `src/context` |
| F2 | Hooks & utils | `src/hooks`, `src/utils` |
| F3 | Pages | `src/pages` |
| F4 | Components | `src/components` |
| F5 | Shell & theme | `src/App.tsx`, `src/index.tsx`, `src/*.css`, `src/constants`, `src/theme`, `src/types` |
| I1 | Deploy & CI | `nginx.conf`, `Dockerfile.frontend`, `backend/Dockerfile`, `docker-compose.yml`, `.github/workflows`, `scripts` |

## Module ideas (2026-11-24)

One brainstorm per module (table above), each idea built on something that module already has. Ideas 1–39 and the parked ones are left out. Not yet prioritized against the tiers. ★ = top picks. The top five by value for effort were 49, 43, 52, 66 and 61 (52 was dropped in review; 43 was built in 0.37.0). B1 to B7, F1 and F2 have no entry here: their ideas (42, 43, 47, 48, 49, 55, 57, 58, 61, 63 and 64 kept; 40, 41, 44, 45, 46, 51 to 54, 56 and 60 dropped; 50 merged into 136) are all in their deep-dive sections below (B1's and B2's, all built, now under Done). Numbers of ideas merged into others (59, 62, 65, 69, 71, 80, 91, 93) are retired, not reused; see "Merged during cleanup". So are the numbers of ideas dropped in a review; see "Dropped after review".

### F3 Pages
66. ★ **Hidden gems page** (S). Low popularity, high score, a vote floor, filtered to your top genres and to titles you haven't seen. Also covers the "gaps" idea once listed under 19.
67. **Career arc on person pages** (S–M). Credit ratings over the years as a chart, the titles you've seen marked.
68. **Search your own reviews and notes** (S–M). Full-text search over what you've written.

### F4 Components
70. **Quick look** (S–M). Long-press or hover a card for your history with the title, its scores and runtime, without navigating.

### F5 Shell & theme
72. ★ **TV mode** (M). Large type, focus rings and d-pad navigation for a smart-TV browser. Built on keyboard-driven poster grids that help on desktop too: arrow keys across a grid, `w` adds to the watchlist, `m` marks watched (single keys, unlike the Ctrl+K palette, 36).
73. **Black (OLED) and high-contrast themes** (S). A third and fourth token set beside light and dark; `themeContrast.test.ts` extends to them.

### I1 Deploy & CI
74. **Visual regression in CI** (M). Playwright `toHaveScreenshot` for key pages in both themes.
75. **Bundle-size budget** (S). CI fails when the main chunk grows past a set limit.
76. **Postgres backup service** (M). Scheduled `pg_dump` in compose plus a CI restore drill, before any real deploy.

## B3 Library CRUD: deep dive (2026-12-03, reviewed 2026-12-07)

All B3 ideas in one list: the module brainstorm (46–48) and the deep dive (117–127), each checked against the code on 2026-12-07. Seven stay, one was merged into 6, and six were dropped (see "Dropped after review"). Library ideas already elsewhere (6 notes, 11 smart lists, 15 fix my library, 16 ranked lists, 17 undo, 20 rewatches, 56 activity log, 61 live tab sync) are not repeated. Grounded in what B3 already has: one row per title per collection (`unique_together`), a title/poster/score snapshot stored at add time, create-only `bulk_import()`, `library_limits`, per-item inflight slots and `runExclusive` clears, and the in-request TMDB rating sync. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
122. **Snapshot refresh** (S, then S–M). Title, poster and `vote_average` are frozen at add time, and the watchlist sorts by that score ("TMDB Rating ↓"). A title added before release keeps score 0 and often no poster for good. Step 1: when a detail page loads a title that is in the library, and the stored poster or score differs, patch the stored row (the watchlist entry already accepts a `PATCH`; watched rows and list items need the same). No extra TMDB call, no budget. Step 2, only if step 1 leaves too much stale: a paced background refresh of rows older than 60 days under a `tmdb_budget` grant, reusing `TMDBMediaCache` where it's fresh.
123. **List tools** (S). Duplicate a list, merge two lists, and "save these results as a list" from a filtered library view (Watched rated 9+, the unwatched watchlist). All through `bulkAddListItems`, no new storage; the 200-list and 2,000-item limits answer through the bulk result's `overLimit`, which the UI must show.

### P2
118. **Multi-select bulk actions** (M). Watched, Watchlist and list pages act one card at a time, and the only bulk writes are add and clear-all, so tidying up after an import is one click per title. A select mode (checkbox on `LibraryItemCard`, shift-click ranges) with "add to list", "mark watched" and "remove", backed by a bulk remove endpoint per collection that runs under `runExclusive` like a clear and causes one recommendations refresh, not one per row.
120. **Push my ratings to TMDB** (S–M). Rating sync runs only on a write, so ratings made before connecting TMDB, or while the connection was broken (81), never reach it. After connect or reconnect, offer "send my N ratings to TMDB": an endpoint that pushes a small batch per request (each call under `TMDB_CALL_DEADLINE`, holding `_rating_lock` per title) while the browser loops and shows progress. Mirror of 94 (pull).
119. **Pin on the watchlist** (S–M). A long watchlist has no top. A `pinned` flag with a "Pinned" band first; cheaper than full ranking (16) and works where the watchlist isn't a list. It is a new stored field, so it also needs its column in the watchlist backup and CSV round trip. Feeds the "top of the watchlist" strip in 197.
48. **Instant lists from TMDB** (S). On a movie that belongs to a collection, "save this collection as a list" (one `/collection/{id}` call, then `bulkAddListItems`). Company and keyword lists wait for their browse pages (202), where "save these results as a list" is the same action as in 123; a studio can be hundreds of titles over many discover pages, against the 2,000-item limit.
47. **Did-not-finish shelf** (M). Mark a title started and abandoned. It stays out of Watched (the one watched flag per title keeps its meaning), is never recommended again, and counts against its genres like a rating of 4 or below does. A new table with its own limit, bulk endpoint and backup file, like every other collection. The natural entry point is the "still watching?" prompt on stalled shows (13).

## B4 Social & notifications: deep dive (2026-12-03, reviewed 2026-12-07)

All B4 ideas in one list: the module brainstorm (49–51) and the deep dive (128–139), each checked against the code on 2026-12-07. Eight stay, one was merged into another, and six were dropped (see "Dropped after review"). Ideas already elsewhere (8 completion tracking, 10 availability alerts, 13 Up Next hub, 22 faces you keep seeing, 25 calendar feed, 28 digest) are not repeated. Grounded in what B4 already has: per-person credits cached once for every user (`person:v3:<id>:recent|new`), cleaned down to id, type, title, poster, date and score; a bell computed per poll from the last −32/+2 days, never stored; `seen_items` on the checkpoint; a poll every 3 minutes from every open tab; and `EpisodeProgress` as one row per show. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
130. **Pause the poll in hidden tabs** (S, frontend only). `useNotifications` polls every 3 minutes on a bare `setInterval`, in every open tab, visible or not; each poll spends the 30/min `notifications` rate and can wait on TMDB. Poll only while `document.visibilityState` is visible, and once on return. That already leaves one poller in practice (one tab is in front). Sharing one poll's answer between tabs belongs with live tab sync (61), not here.
131. **Finish a show from its progress** (S, frontend only). Progress and Watched are separate, so a finished show sits at "S2E10" forever. On the TV detail page, when progress is set to the show's last aired episode and its `status` is Ended (both already in the loaded details), offer "Mark as watched?", which opens `MarkWatchedModal` with the series runtime it already prefills. The reverse case (on Watched, progress mid-season) is in 15.
128. **Say why, and filter by role** (S–M). A person's credits are acting plus every crew job, and `_clean_credit` keeps no `character`, `job` or cast `order`, so the bell can't say "as director" and following an actor also brings every title they produced. Keep the roles in the cached credit (a title can carry several: one entry per `(id, media_type)`, so merge them; bump the key version), show the role on each item, and give each follow a scope: everything / acting / directing & writing. The scope is a new field on `FollowedPerson`, so it needs a migration and its column in the backup's `followed.csv`.

### P2
132. **Follow nudge after a high rating** (S, frontend only). Rating a title 9 or more on its detail page offers "Follow the director? / the lead?", one tap each, from the credits the page already loaded, and only for people not followed yet. Not on the rate page, which has no credits. Lighter than 22's library-wide analysis, and it catches the moment of interest.
129. **"Not interested" on an item** (S). An item leaves the bell only when it ages out or is watched, and "New from" keeps a title for two years. A per-title mute (stored beside `seen_items`, capped the same way) drops it from both for good: the documentary cameo, the reality show they produced. Less needed once 128's scopes exist; build after it and see what noise is left.
133. **Followed people on the Release Calendar** (S–M). The `new` list already holds each followed person's dated future credits, and the Calendar shows only the window's most popular releases. A "From people you follow" switch adds those titles to the month, from the cache only (no TMDB call in the request), and the `.ics` export follows the filter as it does today. Announced titles without a date stay on the Following page.
136. **Show news in the bell** (M). Two kinds of item for shows the user tracks (`EpisodeProgress`, not yet on Watched): "S3E4 is out" when the next episode after their progress has aired, and "Season 3 dated" when `next_episode_to_air` first appears. Both come from one show-details call per tracked show, so it needs its own cache alias, a per-poll fetch cap and a budget pin like person credits; share that show cache with the Up Next hub (13), which reads the same fields. Items name the episode by number only, never its title (`isEpisodeHidden`).
49. ★ **Follow a studio** (M–L, after 202). Follow a production company and get "New from A24". Not a reuse of the person pipeline: `FollowedPerson` and the `person:v3` keys are person-shaped, so it is a second followed type with its own model, limit, backup file and cache (one `/discover` call per company and date window). The place to follow from is the company page (202). Keywords and collections are left out: a keyword has no "new work" worth a notification, and a collection's next part is completion tracking (8).

## B5 Recommendations & stats: deep dive (2026-12-03, reviewed 2026-12-07)

All B5 ideas in one list: the module brainstorm (52–54) and the deep dive (140–152), each checked against the code on 2026-12-07. Five stay, two were merged into 19, and nine were dropped (see "Dropped after review"). Ideas already elsewhere (7 "why you'll like it", 19 Stats additions, 33 pairwise bracket, 66 hidden gems page, 67 career arc) are not repeated. Grounded in what B5 already has: For You sections (loved, trending, per-genre family, "Because you watched", hidden gems, "Because you like {actor}") plus KMeans taste clusters, recomputed in the background with a 12-hour TTL, `SECTION_LIMIT` 12 shown per section, and seeds read from `WatchedEntry` only. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
141. **Use the watchlist in recommendations** (S–M). Part 1 (titles rated but not watched seed recommendations) was built with 95 as `taste-seed` (0.36.0, archived 2026-12-09); see Done. Left: (2) a "Because it's on your watchlist" section seeded from the watchlist, weighted below watched and loved, its lookups under the same fill cap and `tmdb_budget` grant (`_fill_media_cache` already takes seeds from more than one table, via `Seed`); (3) titles already on the watchlist stop taking slots in the other sections (excluded like watched and rated ones). A watchlist write then has to trigger a refresh like a rating write does, through `request_refresh`.
140. **Dismiss a recommendation** (S–M). A rec card has no "no", so the same unwanted title can come back every refresh. Add "Not interested" (a small per-user dismissal table with its own limit, excluded like watched in both computes) and "Seen it" (opens Mark as Watched). The card leaves the page at once; the gap is filled from 142's reserve when that exists, otherwise at the next refresh. One refresh per batch of dismissals, not one each. The swipe gesture is 216.

### P2
243. **Seed status from the server** (S, follow-up of 141 part 1, BUG_BACKLOG item 67). For You's empty state decides "nothing to recommend from" on the frontend (watched plus ratings above 4, `isLiked` in `src/constants/taste.ts`), restating the backend's `_seeds` rule and `LIKED_ABOVE`, and needs the ratings load plus its own error branch for it. Have the for-you answer carry `seedCount` (or a `no_seeds` status) and render the empty state from that, so the rule lives in `_seeds` only and the page stops depending on `RatingsContext`. The welcome page's onward button would still need the rule, or a seed count from the same answer.
142. **Rotate within a section** (S–M). Each section is computed once per 12 hours and shows the same 12. Keep up to 36 per section in the stored row and show the next 12 on "Show others", with no extra compute or TMDB call. Titles are reserved across sections only for the 12 shown today, so the reserve must be de-duplicated against what the page is showing when it is served. The same reserve fills the slot a dismissal (140) leaves.
146. **Blind spots** (S). From what Stats already counts (`languageBreakdown`, `decadeBreakdown`): "Nothing from the 1970s yet", "You've never watched a Korean film", each a `/discover` call in the user's top genre family with a vote floor, per media type (genre ids differ by type). One or two such sections per refresh, picked from the biggest gaps.
145. **Fits-your-evening sections** (S). "Under 100 minutes for you": `/discover` takes `with_runtime.lte`, so it is one call in the user's top genre families, not a per-candidate lookup (the candidates carry no runtime, and `TMDBMediaCache` holds watched titles only). The series version ("finish in a weekend") needs episode counts that no list answer carries; leave it out. "Tonight" (11) is the same idea over the watchlist.

## B6 Data layer: deep dive (2026-12-03, reviewed 2026-12-07)

All B6 ideas in one list: the module brainstorm (55–57) and the deep dive (153–162), each checked against the code on 2026-12-07. Four stay and nine were dropped (see "Dropped after review"). Grounded in what B6 already has: four library tables that each copy title, poster and score per user; title metadata on `WatchedEntry` (genres, language, year, settled/checked) that the browser sends when a title is marked watched and `metadata_backfill` fills for imported rows, beside a shared `TMDBMediaCache` (genres, top cast) filled by a second TMDB call per title; bounds enforced by serializers on every write path, bulk imports included, with no DB `CheckConstraint`; a create-only restore; and three management commands (`compute_recommendations`, `prune_media_cache`, `rotate_tmdb_sessions`). P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
153. **Database check constraints** (S). Every write path, bulk imports included, goes through a serializer, so the gap is not a bypass but a serializer mistake: a hand-declared camelCase field loses the model's bounds, and a plain `FloatField` once stored `NaN`, after which every read of that account failed. A few `CheckConstraint`s turn that kind of slip into one failed write: `media_type` in movie/tv, `user_rating` 0.5–10, `vote_average` 0–10 (PostgreSQL sorts `NaN` above every number, so the upper bound refuses it), ids above 0, runtime not negative. The Docker entrypoint applies migrations at boot, so a violating row would stop the container: the migration first repairs such rows (clamp or null) in a `RunPython` step. A refused write surfaces as an `IntegrityError`; `bulk_import` is all-or-nothing per request, so that stays a failed chunk.

### P2
156. **One TMDB fetch per watched title** (S–M). An imported title costs two calls from the user's daily budget: `metadata_backfill` fetches details for genres, language and year, and the recommendations fill fetches details plus credits for `TMDBMediaCache` (the double fetch deferred in `fix-recs-sweep-b5`). Store language and year on the `TMDBMediaCache` row too, and let the backfill copy from a fresh cache row before it asks TMDB, so the cache fill's one call serves both. The columns stay on `WatchedEntry`: Stats reads them per entry, the browser already supplies them for a normal mark-watched, and moving them would put a join without a foreign key into every Stats query. Sharing across users comes with it, though on a server with a handful of users that is the smaller gain.
55. ★ **Backup diff** (M, frontend only). Pick an old backup and see it against today's library before restoring: "in the backup, not in your library" (what was removed since) with a checkbox per row, and "added since" as a count. Restore is create-only, so today it is all or nothing and brings back titles removed on purpose; the diff lets the user restore only the picked rows. The parsers (`parseBackupCSV` and the column helpers) and the bulk endpoints are already there. Changed values (a rating, a review) are shown but can't be restored, because a restore never updates an existing row.
57. **Personal data API** (M, needs 24). Read-only JSON feed of your library for Obsidian, Notion or scripts, read with personal access tokens: read-only, hashed at rest, listed and revoked in Edit Profile, with their own throttle scope, and separate from the JWT sessions. It reuses 24's token model (create, rotate, revoke) with the token in a header, not the URL, and the existing list endpoints' serializers. Build only after 24 exists.

## B7 Config & startup: deep dive (2026-12-03, reviewed 2026-12-07)

All B7 ideas in one list: the module brainstorm (58, 60) and the deep dive (163–173), each checked against the code on 2026-12-07. Three stay and ten were dropped (see "Dropped after review"). Grounded in what B7 already has: fail-closed settings that stop startup with a message naming the variable (weak keys, missing `TMDB_API_KEY`, `EMAIL_BACKEND`, `FRONTEND_URL`, `TMDB_SESSION_KEYS`), `.env.example` coverage enforced by a test, three bounded best-effort steps listed in both startup paths and kept equal by a test, gunicorn `3 × 8` gthread with the TMDB pools pinned to the thread count, and plain-text redacted console logging. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
165. **`manage.py doctor`** (S). Startup checks that each setting is present and well-formed, never that it works: a wrong TMDB key, a wrong SMTP password or a `TMDB_SESSION_KEYS` list missing the key the stored sessions were written with all boot cleanly and fail later, in a 502, an unsent reset mail (logged from a background thread) or a user silently shown as not connected. `doctor` runs those live checks on demand and prints one line each: TMDB answers with this key (through `tmdb_client`, under `TMDB_CALL_DEADLINE`), the mail backend opens a connection, every stored TMDB session decrypts (a count, never a value), the three cache tables exist, no migration is unapplied. Output goes through `redact()`. It runs in the Docker image (`docker compose exec backend python manage.py doctor`), so it imports nothing from the tests. Not a startup step: a TMDB or mail outage must not stop a boot.
58. **Demo seed command** (S). `manage.py seed_demo <username>` creates an account with a realistic library: watched titles with dates, zones, runtimes and platforms spread over two years, ratings, a watchlist, lists, follows and episode progress. Today a manual check or a screenshot starts from a throwaway account with an empty library, so Stats, hot takes, recommendations and the rate page show their empty states. The titles are a fixed data file of real TMDB ids with their poster paths and genres, so the command makes no TMDB call; it refuses a username that exists. Rows go in through the same serializers as a bulk import, so limits and bounds hold. Also what guest mode (29) and a preview environment (241) would start from.

### P2
168. **Worker count from env** (S). Each of the three gunicorn workers loads Django plus numpy and scikit-learn, which is the stack's memory floor on a small host. `WEB_WORKERS` (default 3) in `docker-entrypoint.sh` lets a one-user instance run one worker. Threads stay at 8 and `--timeout` stays explicit: the TMDB pool sizes and the endpoint budgets are pinned to those two, per process, so the worker count changes none of them. Throttle counters and the login-failure count are already shared in the database, and refresh coalescing already assumes several processes. Measure a worker's resident memory first; if it is small, drop this.

## F1 API, auth & session: deep dive (2026-12-03, reviewed 2026-12-07)

All F1 ideas in one list: the module brainstorm (61) and the deep dive (174–185), each checked against the code on 2026-12-07. Two stay and eleven were dropped (see "Dropped after review"). Grounded in what F1 already has: two axios clients (`userApi` with the 401-refresh interceptor and cross-tab `navigator.locks`, `publicApi` bare) plus the TMDB client with `sharedGet`; no request timeout except on logout (5 s) and refresh (10 s); one retry of a GET after a 500; access and refresh tokens in `localStorage`, refreshed only after a 401 and only in that interceptor; session generations, `sessionGuard` and `bindSessionUser`; `fetchAllPages` loading a library 500 rows a page; one React context per collection; auth changes reaching other tabs through `storage` events, library changes not at all. P1 = high value for low effort.

### P1
174. **Default request timeouts** (S). None of the three clients sets a `timeout`, so a request on a dead connection (a phone leaving Wi-Fi, a stalled proxy) keeps its spinner and its inflight slot until the browser gives up, minutes later; meanwhile a repeat click joins the stuck request and a different action on that title queues behind it. Give reads a default above every server budget and the `gunicorn --timeout` (35 s), single writes the same, and bulk chunks and avatar uploads a longer one (a 500-row chunk on a slow host is legitimate work). A timeout has no response, so `getApiError` already shows `CONNECTION_ERROR`. A timed-out write may still have landed: that is already true of any dropped connection, and adds are idempotent on the server (an existing entry comes back).
61. ★ **Live sync across tabs** (S–M). A title marked watched in one tab still shows unwatched in the others until they reload, and so does everything built on it (the Watchlist's watched filter, the rate queue, hot takes). On a settled write, post `{ collection, userId }` on a `BroadcastChannel`: no data, only "this changed". A tab bound to the same account reloads that collection through its existing `reload()` (`guardedReload`, so the newest wins), debounced, and a hidden tab waits until it is visible again. Covers watched, watchlist, ratings, lists, follows and mark-seen (the bell's badge clears everywhere). A message for another account is ignored; sign-in and sign-out stay on `storage` events. Sharing one notifications poll between tabs is left out: pausing hidden tabs (130) already leaves one poller.

## F2 Hooks & utils: deep dive (2026-12-03, reviewed 2026-12-07)

All F2 ideas in one list: the module brainstorm (63–64) and the deep dive (186–196), each checked against the code on 2026-12-07. Seven stay, one was merged into 17, and five were dropped (see "Dropped after review"). Grounded in what F2 already has: `useWatched`, `useWatchlist` and `useRatings` (~490 lines) each repeating session generations, `createInflight`, `guardedReload`, `writeSeq`, `hasLoaded` and ref-backed setters; CSV and backup parsing with one helper per column (`csvParse.ts`), which took four rounds of fixes; library search as a lower-case substring match; a fixed `dd-mm-yyyy` date format on purpose; `usePaginatedFetch` + `useInfiniteScroll` keeping every loaded card in the DOM; a watch date that only an import can set; and several CLAUDE.md conventions checked only by reading. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else.

### P1
63. **Watch date in Mark as Watched** (S–M). A watch can only be logged as "now": `MarkWatchedModal` has no date field and the single add treats `watchedAt` as read-only, so a film seen last Friday, or ten years ago, lands on today in the heatmap, monthly activity, "watched ↓" order and the rate queue. Only a CSV import can set a date. Add a "Watched on" control with Today (default), Yesterday and a date picker (no future dates), and let the single add accept `watchedAt` under the bulk serializer's past-timestamp bound. A picked day is stored as noon in the device's zone with `watchedTz` set, so it stays that day everywhere; Today keeps the real time. Typed phrases ("last friday") are left out: three controls cover it without a parser. Changing the date of an existing watch is not part of this.
189. **Accent-insensitive library search** (S). `useLibraryFilters` matches `toLowerCase().includes`, so "amelie" misses "Amélie" and "pokemon" misses "Pokémon". One `foldText()` util (`normalize("NFD")` minus combining marks, lower-cased) applied to both sides there, and in the two pages that filter on their own (Recommendations, Calendar).
187. **Property-based tests for parsers** (S). The import bugs so far (an emoji split by a cut, `550x` read as 550, 30 February rolling over, formula prefixes) were each found by review, one at a time. `fast-check` properties find that kind: any row survives `buildCSVString` → `parseCSV` unchanged; `cutChars` never leaves a lone surrogate and never exceeds its bound in code points; `normalizeWatchedAt` returns either nothing or a real moment no more than 5 minutes ahead; `parseId` accepts exactly the digit strings from 1 to `INT32_MAX`. One exact-pinned dev dependency, run with a fixed seed so CI can't flake.
186. **Conventions as lint rules** (S). `no-restricted-syntax` for the rules that have no legitimate exception, so lint (which CI already fails on) catches them: `toISOString().slice(0, 10)`, `navigate(-1)` outside `goBack.ts`, `api.get` outside `sharedGet` in `tmdb.ts`, a hex color literal outside `constants/`, `theme/`, `utils/colors.ts` and the Stats palette. All four are clean today, so the rules land without a fix-up. Left to review: numeric `fontSize` (icons are allowed, and lint can't tell an icon) and `sessionStorage.setItem` (change-triggered writes are allowed).

### P2
188. **One library collection core** (S–M). The three library hooks share their load/write machinery by copy, and each sweep fixed the same rule three times. A `createLibraryCollection({ path, toItem, key })` core holding the session, inflight, guarded-reload and `hasLoaded` rules once, with each hook keeping only its own writes and its public shape. The hooks differ more than their outline suggests, so move one rule at a time with the existing per-hook tests as the guard. Do it before live tab sync (61), which then lands once instead of three times.
64. **Export for Letterboxd** (S). The reverse of 14: a CSV in Letterboxd's import format (`tmdbID`, `Title`, `Year`, `WatchedDate`, `Rating10`, `Review`) from the watched list joined with ratings. Movies only, since Letterboxd doesn't take series. Through `buildCSVString` and `downloadBlob`; the day comes from `entry_day`'s frontend twin (`formatDateInTz` rules), never a UTC slice. Check the formula-escape prefix on a real import before shipping: a title starting with `-` or `+` gets a leading `'` that Letterboxd won't strip.
194. **Lighter long grids** (S). Home, Anime and People keep every loaded card in the DOM. `content-visibility: auto` with a `contain-intrinsic-size` on the poster cards lets the browser skip layout and paint for cards off screen, in CSS only, and the fixed intrinsic size keeps the page height stable for Back's scroll restore. Measure on a phone after twenty pages before and after; if it shows nothing, drop it. Real windowing (react-window) is left out: it fights antd's `Row`/`Col` and the restore of page count and scroll position.

## F3 Pages: deep dive (2026-12-03)

A deeper pass on F3 than 66–68 above, which stay where they are. Page ideas already elsewhere (4 on this day, 13 Up Next hub, 32 watchlist triage, 34 compare view, 11 Tonight) are not repeated, though 197 gives several of them a home. Grounded in what F3 already has: 23 routes, `/` redirecting to `/movies`, every non-auth route behind sign-in, detail pages with one appended request (no links out to collections, companies or keywords), Edit Profile as a 2-tab modal with no route, a 765-line single-scroll Stats page, and Back restore for browse pages. P1 = high value for low effort, P2 = worth it but bigger, P3 = later or speculative.

### P1
197. **A personal home** (M). Signed-in users land on the Movies grid, which is the same for everyone. A `/home` of short strips that link onward: continue (shows with progress, 131), unrated count (rate queue), new from people you follow (the bell's items), top of the watchlist (119), one For You row, on this day (4). Every strip reads data the app already loads; each hides when empty.
198. **Settings as a page** (S–M). Edit Profile is a modal with Account and Data & TMDB tabs, and device preferences (theme, region, spoiler shield) live in other corners. A `/settings/:section` route (account, security, data, TMDB, preferences) gives each a URL (needed by deep links in emails), and room for the B1 ideas (signed-in devices, 77). The avatar menu opens it.
199. **Collection pages** (S–M). Movie details already carry `belongs_to_collection`; no page shows it. `/collection/:id` lists the franchise in release order with seen / unseen marks and "add the rest to watchlist" (one bulk call). The page half of 8's franchise completion.
200. **Shareable signed-out detail pages** (M). Every route needs sign-in, so a `/movie/550` link sent to a friend lands on `/login`. Let detail, person and collection pages render signed out (the TMDB proxy is `AllowAny`; its `UserRateThrottle` keys anonymous callers by IP), with library buttons replaced by "Sign in to save". Add `noindex` (there is none today) unless search indexing is wanted; nothing personal is shown.

### P2
201. **Season and episode pages** (S–M). The episode guide is inline only. `/tv/:id/season/:n` (and an episode anchor) makes a season linkable from notifications (136) and the calendar, with the spoiler shield applied the same way.
202. **Company and keyword pages** (S–M). Detail pages show studios and could show keywords; neither links anywhere. `/company/:id` and `/keyword/:id` as discover grids (sort, filters, Back restore reused), the browse side of 48 (instant lists) and 49 (follow a studio).
203. **Stats split into tabs** (S). 765 lines in one scroll: Overview, Ratings (habits, hot takes, distribution), Time (activity, and 19's rhythms and period comparison), Library (breakdowns). Tab in `?tab=` through `pickKey`; each tab renders only its charts, so first paint gets faster.
204. **Empty states that teach** (S). New accounts see empty Watched, Watchlist, Lists and Stats pages with a generic CTA. Each empty state offers its fastest start: import (Watched), the welcome page (`/welcome`, built as 95; For You already links it), "pick from popular" (Watchlist), a sample list template (Lists).

### P3
205. **Print / PDF view of a list** (S). A print stylesheet for list detail (poster, title, year, your note) so a list can go on paper or into a PDF without the image share renderer (23).
206. **"What's new in CINE DB" page** (S). The CHANGELOG is detailed but only in the repo. A route rendering the user-facing lines of the last few versions, with a dot on the avatar menu after an update.
207. **Keyboard shortcuts overlay** (S). `?` shows the page's shortcuts (`/` search, `w` watchlist, `m` mark watched on a detail page, `j`/`k` in grids). A small step before the command palette (36).

## F4 Components: deep dive (2026-12-03)

A deeper pass on F4 than 70 above, which stays where it is. Component ideas already elsewhere (17 undo toasts, 23 share renderer, 36 command palette, 37 ambient theming) are not repeated. Grounded in what F4 already has: shared cards (`MediaCard`, `LibraryItemCard`, `PersonCard`, `CardLink`), detail sections shared between `MovieDetails` (405 lines) and `TVShowDetails` (567) but separate top halves, `ReviewsSection` showing TMDB reviews only, `StarRating` + `RatingModal`, `PasswordStrengthMeter`, 23 `<img>` tags (13 lazy, none with `srcset`), no automated a11y rule checks beyond the contrast e2e, and no component gallery. P1 = high value for low effort, P2 = worth it but bigger, P3 = later or speculative.

### P1
208. **axe checks in tests** (S). Accessibility is guarded by hand-written assertions and the contrast spec only. `@axe-core/playwright` on each page's e2e spec (both themes, every breakpoint already visited) plus `jest-axe` on modals and cards catches missing names, bad roles and label mismatches. Start with violations as warnings, list them, then fail on new ones.
209. **Responsive poster images** (S). Grid posters always load `w342`, even in a phone's two-column grid or a desktop 4K screen. `srcSet` with `w185`/`w342`/`w500` and `sizes` matching the `MediaGrid` columns, `loading="lazy"` + `decoding="async"` on every below-the-fold image (10 of 23 lack it), and width/height or aspect-ratio on each to stop layout shift.
210. **Your review on the detail page** (S). Reviews shows TMDB's reviews only; the user's own rating and review appear nowhere on the page they're about. A "Your take" card first in Reviews (score, review, date, edit opens `RatingModal`), hidden when unrated.
211. **One rating input** (S). Ratings are entered through `StarRating` in a modal, number buttons on the rate page. One `RatingInput` with keyboard support (arrows, number keys, `0`=clear, half steps where allowed) used by all, so behavior and a11y names stay identical. The model accepts 0.5–10.

### P2
242. **One save path for rating dialogs** (S, BUG_BACKLOG item 67). Four places wire `RatingModal` to `RatingsContext` by hand (movie and TV detail, Watchlist, Welcome): save or remove, a success toast, `showError(getApiError(...))`, rethrow. Their wording has already drifted ("Rating removed" vs "Removed your rating of X"). A `useRateTitle(id, type, label)` hook (or `RateTitleModal`) returning `onSave`/`onRemove`, with optional `onSaved`/`onRemoved` for callers like Welcome. Pairs with 211 (one rating input). A first attempt to fold just Welcome's two handlers made its Jest test fail every run, cause not found: check that before extracting.
212. **Shared detail header** (S–M). Poster, title, meta row, scores and action buttons are built twice (movie vs TV), the same drift risk `merge-media-cards` removed for cards. One `DetailHeader` taking a `toMediaSummary`-style shape plus type-specific meta slots.
213. **Component gallery with visual snapshots** (S–M). A Ladle or Storybook catalog of shared components in both themes and three breakpoints, and Playwright screenshot tests over it. Makes the light/dark parity rule visible and catches visual regressions CI can't see today.
214. **Layout-shift budget** (S). Measure CLS and LCP on the main pages (`web-vitals`, logged in dev, asserted in one e2e spec). Skeletons, the hero and late-loading provider logos are the likely shifters; fix to a budget.
215. **Poster hover details on desktop** (S). Card meta shows title and score only. On hover/focus (desktop only), overlay year, runtime and genres from the card's own data, no fetch. Different from 70's quick look, which shows your history and needs data.

### P3
216. **Swipe actions on touch cards** (M). Swipe right to watchlist, left to dismiss (140) on phones, with visible buttons kept as the accessible path and reduced motion respected.
217. **Trailer theater mode** (S). The trailer embed plays inline. A wide overlay that dims the page, closes on Escape, and returns focus, still `youtube-nocookie` after activation.
218. **Poster placeholders with a tint** (S). `PosterPlaceholder` is a flat fill. A gradient seeded from the title (like `avatarColor`) makes a grid of missing posters readable at a glance; contrast rules kept.

## F5 Shell & theme: deep dive (2026-12-03)

A deeper pass on F5 than 72–73 above, which stay where they are. Ideas already elsewhere (31 PWA, 37 ambient theming, 206 what's new) are not repeated. Grounded in what F5 already has: theme `dark` by default, saved per device and applied before render by `applyDocumentTheme` (the CSP forbids an inline script, so `<body class="dark-theme">` covers first paint); 22 lazy routes; hashed chunks served with `try_files =404`; an `ErrorBoundary` per route whose fallback offers only Reload; `FONT_SIZE` constants and antd tokens in two theme configs pinned by `themeContrast.test.ts`; a manifest with three icons and no shortcuts; hand-written TMDB types (347 lines). P1 = high value for low effort, P2 = worth it but bigger, P3 = later or speculative.

### P1
219. **Recover from missing chunks after a deploy** (S). A tab opened before a deploy still runs the old bundle; navigating to a lazy route requests a chunk the new image no longer has (`/static/` answers 404 on purpose) and lands on the route's error boundary. Detect `ChunkLoadError` in the lazy loader or boundary and reload once to the same URL (a sessionStorage flag prevents a loop).
220. **New-version notice** (S). A `version.json` built with the bundle (served `no-cache` like `index.html`), checked on tab focus at most every 10 minutes; when it differs, a quiet "New version available · Reload" bar. Prevents 219 rather than recovering from it.
221. **Follow the system theme** (S). Theme is dark unless changed, whatever the OS says. A third choice, "System", default for new devices, follows `prefers-color-scheme` live. First paint: since an inline script isn't allowed, add a CSS rule so `body:not(.theme-chosen)` takes light colors under `@media (prefers-color-scheme: light)` before the bundle runs; `themeContrast` and `theme-readability` cover it.
222. **Prefetch lazy routes** (S). The first visit to each page waits for its chunk. On nav-link hover/focus, and once at idle after load, call the route's `import()` (a small route → loader map shared with `App.tsx`'s `lazy` calls). No behavior change, just no chunk wait.

### P2
223. **Text size setting** (S–M). A device preference (default / large / larger) scaling antd's `fontSize` token and the `FONT_SIZE` constants (through one CSS variable), for readers who need bigger text without browser zoom's bigger layout. The sidebar height budget at 1366×768 needs re-checking at each step.
224. **Density setting** (S). Comfortable / compact: antd's `compactAlgorithm` and denser `MediaGrid` column spans, for desktop users who want more posters per row. Device preference beside theme.
225. **Poster-to-detail transitions** (S–M). The View Transitions API (`document.startViewTransition`) morphs the clicked poster into the detail page's poster, skipped under reduced motion and where unsupported. Router-level hook, no per-page code.
226. **Friendlier crash screen** (S). The boundary fallback offers Reload only. Add "Go to home", "Copy details" (error name, route pattern, app version, no query strings). Keeps the boundary per route, so the shell and nav stay usable.

### P3
227. **Accent color choice** (S). Gold is the only accent. Two or three more, each with a light-theme variant measured by `themeContrast.test.ts` (as brass is for gold), through the same tokens and `.accent-figure` class.
228. **Manifest polish** (S). Shortcuts (Search, Watchlist, Rate), a maskable icon and `id`/`scope` before the PWA work (31); installed apps on Android then get long-press shortcuts for free.
229. **Generated TMDB types** (S–M). TMDB publishes an OpenAPI description; generate the response types instead of keeping 347 lines by hand, keeping the shape guards (`appended.ts`'s `resultsOf`/`arrayOr`/`objectOr`) as the runtime check.

## I1 Deploy & CI: deep dive (2026-12-03)

A deeper pass on I1 than 74–76 above, which stay where they are. Grounded in what I1 already has: one `ci.yml` (frontend, backend, e2e-python, e2e-ts in 3 shards, docker) on push and PR to `main` only; every action, runner, base image and tool pinned by SHA, digest or exact version, so every bump is a manual edit; images built with `push: false` and checked separately (`check --deploy` in the backend image, `smoke-frontend.sh` against nginx), never as one running stack; no vulnerability scanning; live TMDB checks opt-in and never run in CI; compose with db, backend and frontend, no TLS, no backups (76). P1 = high value for low effort, P2 = worth it but bigger, P3 = later or speculative.

### P1
230. **Dependency update bot** (S). Pinning everything was the right call, but it turns bumps into chores nobody schedules. Renovate keeps SHA + version comment, image tag + digest, and exact npm/pip versions together, grouped weekly, with rules for the pairs that must move together (`@playwright/test` with the pip `playwright` pin and the runner image; ruff in both requirement files; CI's Node/Python with the Docker bases; Node kept on 22). `constraints.txt` regenerated in the same PR.
231. **Vulnerability scanning** (S). `pip-audit` on `constraints.txt`, `npm audit --omit=dev`, and Trivy on both built images in the docker job. Report-only (job summary) first, then fail on new high/critical findings with an allowlist file for accepted ones.
232. **Full-stack compose smoke** (S–M). The real path nginx → gunicorn → Postgres never runs together in CI. Bring up compose with placeholder secrets, wait for healthchecks, then through nginx: register, sign in, add a watchlist item, read it back, check `/api/` security headers. Catches entrypoint-order, migration-from-scratch and proxy-header mistakes the separate checks can't, and verifies the gthread setup that so far is unverified until a deploy.
233. **Scheduled weekly run** (S). A `schedule:` trigger runs the full suite on `main` plus the live TMDB checks (`RUN_LIVE_TMDB=1`, key from a repository secret, schedule-only so fork PRs never see it). TMDB API drift and runner/image drift (like the `ubuntu-latest` move that broke e2e) show up on a Monday, not in the next unrelated PR.

### P2
234. **Release pipeline** (M). On a `v*` tag: build multi-arch images, push to GHCR with version and digest tags, attach SBOM and build provenance, and create a GitHub release from that version's CHANGELOG section. `packages: write` only in that job; compose can then pull pinned images instead of building.
235. **Upgrade-path test** (M). Start the previous release's backend image on an empty DB, seed through its API, then start the new image on the same volume and run the smoke (232). Catches migrations that work from scratch but not over real data (0031's in-place encryption is the kind).
236. **First-run setup script** (S). Fail-closed settings make a first self-host deploy a hunt for six values. `scripts/setup` writes `.env.docker` and `.env.db` with generated `SECRET_KEY`, `JWT_SIGNING_KEY`, a Fernet `TMDB_SESSION_KEYS` key and a DB password, asks for the TMDB key, hosts and `FRONTEND_URL`, and never overwrites an existing file.
237. **Load test scenario** (S–M). A k6 or Locust script (sign in, load a 5,000-row library, browse with cold and warm proxy cache, mark watched, poll notifications) run by hand against compose, to check the `3 × 8` gthread sizing, pool pins and `CONN_MAX_AGE` under concurrency, and to give 168 numbers to tune from.
238. **Skip what a change can't break** (S). Docs-only or `openspec/`-only pushes still run every job, the 3 e2e shards included. Path filters (with a single always-run "required" job that aggregates results, so branch protection still works) cut CI time on those.

### P3
239. **Optional HTTPS in compose** (S–M). A Caddy service (profile-gated) in front of nginx with automatic certificates; it overwrites `X-Forwarded-Proto`, which is the condition for enabling `SECURE_PROXY_SSL_HEADER` safely. Self-hosters stop hand-rolling TLS.
240. **Coverage in the job summary** (S). Jest and pytest coverage printed per run with the change against `main`, informational only; a ratchet later if it proves useful.
241. **Per-PR preview environment** (M–L). A short-lived deploy of each PR's images with seeded demo data (58) for clicking through UI changes. Needs a host; only worth it with more than one contributor.

## Parked: needs an identity decision

These turn CINE DB from single-player into social, and cross the session and account isolation (`bindSessionUser`, `sessionGuard`). Decide whether the app stays single-player before any of them.

- **Shareable read-only lists** (public link with a slug token, built on 24).
- **Taste match** between two accounts.
- **Watch party** (overlap of several users' watchlists, then vote).
- **Household profiles** (several viewers per account, kid profile with a certification cap). This one is single-account, but every library table gains a profile id.

---

## Foundations

| Foundation | Unlocks |
|---|---|
| 9. "My services" setting | 10 availability alerts, 11 smart lists / Tonight, 12 subscription planner, 34 compare |
| 24. Secret URL tokens | 25 webcal feed, 26 scrobble, 28 digest unsubscribe, shareable lists |
| 27. Scheduler | 28 digest, 29 guest cleanup, push-style alerts |
| 23. Image share renderer | 21 Wrapped, 16 tier lists, 3 hot takes |
| 20. Diary | 21 Wrapped, rating history, context-aware Tonight |

## Merged during cleanup

- Spin the wheel → "surprise me" in Tonight (11).
- Tonight + smart lists → one rules engine (11).
- Watchlist streaming alerts + release radar + digital release date → availability alerts (10).
- Provenance + note to future self → 6.
- Hot takes + rating habits → 3.
- Filmography completion + franchise tracker → completion tracking (8).
- Taste timeline + challenges → Stats additions (19).
- Stats gaps + hidden gems (66) → hidden gems page (66).
- Letterboxd/IMDb import + Netflix import → imports (14).
- Ranked lists + tier lists → 16.
- Context tags → part of the diary (20).
- Watchlist cost in time → header of watchlist triage (32).
- Share cards → image share renderer (23).
- PWA + share target → 31.
- Backdrop quiz + six degrees → play (38).
- Single-user mode (59) + invite-only → registration modes (42).
- Offline write queue (62) → first step of the PWA (31).
- Keyboard-driven grids (65) → base of TV mode (72).
- Trailer feed (69) → trailer mode of watchlist triage (32).
- Your rating against everyone's (71) → rating gap on the detail page (3a).
- Lockout countdown (80) → lockout wait and way out (79).
- Recovery codes (91) → TOTP two-factor (84, since dropped).
- New sign-in email (93) → signed-in devices (77), then dropped with it in the 2026-12-07 review.
- Personal access tokens (102) → personal data API (57).
- Home time zone (113) → zone-less watches in fix my library (15).
- Per-item list notes (124) → provenance and notes (6).
- Follow a show for season news (50) → show news in the bell (136).
- Rhythms in Stats (143) + period comparison (149) → Stats additions (19).
- Undo core (195) → undo instead of confirm (17).

## Dropped after review

Ideas checked against the code and found not worth building. Numbers stay retired.

B1 (reviewed 2026-12-07):

- **40. Sign in with TMDB.** An account without a password breaks every password gate (email, username and password changes, deletion, the lockout, reset), and `TMDBProfile` stores no TMDB account id to look a user up by. What it was for, a fast start for TMDB users, is 94.
- **41. Passkeys (WebAuthn).** WebAuthn needs HTTPS (or `localhost`), so it can't work on a self-hosted instance reached over plain HTTP on a LAN, and it adds a credential store and a second sign-in path.
- **83. Magic-link sign-in.** Repeats the password reset flow, makes the mailbox a sign-in factor on its own, and adds another token URL to redact.
- **84. TOTP two-factor with recovery codes.** Too much for a self-hosted watch tracker: a second login step, secret storage and a recovery path. On an instance without mail the owner can already recover with `manage.py changepassword`. 
- **85. Sync preferences across devices.** Theme, region, spoiler shield and sidebar state are device preferences on purpose; an opt-in sync adds a second source of truth for little gain.
- **42 step 2 as invite codes** (dropped 2026-12-08, reworked as invite by mail). A code model, a mint command and a Register field, plus guessable codes on a public form needing their own throttle, to do what closed mode plus `create_account` already does. The real gap was the owner choosing the password, which a mailed reset link closes with no new web surface.
- **86. Breached-password check.** Puts an outbound call to a third party into register, reset and profile saves. `CommonPasswordValidator`, the similarity validator and the per-username lockout already cover the cheap attacks.
- **87. Sign in with email or username.** `auth_user.email` has no unique index (older accounts can share one) and a username may itself contain `@`, so one typed string can match two accounts. The reset mail already names the username.
- **89. "Remember this device".** Sign out already revokes the refresh token; a second token lifetime adds a mode to every session test for a rare case.
- **90. Account deletion grace period.** Needs the scheduler (27) and reverses "deletion is immediate". Backup before delete (82) covers the regret case.
- **92. TMDB avatar import.** The server would fetch images from a new host outside `tmdb_client`'s bounded session, for a photo the user can upload in two clicks.
- **96. Live password and username feedback.** Register and Edit Profile already show the server's field errors on submit. A dry-run endpoint is a cheaper way to test usernames than `register`, for polish on a four-field form.
- **97. Password-manager friendly.** Every auth field already has the right `autocomplete` token. What's left is `/.well-known/change-password` (which needs a route into a dialog) and `passwordrules`, which only Safari reads.
- **98. Account-level content lock.** The TMDB proxy is `AllowAny` and the client already retries without a token, so a lock tied to the account is bypassed by signing out. It only means something with household profiles (parked).
- **99. Re-auth window for sensitive actions.** Asking for the password per action is stricter and simpler: a ten-minute window lets a stolen session do everything right after the owner types the password once. TMDB disconnect and restore (create-only) don't need a gate.
- **103. Dormant account cleanup.** Needs the scheduler (27) and deletes libraries on a timer, on instances with a handful of users whose owner can delete an account by hand.
- **104. Username cooldown.** Nothing public carries a username.

Also from 79: the emailed unlock link (a password reset already clears the lockout). From 77: the email on a sign-in from a new device (was 93; it needs verified addresses, 88, and would mostly fire on cleared browsers).

B2 (reviewed 2026-12-07):

- **44. Warm detail data on hover.** `sharedGet` shares only requests still in flight, so a prefetched answer is gone before the click unless a client response cache is added. Each hover also spends the per-user `tmdb_proxy` rate (120/min), and touch devices have no hover. The proxy cache already makes a repeat visit fast.
- **45. "Popular on this server".** On a server with a handful of users the ranking shows what the other person opened. It also needs per-title counters, which the cache can't keep atomically.
- **105. Server-side single-flight.** A stampede needs many users missing the same key in the same moment in one of three worker processes. Not this app's load; `sharedGet` already covers the double mount.
- **107. Negative caching for 404s.** Bad ids are rare and already bounded by the per-user rate; caching them needs the status stored with the body for a few saved calls.
- **108. `Server-Timing` on proxy responses.** `X-Cache` plus the browser's own timing already show cache against upstream; a log line per proxy call is noise without the ops page (39).
- **109. Refresh by TMDB's changes feed.** Needs the scheduler (27) to save calls a small server doesn't make.
- **110. Cache key normalization.** The frontend builds every request through one fetcher per endpoint and the key already sorts params, so equivalent requests already share an entry. Guessing TMDB's defaults risks serving the wrong list.
- **114. Poster cache for the library.** Server-side image fetching from a second host, disk accounting and eviction, for an outage of TMDB's image CDN that 43 can't help with anyway.
- **115. Offline dev mode.** The e2e suites already mock every call and the live checks cover real shapes; a recorded fixture server is a third copy to keep current.
- **116. Proxy usage per path.** Fed 39 and 45; counters in the cache aren't atomic, and nothing reads them yet.

B3 (reviewed 2026-12-07):

- **46. Two-way watchlist sync with TMDB.** Two-way means polling TMDB for removals and settling conflicts on every load. Arriving with a TMDB watchlist is 94; a push-only mirror would serve nothing inside the app.
- **117. Conditional library loads.** A `304` only helps a client that kept the rows. The hooks hold the library in memory, and a browser-side data store is ruled out, so a fresh page load has nothing to reuse. Reloads within a session happen after a write, when the data did change.
- **121. Delta sync.** Same reason as 117, plus an `updated_at` and a deletions table on every collection. It only pays off with an offline library, so it belongs to the PWA (31) if that is ever built.
- **125. Near-limit warning.** The limits are abuse guards far above a real library, and a bulk import already reports what didn't fit (`overLimit`).
- **126. Watchlist auto-tidy option.** The Unwatched filter already gives the queue view. A second behavior behind a setting would have to hold on every mark-watched path.
- **127. Library changelog export.** Adds per month are already in the exports' timestamps; removes aren't stored anywhere, so half of it can't be built.

B4 (reviewed 2026-12-07):

- **51. Quiet hours.** The bell is a count inside an open tab: it makes no sound and sends nothing. There is nothing to silence until Web Push exists.
- **134. Snooze a person.** Role scopes (128) cut the noise at its source, and unfollow and follow again is two clicks.
- **135. Group the bell.** One person filling a 30-item window is rare, and rarer after 128.
- **137. Web Push.** Needs the scheduler (27), a service worker (31) and VAPID keys to deliver what the bell shows on the next visit anyway. Part of the PWA if that is ever built.
- **138. Birthdays and anniversaries.** A second per-person cache (details) for a line of trivia.
- **139. Follow lists in backup and share.** The backup already carries `followed.csv`; importing from pasted TMDB links is a niche path around it.

Also from 130: electing one leader tab over `navigator.locks` and `BroadcastChannel` (pausing hidden tabs gets the same result).

B5 (reviewed 2026-12-07):

- **52. Predict your own rating.** Asks for a guess at the moment of adding, on every title, to feed one calibration number. A new stored field (and backup column) for a novelty few would keep up.
- **53. "You'll probably hate this".** Spends TMDB calls and a section on titles the user shouldn't watch.
- **54. Recommendations by time of week.** Needs far more watches per weekday and hour than one library has to say anything. 145 and "Tonight" (11) cover "what fits now" with a plain filter.
- **144. Your taste clusters, visible.** The clusters already show as "Your Taste: …" sections. They are recomputed by KMeans on every refresh and have no stable identity, so a rename or a hide has nothing to attach to.
- **147. Familiar ↔ adventurous dial.** A tuning knob over sections that mostly don't exist yet (146).
- **148. Recommendation hit rate.** A measurement with no reader: there is no ops page (39), and on a small server the numbers are noise.
- **150. "People here also loved".** Needs many users per server.
- **151. Seasonal sections.** Assumes a hemisphere and a culture from the date, and hard-codes TMDB keyword ids.
- **152. Rating scale insights.** `ratingHabits` already reports the average offset from TMDB and the distribution chart shows how the scale is used.

Also from 140: counting a dismissal against its genre family (one "no" is about the title, not the genre).

B6 (reviewed 2026-12-07):

- **56. Activity log with undo.** Undoing a write days later runs into everything done since (the title added again, rated, moved to a list), so each undo needs conflict rules. The undo toast (17) covers the slip just made, and backup diff (55) covers "what did I remove".
- **154. Housekeeping step.** Nothing to clean: `_record_login_failure` already deletes every expired `LoginFailure` row on each recorded failure, `seen_items` is capped at `MAX_SEEN_ITEMS` when written, and a replaced or removed avatar file is deleted on commit.
- **155. Library health check command.** A report with no reader: rows above a limit stay by design, blank titles already show as "Untitled (#id)", and the user-facing half is "Fix my library" (15).
- **157. One event log.** A foundation whose dependants don't need it: the diary (20) is user data (edited, backed up, restored), not an append-only log with retention; Stats rhythms (19) read `entry_local`; and 56 is dropped. It would add a write beside every library write and bulk import.
- **158. Owner export/import commands.** A second, Python implementation of the backup format that `backup.ts` owns, to be kept in step on every format change. A locked-out owner is recovered with `manage.py changepassword`, and an account moves between instances through the browser's own backup and restore.
- **159. Squash migrations.** No measured problem: the migrations run once per pytest run, and four of them carry `RunPython` steps a squash has to carry by hand. Measure the test-database setup first if the suite ever feels slow.
- **160. Monthly library snapshots.** Needs the scheduler (27) and server-side storage per user per month, for what a downloaded backup plus 55 already gives.
- **161. Anonymized dev copy.** There is no live deployment and no other people's data to scrub; the demo seed (58) gives a realistic library.
- **162. Normalized library titles.** Rewrites four tables, their serializers, the bulk paths and the backup for a saving that snapshot refresh (122) gets with one patch per stale row.

Also from 154: a sweep for orphaned avatar files (only a crash between the file write and the commit can leave one). From 156: moving the metadata columns off `WatchedEntry`.

B7 (reviewed 2026-12-07):

- **60. Startup self-check page.** A misconfigured setting raises `ImproperlyConfigured` while Django loads its settings, so there is no app left to serve a page; it would take a second, settings-free server. The error already names the variable, and compose shows the container as unhealthy. Problems that survive startup are 165's.
- **163. One `startup_tasks` command.** The two step lists are three lines each and a test already keeps them equal. A wrapper command still has to start each step as its own process to enforce a timeout, so it adds a layer (and one more Django start) to save those lines.
- **164. Secrets from files.** On a single self-hosted box whoever can run `docker inspect` can also read the secret file. It would add a second source for six settings to the fail-closed rules and their tests.
- **166. Throttle rates from env.** No deployment has shown a wrong rate; when one does (token refresh on the shared anon bucket was the one case), fixing the default fixes it for everyone. Ten more variables in `.env.example`, some of which loosen sign-in limits.
- **167. JSON logs and request ids.** For a log aggregator the stack doesn't have. On a small server the traceback next to the timestamp is found by reading the log.
- **169. Warm-up for likely users first.** `last_login` is written only by a password sign-in, and a session kept alive by token refresh never updates it, so "inactive for 90 days" would skip people who use the app daily. A stale row is refreshed anyway when its owner opens the app.
- **170. Feature switches.** The budgets, deadlines and backoffs already bound what the TMDB-heavy features cost. Every switch is a second state for each page to handle, and `/api/config/` is one more app-wide call in every e2e base mock.
- **171. Typed settings with generated docs.** A rewrite of a `settings.py` that works and is covered by tests (`test_app_config`, `test_settings_fail_closed`), to generate a file a test already checks.
- **172. Backward-compatible migration check.** Only matters for rolling or blue-green deploys. The stack is one backend container that migrates at boot and then starts.
- **173. Graceful drain.** A background thread killed mid-batch already leaves nothing wrong: each title's write stands alone, a result is saved in one transaction, and a leftover `refreshing_since` stamp expires after `REFRESH_STATUS_WINDOW`.

Also from 165: printing every setting's source (it needed 171). From 168: `WEB_THREADS` and pool sizes derived at startup (the pins exist so those numbers can't drift).

F1 (reviewed 2026-12-07):

- **175. Offline awareness.** `navigator.onLine` says nothing about reaching this server: a LAN instance works with the internet down, and a captive portal counts as online. Identical error toasts are already deduped, and the hidden-tab pause (130) stops most background polls.
- **176. Resumable library loads.** A page is 500 rows, so a real library is one to four requests, not forty. The interceptor already retries a GET once after a 500, and a failed load keeps the previous list and offers Retry.
- **177. Refresh before expiry.** Saves one 401 round trip an hour, and adds a second refresh trigger (a timer in every tab, throttled in hidden ones) beside the interceptor, which is the one refresh path on purpose.
- **178. Refresh token in an httpOnly cookie.** A script running on the origin can still call the refresh endpoint and use the access token while the page is open; what it loses is the token after the tab closes. For that it rewrites the cross-tab refresh (rotation adoption, session-changed checks, logout), and a `Secure` cookie is never stored on an instance reached over plain HTTP on a LAN. The enforced CSP (`script-src 'self'`) is the control against the script getting there.
- **179. Typed client from an OpenAPI schema.** The views are function-based and several build their answers by hand (Stats, recommendations, notifications), so a generated schema is only right where each view is annotated. The DTO comparison in `test_e2e_mock_shapes` already fails on drift, without a new pinned dependency.
- **180. Abort on leave.** Aborting in the browser doesn't stop the Django thread, which runs the request to its own deadline, and a finished proxy call fills the cache for the next visit. Superseded answers are already dropped.
- **181. Library store with selectors.** No measured slowness: a library page is at most 96 cards, and a write re-renders the cards on screen once. A rewrite of the hooks that carry the session, inflight and reload rules; profile a full Watchlist page first if it ever feels slow.
- **182. Client error reports.** On a self-hosted instance the person who sees the crash is the person who reads the console. A new endpoint that writes client-chosen text into the server log is one more thing to throttle and redact.
- **183. Mock-API dev mode.** A third copy of the API mocks (after the two e2e suites) and a new dependency, to avoid starting a backend that `npm run dev` starts anyway. The demo seed (58) gives real data to look at.
- **184. Account switcher.** Keeping several accounts' refresh tokens on a shared computer lets anyone there switch into any of them without a password, and it undoes "one tab, one account". Household use is the parked profiles question.
- **185. API version header.** API changes are additive, `index.html` is `no-cache`, and the new-version notice (220) tells a long-open tab to reload before it meets a changed endpoint.

F2 (reviewed 2026-12-07):

- **190. Date format preference.** `dd-mm-yyyy` everywhere is a decision, made so a date reads the same on every device. A preference adds a fourth device setting and a second format to every date assertion in the tests.
- **191. Relative dates.** The exact date is already on the card. "2 days ago" needs its own day-boundary rules per zone and goes stale in an open tab.
- **192. Import parsing in a Web Worker.** No measured freeze: a real backup is hundreds to a few thousand rows, and JSZip already reads asynchronously. A worker needs a second, non-worker path for Jest. Time a 20,000-row restore first.
- **193. A small resource hook.** Replaces load patterns that work and are pinned by tests (request ids, `guardedReload`, `usePaginatedFetch`'s restore modes) with a new abstraction or a query library that has its own cache to keep out of the session rules.
- **196. Hook docs from tests.** A generated page nobody reads beside CLAUDE.md, which is the file the rules are followed from.

Also from 63: typed phrases like "last friday". From 194: react-window.

---

## Done

Built ideas keep their numbers, so references from BUG_BACKLOG, CHANGELOG and the follow-ups above still resolve.

### Features

1. **Spoiler shield** (0.30.0, `spoiler-shield`, archived 2026-10-21). `EpisodeGuide` hides episodes past your `EpisodeProgress`; hidden content is left out of the page rather than blurred. Follow-ups: 1a, 1b.
2. **Rating queue** (0.32.0, `rating-queue`, archived 2026-11-03). `/watched/rate`: batch quick-rate of watched, unrated titles with a 1–10 tap.
3. **Hot takes and rating habits** (0.33.0, `rating-hot-takes`, archived 2026-11-03). On Stats: biggest gaps between your rating and `vote_average`, contrarian score, guilty pleasures, average offset from TMDB. Follow-up: 3a.

Features 2 and 3 were reviewed and fixed before release (BUG_BACKLOG item 64).

### B1 Auth & account (0.34.0, 0.35.0 and 0.36.0, 2026-12-08 to 2026-12-09)

All B1 ideas in one list: the module brainstorm (40–42), the first deep dive (77–92) and the second pass (94–104), each checked against the code on 2026-12-07. Eleven stayed, one was merged into 57, and sixteen were dropped (see "Dropped after review"). Nine were built in 0.34.0 and 0.35.0, plus 42's step 1, and moved to Done; 42 step 2 (reworked from invite codes to invite by mail, built as `invite-by-mail`) and 95 (built with 141 part 1 as `taste-seed`), both in 0.36.0, are done too; no B1 idea is open. Grounded in what B1 already has: every refresh token recorded in `OutstandingToken` (rotation + blacklist on), `_revoke_all_refresh_tokens`, the `LoginFailure` per-username lockout with `Retry-After`, background mail with change notices on email/username edits, Django's reset-token generator and the TMDB connect flow. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else. Within a priority, smallest first.

Moved from the B1 deep dive with their notes. The 0.34.0 ones were reviewed and fixed before release (BUG_BACKLOG item 65). 42 step 2 (invite by mail) and 95 were built later, in 0.36.0, and cleaned up before release (BUG_BACKLOG item 67).

79. **Lockout wait and way out on the sign-in page** (S, frontend only). Built as `lockout-help` (0.34.0, archived 2026-12-08; with 101). The per-username limit is 20 failures in an hour (`LOGIN_FAILURE_LIMIT`, `LOGIN_FAILURE_WINDOW_SECONDS`), but the page answers every 429 with "wait a moment". Read the 429's `Retry-After` (both the per-username limit and DRF's `LoginThrottle` send it), show "try again in 43 min", and point to "Forgot password?": a password reset already clears the `LoginFailure` row, so the real owner has a way past a lockout someone else caused. Don't disable Sign in: the limit is per username, and the user may have typed the wrong one.
82. **Backup before delete** (S, frontend only). Built as `account-safety-net` (0.34.0, archived 2026-12-08; with 100). The Danger Zone tab has only the password field and a confirm, while the backup export sits on the Data & TMDB tab of the same dialog. Add "Download a backup first" above the password field, on the same handler and the same `exportBlocked` rule (no backup when a part failed to load). Deletion is instant and permanent, so this is the cheap safety net.
42. **Registration modes** (S, then S). Step 1 built as `registration-modes` (0.34.0, archived 2026-12-08); step 2 built as `invite-by-mail` (0.36.0, archived 2026-12-09). Registration is open to anyone who can reach the server, guarded only by `RegisterThrottle`; on an instance exposed to the internet every stranger's account spends the TMDB quota. Step 1: an env flag `REGISTRATION=open|closed` (through `backend/.env.example`). Closed makes `register` answer 403 and accounts come from a management command; the sign-in page hides "Create account" from a small public config answer (never a build-time flag, or the image must be rebuilt to change it). Step 2 was reworked from invite codes to invite by mail and built as `invite-by-mail` (0.36.0): `create_account --email … --invite` mails the reset link as a "set your password" link, and a completed reset marks the address verified.
81. **TMDB connection health** (S–M). Built as `tmdb-connection-health` (0.34.0, archived 2026-12-08). `_sync_to_tmdb` only logs a failure, and `tmdb_auth_status` answers from `bool(session_id)` without asking TMDB, so a session revoked on TMDB's side shows "Connected" while ratings drift. On a rating sync, tell a rejected session from a rejected server key by TMDB's own `status_code` in the body (both are HTTP 401; marking on any 401 would disconnect every user when the key is wrong), set a "needs reconnect" flag on `TMDBProfile` (keep the stored session until the user reconnects or disconnects), and show "Reconnect TMDB" in Edit Profile. A session no key can read already comes back `""` and shows as not connected, which is enough. Needs a migration and a live TMDB check for the two error bodies.
77. **Signed-in devices, sign out others** (M). Built as `signed-in-devices` (0.34.0, archived 2026-12-08). Stamp two claims on the refresh token at sign-in and register: a session id and a coarse device label (browser + OS from the user agent, no IP). Rotation copies claims, so each session's live `OutstandingToken` row carries them. Edit Profile lists the live, non-blacklisted rows (label, signed in, last refreshed, "this device") and can end one or all others by blacklisting. An ended session stops at its next refresh, up to 60 minutes later (the access token lifetime), the same as after a password change today; say so in the UI. A lost phone today can only be cut off by changing the password. Sessions from before the change have no label and show as "Unknown device".
94. **Pull my TMDB library on connect** (M). Built as `tmdb-library-import` (0.35.0, archived 2026-12-08; never run against a real TMDB account; For You uses it since `taste-seed` built 141 part 1). The connect flow stores a session but only pushes ratings to TMDB. After connect, offer a one-time import of the TMDB account's rated movies/TV and its watchlist. The session never reaches the browser, so this is a backend endpoint, not a proxy call: it reads the account id from TMDB `/account`, then returns one TMDB page per request under `call_with_deadline`, and the browser loops (paced) and writes through the existing bulk endpoints. No scale decision is needed: both sides use 0.5–10 in half steps. TMDB gives no watch date, so rated titles arrive as ratings only, and recommendations read only `WatchedEntry` (no watched titles means no sections). To make the import show up in For You, recommendations must also seed from rated-but-not-watched titles: that is part of 141, which 95 needs too. The reverse direction is 120.
101. **Lockout alert to the owner** (S). Built as `lockout-help` (0.34.0, archived 2026-12-08; with 79). When a username reaches the `LoginFailure` limit, mail the owner once per window: "someone tried your password 20 times", with the way to reset. Send it only on the failure that reaches the limit (the upsert returns the new count), in the background like the reset mail, so the response says nothing about whether the account exists. The owner is the only one who doesn't see the lockout unless they try to sign in. Needs a working mail backend; better after 88.
88. **Soft email verification** (S–M). Built as `verify-email` (0.35.0, archived 2026-12-08). No verification today, so a typo'd address sends reset links and change notices to nobody, or to a stranger who can then take the account over through reset. Send a confirm link after register and after an email change, show "unverified" with "send again" in Edit Profile, never block sign-in. The new URL carries a token: it needs the nginx `redacted` log entry and the `$referrer_policy` entry, plus its own throttle scope. Worth building before 78 and 101, which mail the address on file.
100. **Replace my library** (S–M). Built as `account-safety-net` (0.34.0, archived 2026-12-08; with 82). Watched, the watchlist and list items each have a clear; ratings, follows and episode progress don't, and imports only add. So undoing a wrong import, or going back to a backup, means deleting the account. One password-gated "clear everything" (all six collections in one transaction, one recommendations refresh at the end, the backup offered first as in 82), which Import All can then follow to restore a backup exactly.
78. **"This wasn't me" link in change notices** (M). Built as `undo-account-change` (0.35.0, archived 2026-12-08). Changing the email or username needs the current password, so a notice the owner didn't cause means someone else knows the password, and the notice only says "reset your password and contact support" (there is no support, and after an email change the reset goes to the new address). Add a signed, expiring link (own signer, bound to the user, the old email and the current password hash, so it dies once used) that puts the old email back, revokes every session and mails a reset link to that address. Same token-URL rules as 88. Needs a working mail backend. Fix the notice text now, with or without the link.
95. **Taste seed after sign-up** (M). Built as `taste-seed` (0.36.0, archived 2026-12-09) together with 141 part 1 (rated-but-unwatched titles seed recommendations, "Because you rated …"). Built as `/welcome`, using the shared rating dialog rather than a 1–10 tap row, with no Profile flag. A new account has an empty For You until it logs titles. After register, one skippable step: "pick 5 you loved" from a popular-titles grid, saved as ratings. Ratings alone seed nothing today (`_compute_for_you` returns no sections without watched titles, `_compute_personalized` needs three), and marking the picks watched would invent watch dates that Stats then counts. So it depends on 141, which makes recommendations seed from rated-but-not-watched titles. Referenced by 204. Rechecked 2026-12-08 (still true: `_compute_for_you` returns `[]` with no `WatchedEntry`, `_compute_personalized` needs three usable watched rows). Build it in the same change as 141 or right after, since without 141 the step saves ratings that show nothing. Each pick is scored with the rate page's 1–10 tap (reuse `RateQueuePage`'s buttons), never a fixed "loved" score: Stats' average and distribution count every rating, so an invented 8 would skew them (hot takes need watched titles and are unaffected). Rated picks are excluded from For You as seen, which is right. Skippable, shown right after sign-up (once per account by nature, so no flag), and reachable later from For You's empty state (204). Proposed 2026-12-08 as `taste-seed` together with 141 part 1.

### B2 TMDB access (0.37.0, 2026-12-09)

All B2 ideas in one list: the module brainstorm (43–45) and the deep dive (105–116), each checked against the code on 2026-12-07. Four stayed, one was merged into 15, and ten were dropped (see "Dropped after review"). All four were built in 0.37.0 and reviewed before release (BUG_BACKLOG item 68); no B2 idea is open. Grounded in what B2 already has: the proxy's per-path TTL cache with `X-Cache`, its path allowlist and `PROXY_DEADLINE_SECONDS` on its own pool, the one shared `requests.Session`, `call_with_deadline`, the per-user daily `tmdb_budget` and the redacting logger. P1 = high value for low effort, P2 = worth it but bigger or dependent on something else. P1 is in build order: 111 makes the cache rows small, 43 keeps them longer, 106 decides when to stop asking TMDB.

111. **Trim oversized appended parts** (S–M). Built as `trim-detail-answers` (0.37.0, archived 2026-12-09). A detail page asks for `images`, `reviews` and credits in one appended call. The page shows ten backdrops and no posters, but the proxy stores and sends every image entry TMDB has (hundreds for a popular title), and `/api/` is served without gzip (BREACH), so all of it crosses the wire uncompressed on every visit, cached or not. Per path (`movie/<id>`, `tv/<id>`), cut `images.backdrops` to what the page shows and drop `images.posters` and `images.logos` before caching and answering. The shape guards in `appended.ts` already accept shorter arrays; `MarkWatchedModal` shares the same call and reads none of these. Measure a popular title's body before and after, and keep the live drift check's `append_to_response` copy in step.
43. ★ **Serve stale cache when TMDB is down** (M). Built with 106 as `tmdb-outage-fallback` (0.37.0, archived 2026-12-09; review changed retention to search fresh-only, lists 1 day, the rest 7 days). Today a TMDB failure is a `502` even when the proxy fetched the same answer yesterday, and some networks reset a good share of connections to TMDB. An expired cache entry can't be read back (both cache backends delete it), so store each answer as `{fetched_at, data}` with a long lifetime (7 days), treat it as fresh for the path's current TTL, refetch after that, and on a failed refetch answer the old copy with `X-Cache: STALE`. Raise the `tmdb` alias's `MAX_ENTRIES` (2,000 in production) to match the longer lifetime, which is why 111 comes first. The TMDB client reads the header once, in one place, and the shell shows one "TMDB unreachable, showing saved data" notice, not one per page. Per-user paths (`account`, anything with a session) stay uncached.
106. **Circuit breaker** (S–M). Built with 43 as `tmdb-outage-fallback` (0.37.0, archived 2026-12-09; review made it need failures on 3+ paths). In an outage each proxy call holds a request thread for up to `PROXY_DEADLINE_SECONDS` (20 s). A browser opens about six connections per origin, so one page's stalled TMDB calls also hold back that user's own library calls behind them. After N consecutive connection errors, timeouts or `5xx` answers (never a `404` or `429`), the proxy stops calling TMDB for 30 s: it answers stale (43) when it has a copy, else `503` with `Retry-After`, then lets one probe through. State is per process and lock-guarded, like the other module-level state. The backend's own TMDB calls keep their existing backoffs.
112. **Budget you can see** (S). Built as `tmdb-budget-notice` (0.37.0, archived 2026-12-09). `tmdb_budget` grants 1,000 title fetches per user per day, and a short grant is silent by design. After a large import (a 20,000-title library takes 20 days to fill) Stats and Recommendations show thin genres with no reason. When titles still wait for metadata and today's grant is spent, the Stats response says so and both pages show "details for N titles are still being fetched; more tomorrow". One read of the `TmdbTitleBudget` row, no new TMDB call. Matters more once imports from other services (14) exist.

### Module review sweep (2026-10-30 to 2026-11-03)

Every module in the Modules table was reviewed with `/code-review high` (plus `/security-review` where risk was high) and its high and medium findings fixed, one BUG_BACKLOG item per module. Workflow: BUG_BACKLOG "Module sweep". Run in risk order: B1 → F1 → B3 → B2 → I1 → B7 → B4 → F2 → F3 → B6 → B5 → F4 → F5.

| Module | Security risk | Backlog item | Change | Version |
|---|---|---|---|---|
| B1 Auth & account | high | 50 | `fix-auth-sweep-b1` | 0.31.1 |
| B2 TMDB access | high | 51 | `fix-tmdb-sweep-b2` | 0.31.2 |
| F1 API, auth & session | high | 52 | `fix-session-sweep-f1` | 0.31.3 |
| B3 Library CRUD | high | 53 | `fix-library-sweep-b3` | 0.31.4 |
| I1 Deploy & CI | high | 54 | `fix-deploy-sweep-i1` | 0.31.5 |
| B7 Config & startup | high | 55 | `fix-config-sweep-b7` | 0.31.6 |
| B4 Social & notifications | med | 56 | `fix-social-sweep-b4` | 0.31.7 |
| F2 Hooks & utils | med | 57 | `fix-hooks-sweep-f2` | 0.31.8 |
| F3 Pages | med | 58 | `fix-pages-sweep-f3` | 0.31.9 |
| B6 Data layer | med | 59 | `fix-data-sweep-b6` | 0.31.10 |
| B5 Recommendations & stats | low | 60 | `fix-recs-sweep-b5` | 0.31.11 |
| F4 Components | low | 61 | `fix-components-sweep-f4` | 0.31.12 |
| F5 Shell & theme | low | 62 | `fix-shell-sweep-f5` | 0.31.13 |

Left over (none is a known open bug; BUG_BACKLOG "Open: none"):
- **B4 post-fix review** (optional). Social & notifications never got its own post-fix `/code-review`: it was started and stopped, and F2's review covered only part of it.
- **Deploy checks.** I1's Docker parts and gunicorn `gthread` were only checked statically. CI's `docker` job and the first real deploy confirm them (resolver after a backend recreate, healthcheck, background startup steps).
- **One TMDB fetch per watched title per refresh** (M, BUG_BACKLOG "Deferred"). `_fill_media_cache` and `backfill_entries` each fetch the title and take a budget unit; one appended details call could fill both stores.

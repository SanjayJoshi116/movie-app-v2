## Context

Data already in the app: the watched, watchlist and ratings contexts (with `hasLoaded`), `countUnrated` (`ratingQueue.ts`), the notifications provider's items (one poller), watchlist pins (`pinnedAt`), `entry_day`'s frontend twin (`formatDateInTz` rules). Not yet loaded on a page: episode progress (`GET /episode-progress/`, ordered `-updated_at, -id`, paginated, rows carry only show id, season, episode) and stored recommendations (`GET /recommendations/for-you/`, which starts a background refresh when the row is older than 12 h, unless backing off or already computing). `/` redirects to `/movies`; `postLoginPath`'s `DEFAULT_PATH` is `/movies`. The sidebar is flush at 1366×768.

## Goals / Non-Goals

**Goals:** one glance at what's next, with every strip linking to the page that owns it; no new backend endpoint.

**Non-Goals:** customizable or reorderable strips, Up Next (idea 13), Tonight (11), a "trending" strip (the Movies grid is one click away), notifications marked seen from Home (the bell owns that).

## Decisions

- **Name:** `PersonalHomePage.tsx`, route `/home`, title "Home". `HomePage.tsx` (the Movies grid) keeps its name to avoid churn across its tests and Back-restore code.
- **Continue watching:** `getEpisodeProgressPage(page_size=12)` (one page, not `fetchAllPages`), drop shows in the watched history, take 6, then `fetchTVDetails(id)` for each through `sharedGet` (the same appended request the TV page makes, so opening the show afterwards is a proxy cache hit). A show whose details fail is shown as "TV show #id" with a placeholder poster rather than dropped. The link is `/tv/<id>?season=<n>`, which already opens the episode guide on that season. Waits for watched `hasLoaded`.
- **New from people you follow:** `useNotifications()` items, first 8, through `CardLink`. Home never starts the lazy followed-people fetch (it reads notifications only).
- **For You:** `getForYou()`; `status` other than ready, or no non-empty section → hidden. The request id pattern drops a superseded or post-sign-out answer. Dismissed and watchlist titles are already filtered at serve time.
- **On this day:** `onThisDay(watched, now)` in `src/utils/onThisDay.ts`: an entry's day is `isoDateInTz(watchedAt, watchedTz)` (the device's zone when blank), today's is `localISODate(now)`; match month and day, earlier year; years-ago label from the difference. 29 February watches show on 28 February in non-leap years. Newest first, up to 8.
- **Strip shell:** `HomeStrip({ title, to, loading, error, onRetry, children })`, a horizontal scroll row of `POSTER_THUMB_URL` posters (`w185`) with `CardLink`s, `PosterPlaceholder` for missing posters, and a heading per strip (`h3` under the page's `h2` greeting, the level every page title uses), each strip a labelled `section` region. No JS width checks: the row scrolls with CSS `overflow-x: auto` and scroll snapping.
- **Routing:** `/` → `<Navigate to="/home" replace />`; `DEFAULT_PATH = "/home"`. The sidebar highlights no entry on Home (no menu row); on phones, Home being in the More drawer highlights More there, like every drawer page.
- **Nav:** the sidebar wordmark (both the full and the compact logo) is wrapped in a `Link` to `/home` with an accessible name "CINE DB home"; the BottomNav More drawer's first `Link` is Home. No sidebar height change: the logo row exists already.

## Risks / Trade-offs

- [Home visits refresh stale recommendations more often than For You visits did] → the read is the same coalesced, backoff-respecting call; it only computes when the stored row is older than 12 h.
- [Up to 6 TV detail calls per Home visit] → shared in flight, proxy-cached for 6 h, well under the per-user proxy throttle.
- [E2E tests that land on `/` now hit Home's calls] → Home's requests get base mocks (episode progress page, for-you) in `mockAuthedBase` and `mock_base_django_routes`, so no test fails on an unmocked call; tests asserting `/movies` after sign-in are updated.

# CLAUDE.md

Rules for working in this repo that the code doesn't show at once. Rules only; the detail lives elsewhere:
- `CLAUDE_HISTORY.md`: the long form of every bullet here (exact limits, edge cases, what broke before), mostly under the same bold names (Stack, TMDB and Docker ones are in three long bullets there). **Before changing an area, search it for the bullet name or symbol** (lines are long; don't read it whole).
- `README.md`: features and structure. `docs/ARCHITECTURE.md`: design rationale.
- `docs/BUG_BACKLOG.md`: known open bugs. Check it before re-auditing, and keep its status table current when a change is proposed or archived.

Keep this file lean: a new rule is one or two sentences here, its story goes in `CLAUDE_HISTORY.md` or `docs/ARCHITECTURE.md`.

## Stack
- Frontend: React 18 + TypeScript (strict) + Ant Design 5, CRA, React Router 7 (`react-router`, transitions off; tests render through `TestRouter`), Framer Motion, Recharts. Node 22.
- Backend: Django 5.2 LTS + DRF + PostgreSQL, JWT auth (simplejwt).
- **Running**: `npm run dev` starts React (3000) and Django (8000). `scripts/run-django.js` takes the interpreter from `DJANGO_PYTHON` (shell, then root `.env`). Use that same interpreter for any `manage.py` command, with `DEBUG=True` set, never base Conda (it has Django 6.0). Never put a machine path in `package.json`.
- **Startup order** (`backend/start.py`, mirrored in `docker-entrypoint.sh`): the server starts first, then the bounded best-effort steps. Change both lists together (`test_startup_warmup`), and never let a TMDB call block boot.
- **Dev API traffic is same-origin** through CRA's `proxy`; clients use relative URLs. Don't go back to `http://${hostname}:8000`. Scripts that call Django directly use the IPv4 loopback address, not `localhost`.

### TMDB
- **One session**: every backend TMDB call goes through `tmdb_client._request` (shared `_session`), never bare `requests.get()`. Tests patch `tmdb_client._session.request` or `tmdb_proxy_views._session.get`.
- **Budgets**: an endpoint that waits on TMDB runs each call through `tmdb_client.call_with_deadline(...)`, and a test pins calls × deadline under the gunicorn `--timeout`. The callable runs on a pool thread, so HTTP only. Work nobody waits for goes on commit in the background, after the local change.
- **Proxy** (`tmdb_proxy_views.py`): plain paths only; TMDB's `401`/`403` become `502`, never `401`; per-user requests (`session_id`, `account`, `authentication`) bypass the cache; a failed refetch serves the saved copy as `STALE`; a circuit breaker answers `503` + `tmdb_unavailable`.
- **Caches**: bulky or user-growable data gets its own cache alias (with its own LocMem `LOCATION`; `backend/conftest.py` clears every alias but `default`), never `default`, where culling evicts throttle counters. Bump the key version when the cached shape changes.
- **Frontend client** (`src/api/tmdb.ts`): new fetchers go through `sharedGet`, not `api.get`. It never logs out or refreshes a token. Only its interceptor reads `X-Cache` and the `503`; the shell's `TmdbStatusNotice` shows them, pages never do.
- **Route ids**: a page that builds a proxy path from a route param reads it through `useValidId()`; other code checks an id with `src/utils/tmdbId.ts`.
- **Notifications poll** (`notifications_views.py`, `social_views.py`, `show_news.py`, `company_news.py`, `watchlist_facts.py`): all sources share one deadline and `FOLLOWED_POOL`, never a per-request executor. A new per-id source is another `DeadlineFetcher`, whose `fetch_one` raises on a failure (the fetcher logs the type and saves a 404 as `not_found`); one request's sources fetch together through `fetch_groups()`. Bulky fields most readers skip go in `aside`. Mark-seen records the `seenKey`s the client sends (what the bell showed); without them (old tabs) it rebuilds the list from the cache only, through the poll's own `_all_items`, with the same expired show facts (`keep=`). A follow's credits are read only through `credits_in_scope` and `role_label`; "New from" answers only through `resolveFollowedSections()` (a failed lookup is `unavailable`, not left out). Show facts and the choice of tracked shows (`tracked_shows`) are shared with **Up Next** (`up_next_views.py`); bump `show:vN:` when the facts change.
- **Watchlist facts** (`title_facts.py`, `watchlist_facts.py`): read a watchlist title's dates, length, genres or services only through `watchlist_candidates()` and `fetch_facts()` (cache only: `facts_by_title()` over `read_cached()`), and a digital date only through `digital_release()`. The cache is shared: facts hold every region, requests name theirs, read through `RegionQuerySerializer` or `request_region()` (missing means US, blank is refused). The endpoints answer in 500-title pages (`offset`, `next`) and clients walk every page; a title TMDB doesn't know is `gone`, never unchecked. Bump `movie:vN:` when the facts change.
- **TMDB credentials**: `session_id` is stored only through `EncryptedSessionField`, never in a plain field or a filter. Code using the stored session goes through `tmdb_connection.py`. Log only the exception type around calls carrying `session_id`, `guest_session_id` or `request_token`.
- **Library import and rating push**: the browser loops one page or small batch per request; the TMDB import writes only after reading everything, through `bulkImport()`. File imports that look titles up (IMDb) go through `runImport()` (`importRunner.ts`), which writes each batch as it goes. The push never deletes or changes a TMDB rating the app doesn't have.

### Docker production stack
- The container is non-root with `/app` read-only; only `/app/media` is writable. Tests and dev-only files aren't in the image, so runtime code never imports them.
- Security headers and the CSP live in `nginx.conf`. A new external origin must join the CSP (dev has none, so it only breaks in production). Never put `add_header` inside a `location`: it drops every inherited header. Keep `proxy_pass` on `$backend_upstream`, `INLINE_RUNTIME_CHUNK=false`, and `gzip off` for `/api/` and `/media/`.
- A route carrying a token in its URL needs entries in nginx's log-redaction maps and the `$referrer_policy` map.
- A new env var in `settings.py` goes into `backend/.env.example`; booleans use `_env_bool`. One required with `DEBUG` off also goes into `scripts/setup.py`, CI's `check --deploy` step and the `PROD` dicts of `test_settings_fail_closed.py` and `test_production_rendering.py`.
- Settings are fail-closed: `DEBUG` defaults off and `ALLOWED_HOSTS` must be explicit. Don't flip the default or move pytest's `DEBUG` out of `pytest_dev_env.py`.
- Trust `X-Forwarded-Proto` only through `TRUST_FORWARDED_PROTO`, set only in `docker-compose.tls.yml`.
- The db password lives only in `.env.db`. There is no Django admin; don't add it back.
- gunicorn is `gthread`: only `WEB_WORKERS` is configurable; threads and `--timeout` stay literal. Module-level state must be lock-guarded or a harmless cache. The TMDB pool sizes stay at least the thread count.
- A new volume holding user data joins `backup.sh` and `restore.sh`. `manage.py doctor` is read-only and never prints a secret; new checks keep that and stay bounded.

## Frontend conventions

### Pages, routes and navigation
- **Page titles and announcements**: every page calls `usePageTitle(name, { loading })`; detail and person pages use `detailPageTitle()`. Keep `<Routes>` and its `<Suspense>` keyed on the pathname, inside `AnimatePresence`: a boundary outside the key keeps the previous page mounted (titling the tab) while a lazy page loads.
- **Route pages load through `lazyPage`**, never bare `React.lazy`.
- **Route guard and boundaries**: each route element has its own `ErrorBoundary`. Use `isAuthOnlyPath()` / `isPublicLinkPath()`, never a pathname compare; a new token route joins `PUBLIC_LINK_PATHS`. Return-after-sign-in paths are read only through `postLoginPath()`, which keeps them on this site. Type-check `location.state` in shell render. Crash text comes only from `crashReport()`.
- **Back**: `goBack(navigate, …)`, never `navigate(-1)`.
- **Values read from the address**: `parseIntParam` / `pickKey` (`src/utils/queryParams.ts`). Links from other sites are read only through `parseTitleLink()` (**Links from other sites**).
- **Cards that open a page are `CardLink`s**: never a clickable `div`. The whole card is the link only when it has no buttons; otherwise only the poster is. Click-time state goes in `onNavigate`. Other links follow suit with `href` + `isPlainClick()`. A whole-card link takes no `label`: its text names it (image `alt=""`, placeholder `aria-hidden`).
- **Nav**: entries are real links, highlighted through `navSection()`; icon-only controls use `useFlashTooltip()` (**Nav icon tooltips**).
- **Browse filters and Back restore**: genres through `genresFor()`, discover-or-category through `hasActiveFilters()`, params through `filtersToTMDBParams` (vote floors live in `src/constants/discover.ts` and `test_tmdb_live.py`). Applied filters, genres and sort live in `App.tsx` and reset during render, never in an effect. `FilterPanel` is a draft that commits once on Apply, the **Adult content toggle** included (its only copy). Browse → detail calls `stashReturnState()` first.
- **`usePaginatedFetch`'s `restoredState` param and its StrictMode trap**: keep the `inflightRef` guard armed at load start. `fetchPage` must be memoized, or it refetches forever.
- **Home** (`PersonalHomePage.tsx`; `HomePage.tsx` is the Movies grid): strips reuse data the app already holds and mount only once the library contexts settle. Continue watching and `/up-next` share `fetchUpNext` and `upNextNote()`; the server judges the status. A view of several shows' progress reloads through `useEpisodeProgressChanged()`.

### Shared components and hooks
- **Detail-page sections**: movie and TV pages share `DetailHeader` + `useTitleActions`, `SectionHeader`, `WatchProviders`, `MediaCardGrid`, `ReviewsSection`, `TrailerEmbed`; fix the shared one, never inline a copy. Everything loads in one `append_to_response` request read through `src/utils/appended.ts`; a new section adds a part, and may need a higher limit in the proxy's `trim_detail`. Genre-filtered grids use `filterByGenreOverlap()`.
- **Library item cards**: use `LibraryItemCard`, `PersonCard`, or `MediaCard` (movies and TV, props from `toMediaSummary()`); never hand-roll a poster grid. Show stored titles through `mediaLabel()`; the library hooks' single adds send that label themselves (the server refuses a blank title). Action buttons are icons that name their title, in a row that wraps. Keep `LibraryItemCard`'s wrapper at `height: "100%"`.
- **Keyboard grids**: a new poster grid renders through `MediaGrid` or `MediaCardGrid`, which apply `useGridKeys`. Page key handlers guard through `src/utils/keyTargets.ts`; a new shortcut joins `KeyboardHelp`.
- **Session-kept state**: search, sort and filters kept for the tab session go through `useSessionState` (`useSessionText`, `useSessionFlag`, `useSessionChoice`), never a hand-written `sessionStorage` pair.
- **Import dialogs**: a page offering imports uses `useImportDialogs()`.
- **List-page filter bars**: `FilterBar` (chrome), `useLibraryFilters` (state; a filter that may not know passes `judge`; keep each page's `keyPrefix`, pass `getType` when the type select shows), `MediaGrid` (grid). `RecommendationsPage` stays off the last two on purpose. Text filters match through `matchesQuery()`.
- **Library pagination**: `useLibraryPagination`. **Library select mode**: `useSelectMode` + `LibrarySelectTools`, with removes through the `bulk-remove` endpoints.
- **Library snapshots**: stale titles, posters and scores refresh only through `useLibrarySnapshotRefresh`, and missing posters in bulk through `LibraryRepair`, never a per-collection PATCH.
- **List tools**: write through `saveTitlesAsList()`, never one `POST` per title. Merge deletes its source only when every title is in.
- **Ranked lists**: `position` is written only on the server, gapless, under the list's lock (`_ranking` in `lists_views.py`). A path that copies or restores a ranked list creates it `ranked` first, then adds in rank order. Every bulk add to a list goes through `addTitlesInOrder()`.
- **Item notes** (watchlist and list entries): any path that copies or restores an entry carries its `note` (Duplicate and Merge through `keepNotes`, Undo, CSVs and backups); bulk adds are create-only, so a restore never changes an existing note. Save as list carries none. A note write for an entry that is gone rejects with `EntryGoneError`, never resolves.
- **Dialogs**: `AddToListModal` (**Add to List**); `RatingModal` with `useRateTitle()` (**Rating dialogs**); `MarkWatchedModal` (**Mark as Watched**) for every "mark watched" action, unmarking stays instant unless the title has rewatches (**Rewatches**); a multi-selection uses `BulkMarkWatchedDialog`. A dialog with a write in flight can't be closed, its own Save included.
- `InfoTooltip` (**Info tooltips**), `ConfirmIconButton` for an icon button that confirms, `PosterPlaceholder` (**No-poster fallback**; never an SVG data URI or `placehold.co`), `StartEmpty` for empty library pages.
- **Search inputs**: explicit `id`, `name` (`"<page>-search"`) and `autoComplete="off"`; ids unique on the page.
- **Region**: `useRegion()` + `pickRegion()`, never `results.US`; say so in the UI when it falls back. The stored value is checked once, in `UIContext` (`toRegion()`).
- **My services**: read only through `useMyServices()`; known stores stay out through `STORE_PROVIDER_IDS`. A grid that honors "On my services" goes through `useBrowseFilters()`, so it waits or fails with the services and never shows unfiltered titles. The Watchlist's own filters (`useTonightFilters()`) judge by facts, and count what they can't judge (**Tonight filters**).
- **Spoiler shield**: anything naming an upcoming episode uses `isEpisodeHidden`; hidden content is not rendered, never blurred. `useEpisodeProgress` keeps the last known position through a reload, so a control that states or writes it checks `loading` and `error` first.

### Styling, theme, accessibility
- **Font size**: `FONT_SIZE` from `src/constants/typography.ts`, never a number (icons excepted). **Fonts**: no per-component `fontFamily`.
- **Dates**: `formatDateDMY()`, never `toLocaleDateString()`.
- **Shared UI constants**: image URLs and colors come from `src/constants/ui.ts`, color rules from `src/utils/colors.ts`, theme-dependent colors from `theme.useToken()`. No color literals or inline TMDB image URLs (Stats' chart palette excepted). A score on its rating color is a `ScoreTag`. Gold accent text and icons use `.accent-figure` or, inline, `ACCENT_COLOR` (the per-theme `--accent`), never `RATING_GOLD` (fills and badges only); idle watched/watchlist icons use `useActionIconColor()`.
- **Light/dark theme parity**: a token, component override or theme-scoped `App.css` rule added to one theme needs its sibling in the other. **Text contrast floor**: 4.5:1, pinned by `themeContrast.test.ts`. antd writes many components in `colorPrimary`: in the light theme such a component takes `brassPrimary` (`antdTheme.ts`).
- **Theme on the document**: set only through `applyDocumentTheme()`. `public/theme-boot.js` restates its rule, so change both together.
- **Forced colors** and **Reduced motion**: a control showing state by color alone needs a forced-colors rule in `App.css` and a check in `e2e/forced-colors.spec.ts`. JS animation checks `useReducedMotion()`; smooth scrolls use `useScrollBehavior()`.
- **Brand mark, account pages, links and buttons**: `Wordmark` and `AuthStage`, never a copy. Link and primary-button colors are theme tokens.
- **Avatar URLs**: `resolveAvatarUrl()`; update through `setUserData()`.
- **Responsive breakpoints**: CSS only (<768 phone, 768–991 tablet rail, ≥992 desktop), no JS width checks. Fixed-width elements use `width: "100%", maxWidth: N`.
- **Sidebar vertical space budget**: no slack at 1366×768. Measure `scrollHeight` against `clientHeight` before adding anything; footer layout stays in `App.css` classes. **Sidebar manual collapse (desktop only)** shares the tablet rail's selectors. **Edit Profile tab row width** is full at 360px: measure before adding a tab.

### State, loads and writes
- **Watched status source of truth**: `WatchedContext` only; no second watched flag. Button writes are explicit `add`/`remove`, never `toggle`. The Didn't finish shelf excludes watched titles: any path adding to either collection takes `shelf_lock`. Muted titles (notifications) and dismissed ones (For You) are separate collections, filtered through `muted_keys` and `SeedData.excluded_keys` / `_serve_sections`.
- **Rewatches** (`RewatchesContext`, `rewatch_views.py`): later viewings live beside `WatchedEntry` and never change watched status. Any server path that deletes a watch goes through `remove_watches()`, which takes its rewatches with it, and any unmark button goes through `unwatch` or `useRewatchLoss()`, which ask first.
- **Load and write feedback**:
  - Every load renders loading → `<LoadError onRetry />` → empty → content; a failure never looks empty. Infinite scroll uses `loadMoreError` + `<LoadMoreError>`.
  - Writes: `try { await x(); showSuccess() } catch (err) { showError(getApiError(err, …)) }`. Never show `err.message` or read `response.data`.
  - A removal that doesn't ask first goes through `useUndoableRemoval()` (**Undoable removals**), one behind a confirm doesn't. `showUndo` takes the title's `titleKey`.
  - Double clicks are deduped in hooks with `createInflight()`: `run(key, fn, action)`, clears through `runExclusive()`. A queued run whose session ended rejects with `SessionEndedError` and is never sent. Inside a hook, guarded wrappers call the unguarded inner functions, or they deadlock.
  - A new library collection hook builds on `useLibraryCollection`; other reloads go through `guardedReload()`. A write that can be queued reads a synchronously updated ref, not render state.
  - Requests whose input can change drop superseded answers (request id or `cancelled`; `useLatestOnly()` for file reads).
  - Clients have a default timeout; calls long by nature pass `LONG_REQUEST_TIMEOUT_MS`. Raising a server budget or `--timeout` may mean raising it.
  - Title keys come from `titleKey()`; "watched and unrated" from `src/utils/ratingQueue.ts`.
- **Session teardown and unmount-time caches**: every logout goes through `clearSession()`, before auth state clears. Caches saved on unmount use `saveSessionCache()`. After an `await`, drop the result unless `isCurrentSession(gen)`; long runs (imports) take a `sessionGuard()` and stay silent on `SessionEndedError`. Account-specific in-memory UI state resets on sign-out, during render. Refresh logic lives only in the `userApi` interceptor, and user changes only go through `AuthProvider`'s `setUser`.
- **Login/register API calls**: use `publicApi`, not `userApi`. **Failed-login UX**: keep the username, and keep 400/401, 429 and unreachable as different messages.
- **Tabs stay in step**: a new user-owned collection or write path joins `collectionsForWrite` and `CrossTabSync`, and its hook takes the `quiet` reload option.
- **Followed people / notifications are shared providers**: read only through `useFollowedPeople()`, `useNotifications()` and `useFollowedCompanies()` (**Followed studios**). The follow providers are lazy; keep them so. Changes made outside `follow()`/`unfollow()` call `reload()`. A new write that changes what the bell lists joins `NEWS_PATHS` (`src/utils/newsChanges.ts`). Names through `personLabel()` / `companyLabel()`.
- **Follow suggestions** (`suggestion_views.py`) read only cached `top_cast` rows, never TMDB (the counts are saved per user; followed and hidden people are left out per request); a cast entry may lack `profile_path`. Hidden people are a user-owned collection (**New user-owned collection**).

## Both sides
- **Whose day is it**: "today" is the device's zone (`X-Timezone`, read through `backend/userdata/timezones.py`). A past watch's day is the zone it was logged in (`watched_tz`, `entry_day`, `formatWatchedDate`). Never derive a user-facing day from a UTC instant: use `localISODate` (and `isReleased()` for whether a title is out), not `toISOString().slice(0, 10)`, and no `.date()` on `watched_at`. Bad zones fall back to UTC, never an error; only `watched/pin-zone/`, the user's own repair, stores a zone on a zone-less watch, and it refuses without one. A new custom request header joins `CORS_ALLOW_HEADERS`.
- **New user-owned collection**: joins the clear, the backup (a row in `accountParts.ts`, with `AccountSnapshot`, `diffBackup`, `pickedContents`), the Danger Zone text, cross-tab sync and `library_limits` together. **Clearing the whole library** is only `POST /api/auth/clear-library/`.
- **Imports, backups and paginated lists**:
  - Bulk endpoints use `bulk_import(limit=…)`, the client `bulkImport()` / `bulkAddListItems()`. Never one `POST` or bare TMDB call per row; poster lookups go through `lookupImportPosters`.
  - Read CSVs with the `csvParse.ts` parsers (never a line split), each column through a helper that drops a bad value for that row only, with a property in `csvProperties.test.ts`. Write them with `buildCSVString` (formula guard) and save with `downloadBlob()`. The Letterboxd export is the one exception to BOM and guard.
  - Backup format changes are additive. A new export column needs its import side.
  - Single adds go through `library_limits.get_or_create()`. Rating writes run under `_rating_lock`.
  - A paginated timestamp `order_by` needs an `-id` tiebreaker and an index in `Meta.indexes`, never in a migration alone.

## Backend conventions
- **Serializer input bounds**: hand-declared fields restate `max_length`, `choices` and ranges. Use `FiniteFloatField`, `MediaIdentityMixin` and `INT32_MAX`; read bodies through a serializer, never `request.data.get()`. A bounded column also gets a `CheckConstraint` in `Meta.constraints`, with a migration that repairs existing rows first. Test ids start at 1.
- **Bare `except Exception:` convention**: narrow to what the block can raise; a deliberately broad one carries a comment saying why.
- **Upstream failures and worker threads (backend)**: on a TMDB failure keep the old value or store nothing, never a placeholder. A 404 (`is_not_found(e)`) is an answer, not a failure. Pool workers do HTTP only; DB and cache calls stay on the calling thread. Watched metadata, blank runtimes included, is filled only through `metadata_backfill.py`, which never changes a runtime already stored. The runtime rule exists twice, `tmdb_client.watch_runtime` and `prefillRuntime`: change both, and the case table in both tests. Background title fetches first take a `tmdb_budget.take()` grant.
- **Recommendation refresh triggers**: only `request_refresh()` / `_start_refresh_if_needed`, never a new thread; polls keep `rerun_if_running=False`, and any early exit calls `_finish_refresh()`. Save through `save_recommendations()`; a branch that drops content calls `health.mark_failed()`. Read TMDB lists through `result_list()` and numbers through `finite_number()`. Genre ids are per media type: count and query them only through `genre_families.py`. "Liked" is `LIKED_ABOVE` (mirrored in `src/constants/taste.ts`); both computes share one `SeedData`.
- **Per-endpoint throttle scopes**: subclass with a `scope` and a rate in `settings.py`. Anything costing TMDB quota uses `UserRateThrottle`; `AnonRateThrottle` ignores signed-in users. Token refresh and logout keep `TokenSessionThrottle`. **Health endpoint stays unthrottled**.
- **Password checks**: any endpoint that checks the password shares the `LoginFailure` limit (`_password_gate` for password-only actions) and uses `hashers.check_password`, never `user.check_password()`. Save users with `update_fields`. A path that frees a username clears its failure row. New passwords go through the validators with the account's details.
- **Token refresh uses a custom view, not simplejwt's stock one** (`SafeTokenRefreshView`). Keep `CHECK_REVOKE_TOKEN` on, issue tokens only through `_tokens_for_user()`, and hold `sessions.lock` when ending or refreshing a session.
- **Email verification is soft**: it never gates a feature. A path that changes the email calls `_mark_email_unverified` in the transaction and `_send_verification` on commit. Mailed links act only on a button press, never on page load.
- **"This wasn't me" links**: a new account-change notice carries an undo link built from the post-update password hash. Never mention support.
- **Registration mode**: the frontend reads it at run time through `usePublicConfig()`, never a build flag. Accounts made by commands go through `userdata/management/accounts.py`, and passwords are never an argument.
- **Uploads are typed by content, not by name**, and avatars are re-encoded, never stored as sent.

## Verification
- **Commands**: `npm run typecheck` after any TS edit; `npm run lint` (zero warnings). Backend: `ruff check backend/` and `makemigrations --check --dry-run`. The lint config's `no-restricted-syntax` enforces some rules above; add new ones to its shared lists.
- Run one backend pytest at a time (shared test database), and never alongside Playwright. Poll background threads with `wait_for()`, never a fixed sleep.
- **Jest mocks and accessible names**: `resetMocks: true`, so set mock return values in `beforeEach`. Antd icons join a button's name: match with a regex like `/(^| )Follow$/`. A test that mocks `userApi` wholesale stubs `currentSessionGeneration` and `isCurrentSession`; one that mocks a context module spreads `jest.requireActual`. A pure helper beside a hook that tests mock whole goes in `src/utils/`. A second Enter in an antd input needs a `keyUp` first. Page tests set `jest.setTimeout(20_000)`.
- **E2E fixtures and the strict catch-all**: import `test`/`expect` from `e2e/fixtures.ts` (Python: `authed_page`). An unmocked `/api/**` call fails the test: add the mock, don't loosen the catch-all. App-wide calls go in `mockAuthedBase`/`mockAppApi` and `mock_base_django_routes`. Open antd selects through `openSelect()` / `selectBox()`. Mock lists with `paginated([...])`, patterns with a trailing `**`, and wait for a positive anchor before asserting absence. DTO and serializer fields must match (`test_e2e_mock_shapes.py`).
- No retries: fix a flaky test's wait. CI runs `e2e-ts` in 5 shards; add a shard when one nears 12 min. Keep `timeout_method = thread` in `e2e/python/pytest.ini`.
- **Visual regression** runs only on CI; refresh baselines through the `update-visual-baselines` workflow input when a look changes on purpose.
- **Accessibility scan**: a new route joins `e2e/axe.spec.ts` with mocks that fill the page (an empty page hides violations), a new dialog `dialogsAxe.test.tsx`. Selects get their option role from `virtual={false}` on `App`'s `ConfigProvider`: a test scanning one open renders it under the same. The baseline is empty; fix violations.
- **Live TMDB checks**: `RUN_LIVE_TMDB=1 pytest -m live_tmdb` from `backend/`, before archiving a change that adds or alters a TMDB request; such a change also adds a check there. Never print the API key.
- **Everything CI runs is pinned** (action SHAs, image digests, exact versions); bump on purpose and in pairs (`test_compose_config.py`, `test_dependency_versions.py`). Don't install into the shared `DJANGO_PYTHON` env unless asked: edit the pin and dry-run. An accepted vulnerability needs a reasoned, dated `security/allowlist.json` entry. Raise `bundle-budget.json` only for deliberate growth, with a note.
- No test may read a file under `docs/`, `openspec/` or any `*.md`: such changes start no CI run.
- No Docker on the dev machine: nginx and Dockerfile changes are checked only statically here, for real only by CI's `docker` job. Say so when reporting.
- **Seeing a change**: `npm run dev`, then Playwright. Register a throwaway account at `/register`, or `manage.py seed_demo <username> --password-stdin` for library data. Movie `550` is a reliable id. Wait for `.ant-skeleton` to go before waiting on images. `localStorage` writes must be JSON-encoded (`JSON.stringify("light")`).
- Scratch scripts are `verify_*.js`/`.py` in the root (or `e2e/verify_*.ts`); delete them before finishing.

## Don't
- Don't put design rationale in `README.md`: it goes in `docs/ARCHITECTURE.md`.
- Don't bypass the `docker-entrypoint.sh` / `backend/start.py` migration flow; run `makemigrations` explicitly.
- Don't add a localStorage-backed data store: user data lives in PostgreSQL. Device preferences (theme, region) are the exception.
- Don't set `overflow-x` on `body`, `#root` or any ancestor of `.app-sidebar` without `overflow-y`: it breaks the sticky sidebar.
- Don't let a popup anchored in the sidebar mount on `document.body`: set `getPopupContainer` (see `SearchBox.tsx`).

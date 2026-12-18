# Changelog

All notable changes to this project are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [0.56.6] - 2026-12-18

The last open backlog item (100), and the CI action pins. No migration.

### Fixed
- **The bell keeps up with your own changes** (backlog 100): "Next Episode", and adding or removing watched or watchlist titles, refresh it about 2.5 seconds later. Before, only follows and hidden titles did, and the rest waited up to 3 minutes.

### Changed
- CI only: all seven pinned GitHub actions move to their latest releases, which run on Node 24 (GitHub deprecated Node 20 for actions): checkout 7.0.1, setup-node 7.2.0, setup-python 7.1.0, cache 6.1.0, upload-artifact 7.0.2, build-push-action 7.4.0, setup-buildx-action 4.4.1. No app change.

### Tests
- New tests for the write signal and the burst refresh. Run 2026-12-18: 8 related Jest suites (102 tests), typecheck and lint pass. The full suites and e2e are left to CI.

## [0.56.5] - 2026-12-18

Fixes from a `/code-review` of the social and notifications module (backlog 99). `/simplify` ran over them (one leftover, backlog 100), then a second `/code-review` (two findings, fixed) and `/security-review` (nothing found). No migration.

### Fixed
- **Restored episode progress** shows at once on an open TV page, on Up Next and in the bell. Before, the page still offered to start tracking, and saving that replaced the restored position with S1E1.
- **The bell marks as seen only what it showed.** The app sends the keys of the items on screen (`seenKey`); the server used to record whatever was cached by then, which could include releases the user never saw, or miss ones they did.
- News that arrives while the bell is being closed shows at once; it used to be dropped until the next 3-minute check.
- **Upcoming seasons** can't push released titles out of the bell: only the 5 soonest are shown. Specials are no longer announced as "Season 0".
- Clicking a season or episode in the bell switches the episode guide when that show is already open.
- "New from" sections follow a changed scope on the Following page, and an unfollow (or a new follow) on For You when coming back within 5 minutes.
- "New from" sections stay on For You when TMDB can't be reached for a person; the server now names the people it couldn't look up (`unavailable`).
- **Spoilers stay hidden** on an open TV page while its episode progress reloads (a restored backup, a cleared library, a change in another tab), and if that reload fails.
- A followed person saved without a name heads their section as "New from Person 287", not "New from ".

### Changed
- CI runs the TypeScript e2e suite in 5 shards instead of 4: shard 1 had reached 10.1 of its 12 minutes.

### Tests
- After `/simplify` and the second review (2026-12-18): 12 related Jest suites (201 tests) and 13 related backend test files (239 tests) pass. The live check below was made before those changes.
- New tests for each fix. Run 2026-12-18: 11 related Jest suites and 9 related backend test files pass, typecheck, lint and ruff are clean. A live check against the dev servers and TMDB (17 checks: restore with the show's page open, bell keys and read state, season switch, scope change, unfollow then back to For You) passes. The full suites and e2e are left to CI.

## [0.56.4] - 2026-12-18

React Router 7 (backlog 81) and a slow-page-load fix found while checking it (backlog 97). No migration, frontend only. `/simplify` ran first (reuse and efficiency clean; the 97 fix moved to its cause), then `/code-review` (one finding, 98, fixed).

### Security
- **React Router 7** (81): `react-router-dom` 6.30 is replaced by `react-router` ^7.18.8, which fixes GHSA-x8j4-g9rr-8j87 (a ReDoS in `matchPath`/`matchRoutes`). Its entry is gone from `security/allowlist.json`, which is now empty. The caret stays on 7.x: npm's `latest` is 8, which needs React 19.
- **Return after sign-in stays on this site** (98): a crafted link such as `https://<site>//evil.example/x` became the page to return to after signing in. On v6 that left for the other site (an open redirect); on v7 the router refuses it with an error, which showed a failed login and then crashed the app. `postLoginPath()` now keeps a return path only if it resolves to this site, else goes to Home.

### Fixed
- **Slow page loads** (97): when a page's code took over a second to arrive, the previous page stayed mounted (hidden): its title stayed on the tab under the new address, and screen readers heard it, then nothing when the new page came. Each address now gets its own loading boundary (`<Suspense>` keyed on the path in `App.tsx`), so the previous page goes away and the new one is announced once it loads. Older than this release.

### Changed
- Navigation keeps v6's timing: `BrowserRouter useTransitions={false}`, so a page that is still loading shows the loading state, not the previous page. No visible change.
- 106 files import from `react-router`; lint bans `react-router-dom`, and a bare `MemoryRouter` in tests.
- Bundle: gzipped entry 525.1 KB (+6.8 KB), all JS + CSS 897.1 KB (+6.7 KB), both inside the budget.

### Tests
- `src/testUtils/TestRouter.tsx` (`MemoryRouter` with the app's timing) is used by all 52 tests that rendered a `MemoryRouter`.
- `src/setupTests.ts` adds Node's `TextEncoder`: React Router 7 builds one when imported, and Jest 27's jsdom has none.
- `RouteAnnouncer.test.tsx`'s shell mirrors `App.tsx` with a real `React.lazy` page instead of a stand-in; its slow-load test checks the tab title and the announcement, and fails with the boundary outside the key.
- Run 2026-12-18: the 58 Jest suites that use the router or a router-reading module (490 tests), plus `RouteAnnouncer`, `detailTitles`, `AppShell` and `lazyPage` again after 97 (57 tests), pass; under a full parallel run 6 suites timed out and passed one at a time. `test_vuln_gate` (17) passes with the empty allowlist. Typecheck and lint are clean; the production build is inside the bundle budget. A live check in both themes at desktop and phone width (42 checks: sign-in redirect, Back and scroll restore, new-tab Back, not-found, forced logout, slow lazy page) passes. After `/simplify` moved the 97 fix into `App.tsx`: typecheck and lint clean, 8 suites (83 tests) pass; that change isn't yet seen in a browser. The 98 fix: typecheck and lint clean. Final run after both reviews (3 workers): 57 of the 58 router suites pass (496 of 498 tests), `postLoginPath` and `RouteAnnouncer` included; `ListDetailRanked` failed a different test on each run on a slow machine (20 s test timeouts, once a 1 s `waitFor`; 77 s alone earlier the same day with all 10 passing, 49 s on CI with v6), so CI decides whether v7 made it slower. Full Jest and e2e left to CI.

## [0.56.3] - 2026-12-18

Backlog items 95 and 96. No migration. Show and movie facts are fetched again after deploy (keys `show:v5:` and `movie:v4:`).

### Fixed
- **Gold on the light theme** (95): the phone bar's active entry, an open Filters and the More drawer's current page, the sidebar's theme button, the rated star on detail pages, the TMDB score star, an episode's score star, a selected genre's border and the Calendar, Following and Lists heading icons were gold on near-white (about 1.6:1). They take one `--accent` variable now, gold in dark and brass in light. In a Windows contrast theme the phone bar's active entry is outlined, since only its color showed it.
- **Ticked boxes, switches and picked stars** (96) were gold on the light theme too; they use brass. In the dark theme a ticked box's check is dark instead of white on gold. All reach 3:1.
- The IMDb import's last step had two buttons named "Close" (its own and the corner X); its own is "Done".

### Changed
- A watchlist title's or show's streaming services are saved once for its facts and their 7-day fallback copy: three cache rows a title instead of four, in two writes.
- Mark-seen reads a show that is both tracked and on the watchlist once (`read_cached()` in `deadline_fetch.py`); `cached_shows()` and `cached_facts()` are gone.
- `StarRating` takes its color from the theme (`Rate.starColor`) instead of a fixed gold.

### Tests
- New: per-control contrast checks in `themeContrast.test.ts` (ticked box, switch, picked star, and the check on its box); a services fallback test and a mark-seen single-read test in `test_watchlist_facts`; the phone bar's forced-colors mark in `forced-colors.spec.ts`.
- e2e: `openSelect()` and `selectBox()` in `e2e/fixtures.ts`, used by every spec that opens an antd select (`axe`, `detail-and-nav`, `follow-scopes`, `library-filters`, `list-tools`, `watchlist`, `watchlist-pins`); `teaching-empty-states` clicks "Done".
- Run 2026-12-18: Jest (12 suites, 105 tests) and pytest (`test_watchlist_facts`, `test_show_news`, `test_notifications`, `test_up_next`, `test_followed_companies`: 119 tests) pass; typecheck, lint, ruff and the migration check are clean. e2e left to CI.
- `/simplify`, `/code-review` (two findings, fixed above) and `/security-review` (nothing found) ran first.
- CI's visual regression still needs its `update-visual-baselines` refresh: the Watchlist's baselines date from 0.50.2, and this release changes more of the light theme.

## [0.56.2] - 2026-12-18

Review fixes on top of 0.56.1, and the e2e specs that failed CI on 0.56.0. No migration.

### Fixed
- On the Watchlist, opening the Genre list with no filter on shows "Looking up genres…" again while titles are looked up (`lookingUp` beside `checking` in `useTonightFilters`).
- Saving a note dialog without typing only closes it: it no longer writes back the old note over a newer one saved in another tab.

### Changed
- The Watchlist's filters judge titles in a second pass over the sorted list, so each facts answer reruns only that pass, not the search and sort.
- Cleanup with no visible change: `fetch_companies()` and three unused `_take_late_results` aliases removed, `useHidePerson` returns a plain object, and `backend/conftest.py` clears every cache alias but `default` instead of a list kept by hand.

### Tests
- e2e: `teaching-empty-states` clicks the IMDb result step's own Close, not the dialog's corner X (two buttons are named Close); `watchlist` opens the Length select by its wrapper, since the shown value covers the input. Both failed CI run 50030073163 on chromium and mobile-chrome. That run's axe failures (gold tags in the light theme) are fixed by 0.56.1, and its visual failures need the `update-visual-baselines` refresh.
- Run 2026-12-18: `NoteDialog`, `useLibraryFilters` and `dialogsAxe` (Jest, 35 tests), `test_followed_companies`, `test_watchlist_facts` and `test_follow_suggestions` (pytest, 69 tests) pass. Typecheck, lint and ruff are clean. e2e left to CI.
- `/simplify`, `/code-review` (two findings, fixed above) and `/security-review` (nothing found) ran over 0.56.1 and these fixes together.

## [0.56.1] - 2026-12-17

Backlog items 91 to 94. No migration; production creates one new cache table (`follow_suggestions_cache`) at startup.

### Fixed
- **Light theme readability** (91): default buttons on hover and press, the selected tab and page number, radio buttons, picked days and gold tags wrote gold on near-white (1.2 to 2.8:1). They use the links' brass now. Picked days and solid radio buttons in the dark theme, and the nav's count badges in both, had white on gold; the text is black. All reach 4.5:1.
- **Selects and screen readers** (92): the options of every open select had `aria-selected` but no role.
- **Genre chips in the filter drawer** can be reached and picked from the keyboard, and are announced as buttons.
- A Calendar with releases from a very long watchlist (past about 15,000 unwatched titles) no longer runs into its request limit: `watchlist_upcoming` is 60 a minute, up from 30.

### Changed
- The Watchlist's length, genre and services filters look up 60 titles a request instead of 20, so a 500-title first use takes about 9 requests instead of 25.
- One bell poll fetches shows, studios and watchlist titles in one loop instead of one after another, and neither the bell nor Up Next loads every region's streaming services any more (93).
- Follow suggestions save the count of a user's cast until their watched titles change, instead of recounting on every load, follow and hide (94).
- Refactoring with no visible change: `fetch_groups()`, `useImportDialogs`, `useSessionState`, `useHidePerson`, `accountParts.ts`, `findAnswer.ts`, the tonight filters judged inside `useLibraryFilters`, `NoteDialog` mounted only while open.

### Tests
- New: `accountParts`, `findAnswer`, `useSessionState`, and cases for services saved apart, a show tracked and on the watchlist, the saved suggestion counts, the watchlist limits, theme contrast and genre chips from the keyboard. `e2e/axe.spec.ts` scans an open select.
- Run 2026-12-17: the changed and direct pytest files (184 tests) and the Jest suite pass; timeouts under load and one stale test passed on a rerun. Typecheck, lint and ruff are clean. The nav badge colors were measured in a browser after that Jest run. e2e left to CI, and the visual baselines need their `update-visual-baselines` refresh.

### Docs
- `README.md`, `features.txt`, `CLAUDE.md` and `CLAUDE_HISTORY.md`, `ideas.md`, `docs/BUG_BACKLOG.md` (91 to 94 done, 95 new, both owner decisions closed as kept). Specs updated: `watchlist-facts`, `theme-readability`, `accessibility`.
- The Letterboxd export's `Rewatch` column follows Letterboxd's import guide and stays unverified.

## [0.56.0] - 2026-12-17

Lists you can rank, and rewatches of watched titles. Migrations `0051_ranked_lists` and `0052_rewatches`. The review fixes were made before the bump, so they are part of this version.

### Added
- **Ranked lists** (`ranked-lists`): a Ranked switch on a list's page keeps it in your own order, with a place number on every card and Move up, Move down and "Move to position…" buttons that work from the keyboard and on touch. Switching it on numbers the titles in the order shown; switching it off keeps the ranking for next time. New titles join at the end and removals close the gap. The move buttons show only when the list is sorted by rank with no filter.
- **Rewatches** (`rewatches`): "Log a rewatch" on a watched title's page or Watched card records another viewing with its own date, runtime and platform. The title shows "Watched 3×" and lists every viewing's day, the earliest being the first watch; each rewatch can be removed on its own.
- `GET/POST /api/rewatches/`, `DELETE /api/rewatches/<id>/`, `POST /api/rewatches/bulk/` and `POST /api/lists/<list>/items/<item>/move/`; a list's `PATCH` takes `ranked`.
- `Rewatch` model (limit 20,000), `ranked` on `UserList` and `position` on `UserListItem`.

### Changed
- Unmarking a title with rewatches asks first ("Also removes 2 rewatches") and has no Undo; without rewatches it stays instant with Undo. Removing watched titles in bulk and clearing the watched history remove their rewatches too, and their confirms say so.
- Stats' monthly activity, heatmap and Hours Watched count every viewing, and the titles left out for a missing runtime are counted per viewing; title counts, genres and averages count each title once.
- The Letterboxd export has one row per viewing and a `Rewatch` column, with the rating and review on the earliest row. It is refused rather than written without the rewatches when they can't be read.
- The backup gains `rewatches.csv`, `ranked` in its manifest and `position` in `lists/*.csv`; a ranked list's own CSV carries `position` too, and Duplicate and Merge keep the ranking. Older backups and files import unchanged. Clear my library, the Danger Zone text, the restore comparison and cross-tab sync include rewatches.
- Every path that deletes a watch goes through one `remove_watches()`, and every bulk add to a list through `addTitlesInOrder()`, which stops at the first failed batch of a ranked list so a retry can't scramble its order.

### Tests
- New: `test_ranked_lists.py`, `test_rewatches.py`, `RewatchControls`, `RewatchesProvider`, `ListDetailRanked`, `WatchedRewatches`, `rewatchesBackup`, `e2e/rewatches.spec.ts`; existing list, backup, import, Stats, clear and cross-tab tests and the e2e mocks updated. Run 2026-12-17 and passing: the changed and direct pytest files (201 tests) and Jest files, typecheck, lint, ruff and the migration check. e2e left to CI.
- Not proven: that Letterboxd accepts `true` in `Rewatch`, which follows its import guide but needs a real import.

### Docs
- `README.md`, `features.txt`, `CLAUDE.md` (ranked lists and rewatches rules) and `CLAUDE_HISTORY.md`, `ideas.md` (16 and 20 built; only parked ideas are left), `docs/BUG_BACKLOG.md` (the review, which left no new item; item 92 gained a select it missed). OpenSpec `ranked-lists` and `rewatches` are archived with specs synced: new `rewatches` spec, changes to `user-lists`, `data-backup` and `watch-stats`.
- `/security-review` of the changes found nothing.

## [0.55.1] - 2026-12-17

Review fixes for 0.55.0 before its commit: two faults from `/code-review` and the cleanups from `/simplify`. No migration.

### Fixed
- **Suggestions stay put after the first follow**: following someone from an empty Following page (or unfollowing the last person) rebuilt the suggestions, so they were fetched again behind a spinner and keyboard focus was lost. The section is now one element in one place, below the empty state and above the follows, as before.
- **No false "Note saved"**: a note saved for a watchlist or list title removed meanwhile (here, or in another tab) closed the dialog with "Note saved" and wrote nothing. It now says "Dune is no longer on your watchlist." (or "…in this list.") and keeps the dialog open with the typed note (`EntryGoneError`, `src/utils/entryGone.ts`). Pins still skip silently: they show no success message.

### Changed
- Suggestions are asked for only once the follows and the hidden people have loaded: one request per visit, not up to three.
- Hidden people load through `useLibraryCollection`, so a change in another tab reloads them quietly like every other collection.
- Shared pieces instead of copies: one `NoteButton` for the Watchlist and list pages, one watchlist write for pins and notes (`patchEntry`), one list row lookup, one backup-comparison row for people. The watchlist and list item serializers use the model's `note` field instead of restating it.

### Tests
- `NoteDialog`: a title removed meanwhile. Run 2026-12-17 after the review and passing, for 0.55.0 and 0.55.1 together: the changed and direct Jest files (`FollowSuggestions`, `NoteDialog`, `FollowingPage`, `ProfileModalDangerZone`, `dialogsAxe`, `importSession`, `useLibraryFilters`, `backupDiff`, `crossTabSync`, `CrossTabSync`, `csvProperties`, `csvParse`, `backup` and the backup section files, `listTools`, `useWatchlist`, `useLists`, `PersonCardFollow`, `WatchlistPins`, `WatchlistPagination`, `WatchlistTonight`), the changed and direct pytest files one at a time (`test_follow_suggestions` 13, `test_item_notes` 11, `test_clear_library`, `test_e2e_mock_shapes`, `test_shared_title_metadata`, `test_watchlist`, `test_watchlist_pins`, `test_lists`, `test_library_limits`, `test_bulk_import`, `test_list_indexes`), the live TMDB check for the cast photo path, typecheck, lint, ruff and the migration check. e2e left to CI.

### Docs
- `docs/BUG_BACKLOG.md`: the review, and item 94 for what `/simplify` left (a cached suggestion count, keyed tables in `ProfileModal`, `NoteDialog` mounted only while open, one owner for the unhide messages). `CLAUDE.md`: a note write rejects when its title is gone. `README.md`, `features.txt`, `ideas.md`.
- `/security-review` of the changes found nothing: every new endpoint is scoped to the signed-in user, the suggestion count reads only that user's watched titles, notes render as text and export through the formula guard.

## [0.55.0] - 2026-12-17

Follow suggestions from the people you keep watching, and notes on watchlist and list titles. Migrations `0049_hidden_suggestions` and `0050_item_notes`.

### Added
- **Follow suggestions** (`follow-suggestions`): the Following page suggests people who appear in the cast of at least 3 titles you've watched ("In 14 titles you've watched"), up to 20, most titles first, leaving out people you follow or hid. Follow uses the acting scope; "Not interested" hides a person for good, with Undo, and a Hidden people list beside the hidden titles restores them. Built from the cast the app already saved for watched titles, so it makes no TMDB calls; actors only, as crew isn't stored. The section shows only when there are suggestions, and a failed load shows an error with Retry.
- **Notes on watchlist and list titles** (`item-notes`): a note of up to 200 characters on any watchlist or list entry, shown as one line on the card (the whole note for screen readers) and edited from the card's "Edit note" button. The page's search matches notes too.
- `GET /api/follow-suggestions/` (own `follow_suggestions` throttle scope, 30/min), `GET/POST /api/follow-suggestions/hidden/`, `POST /api/follow-suggestions/hidden/bulk/`, `DELETE /api/follow-suggestions/hidden/<person_id>/`, and `PATCH /api/lists/<list>/items/<item>/` for a list item's note; the watchlist's `PATCH` takes `note` too.
- `HiddenSuggestion` model (limit 1,000 people) and a `note` column on `WatchlistEntry` and `UserListItem`.

### Changed
- Saved cast entries keep the person's photo path (`profile_path`), so a suggestion shows a face without a fetch; entries saved before have none, and the card falls back to the placeholder.
- `PersonCard` takes an optional line under the name, a follow scope and an extra action button.
- Duplicate and Merge carry notes (a title the target already holds keeps its own); Save as list carries none. Undo of a watchlist removal restores its note.
- The backup gains `hidden_people.csv` and a trailing `note` column in `watchlist.csv` and `lists/*.csv`; the Watchlist and list CSV exports carry `note` too. Older backups and files import unchanged, and a restore never changes an existing entry's note. Clear my library, the Danger Zone text, the restore comparison and cross-tab sync include hidden people.

### Tests
- New: `test_follow_suggestions.py`, `test_item_notes.py`, `FollowSuggestions`, `NoteDialog`, `hiddenPeopleBackup`; changed: `test_clear_library`, `test_e2e_mock_shapes`, `test_shared_title_metadata`, the live TMDB check for the cast photo path, `ProfileModalDangerZone`, `dialogsAxe`, `importSession`, `useLibraryFilters`, `FollowingPage`, `backupDiff`, `crossTabSync`, `csvProperties`, `listTools`, `followedStudiosBackup`, `servicesBackup`. e2e mocks carry `note` and the new endpoints; the axe scan covers the Following page with suggestions and the Watchlist with a noted title. Run and passing 2026-12-17 (see 0.55.1); e2e left to CI.

### Docs
- `README.md`, `features.txt`, `CLAUDE.md` (item notes and follow suggestions rules) and `CLAUDE_HISTORY.md`, `ideas.md` (22 and 6 built), `docs/BUG_BACKLOG.md`. OpenSpec `follow-suggestions` and `item-notes` are archived (2026-12-17) with specs synced: new `follow-suggestions` and `item-notes` specs, two requirements added to `data-backup`.

## [0.54.1] - 2026-12-17

Review fixes for 0.54.0 before its commit: five faults from `/code-review` and the cleanups from `/simplify`. No migration.

### Fixed
- **Long watchlists**: the Watchlist's length, genre and services filters and the Calendar's "From your watchlist" looked only at the 500 newest unwatched titles. Older ones were reported as "couldn't be checked" for good, and Try again couldn't help. `GET /api/watchlist/facts/` and `/api/watchlist/upcoming/` now answer in pages of 500 (`offset`, `next`), and both pages walk every one.
- **A continued IMDb import refreshes the library**: after Continue or "Try these again", the titles it added didn't show until a reload. The summary taken before a run shared its counts with the run, so nothing looked added.
- **A title TMDB no longer has** (a removed or merged id) stayed "couldn't be checked" under the Watchlist's filters forever. It is now answered as `gone` and left out without being counted.
- **Festival premieres**: a movie shown at a festival more than two years before its digital release got no bell item or Calendar entry, as its real digital date looked like a re-release. The first release now skips premieres (movie facts cache `movie:v2:`).
- **A title added in another tab** while the Watchlist's filters are on is looked up, instead of waiting for Try again.
- A hand-edited region is checked once where it is stored, so Edit Profile's region picker shows the one the app uses.
- A poster path from an IMDb match is held to the server's length, so one long path can't make it refuse a whole batch of 200.
- The TMDB import dialog writes counts with thousands separators, like the IMDb one.

### Changed
- `DeadlineFetcher` handles failed and not-found fetches itself, for show news, studio news and movie facts alike, and the watchlist facts read each cache once per request instead of twice.
- Shared helpers instead of copies: an episode's length and genre ids in `tmdb_client`, the region query (`request_region()`), the bell's title fields, "no services saved" (`src/utils/myServices.ts`), and the length filter's options.
- A resumed import sends titles left unsaved in as few batches as they fill.

### Tests
- New and changed: pages, gone titles and premieres in `test_watchlist_facts.py`; pages, gone titles and another tab's title in `WatchlistTonight`; pages in `CalendarWatchlist`; `tonightFilters`, `importRunner`. Run 2026-12-17 and passing: the changed Jest files (`WatchlistTonight`, `CalendarWatchlist`, `tonightFilters`, `importRunner`, `ImdbImportModal`, `FilterPanel`, `dialogsAxe`), the changed and direct pytest files (`test_watchlist_facts` 32, `test_e2e_mock_shapes`, `test_show_news`, `test_followed_companies`, `test_shared_title_metadata`, `test_up_next`), typecheck, lint, ruff and the migration check. e2e mocks carry the new fields; the suites are left to CI.

### Docs
- Specs `watchlist-facts`, `library-filters`, `release-calendar` and `imdb-import` updated. `docs/BUG_BACKLOG.md`: the review, and item 93 for what `/simplify` left (and the Calendar's request limit past about 15,000 titles). `CLAUDE.md`: pages and `gone`, the fetcher's failure rule, the region checked once, helpers that mocked hooks would hide. `README.md`, `features.txt`, `ideas.md`.
- `/security-review` of the changes found nothing.
- OpenSpec `installable-app` is archived with its spec synced (`app-identity`), without the planned try on a real Android phone; `ideas.md` 31 moves to Done.

## [0.54.0] - 2026-12-17

Watchlist releases in the bell and the calendar, filters for tonight, import from IMDb, and an installable app with a share target. No migration.

### Added
- **Watchlist releases** (`watchlist-releases`): the bell tells when a movie on your watchlist is out to watch at home in your region, and when a show on it starts a season. The Release Calendar has a "From your watchlist" switch that adds cinema and digital releases and next episodes. A region without a digital date gets the US one, marked as such; a digital date more than two years after a film's first release is ignored (a re-release).
- **Filters for tonight** (`tonight-filters`): the Watchlist filters by length (a show counts by one episode), genre and "On my services", says how many titles it couldn't check, and "Surprise me" opens one of the unwatched titles shown.
- **Import from IMDb** (`imdb-import`): in Edit Profile and on the empty Watched, Watchlist and Stats pages. Reads an IMDb ratings or watchlist export (you say which; the columns suggest it), counts what will come in and what is left out (episodes, games, podcasts, repeats, rows without a score) before anything is looked up, then matches each title by its IMDb id at the shared 90-a-minute pace, the file's title type choosing between a movie and a show. Titles are added in batches of 200 as they are found, so Stop, a closed tab or a lost connection keeps what was added, and Continue goes on from there. Ratings can also be marked watched on the day they were rated, off by default. Titles TMDB doesn't have are listed with their IMDb link; ones that got no answer can be tried again. Only adds, and sends nothing to TMDB or IMDb.
- **Installable app with a share target** (`installable-app`): the manifest has an id, a scope, icons that fill Android's round and shaped icons (`maskable192.png`, `maskable512.png`), and shortcuts to Search, Watchlist and Rate. Installed on Android over HTTPS, the app appears in the share menu: a title shared from IMDb or TMDB opens here, one from Letterboxd or JustWatch is searched, and plain text shows search results. A signed-out user gets there after signing in. The `id` is `/`, so an app installed before stays the same app.
- `GET /api/watchlist/upcoming/` and `GET /api/watchlist/facts/`, and a `title_facts` cache (table made by `createcachetable` at start). No migration.

### Changed
- Show facts (`show:v3:`) also hold genres, an episode's length and services per region. The notifications poll and mark-seen take a `region`; the bell checks again when it changes.

### Fixed
- **CI's images get current OS security fixes**: the layer that upgrades Debian and Alpine packages came from CI's build cache, so the backend image kept an old `passwd` (CVE-2026-150246) after the fix was out. CI now builds that stage without the cache.
- A blank `region` in a query (`?region=`) is refused with a 400, as a malformed one is, instead of quietly meaning the US. It affects the watchlist facts, the watchlist calendar and the notifications poll and mark-seen. The app never sends one.

### Tests
- Run 2026-12-17: the new and changed Jest files with their direct tests (watchlist releases, tonight filters, installable app: 117 tests), the changed pytest files and the direct tests of the changed views (watchlist facts, notifications and their cache, show news, Up Next, mock shapes: 121), all 39 live TMDB checks, typecheck, lint, ruff and the migration check. `imdb-import` was run 2026-12-16. The e2e suites are left to CI.
- That run found the blank-region fault above; nothing else failed.
- e2e specs that CI failed on 0.53.0, all faults in the specs: two still expected a whole-card link to be named by its title alone (changed in 0.50.6), the services picker was typed into before it was open, the forced-colors switch check clicked the new "On my services" switch, and the Stats charts check could read a shape Recharts had just replaced.
- The `visual` baselines are refreshed, pending since 0.50.3: 13 of 42 changed (Movies, For You, Stats on tablet), from the `update-visual-baselines` run 49786975723, each compared with the old one. They show the Details icon, the wrapped card row, the score tags' black text, the donut legend, and the avatar and selected menu colors.

### Docs
- `ideas.md`: 10, 11 and 14 (IMDb) are built, Letterboxd is cancelled; 31 is released and waits for a phone check before archiving. The OpenSpec changes `watchlist-releases`, `tonight-filters` and `imdb-import` are archived with specs synced (new `watchlist-facts` and `imdb-import` specs).
- `features.txt`: the four features. `README.md`: the endpoint count (66) and two files missing from the tree.
- `CLAUDE.md`: rules for watchlist facts, the Watchlist's own filters, file imports through `runImport()` and region queries.
- `docs/BUG_BACKLOG.md`: the 0.54.0 test run.

## [0.53.0] - 2026-12-16

Undo for instant removals and the streaming services you have. Adds a migration (`0048_streaming_services`).

### Added
- **Undo for removals that never ask** (`undo-removals`): unmarking a watched title (cards, detail pages, For You, Watchlist) and the watchlist button (cards, detail pages, For You) now offer Undo for 6 seconds. Undo puts the entry back with its date, time zone, runtime and platform, or its added date and pin. Removals that ask first are unchanged.
- **My services** (`my-services`): pick the streaming services you have in Edit Profile, beside the region, from the ones TMDB lists there (up to 50; stores that only rent or sell are left out). Yours come first, with a check mark, under Streaming and Free in Where to Watch, and first in Mark as Watched's platform list. "On my services" in the Movies, TV and Anime filters shows only titles on one of them. Saved with your account, in the backup (`services.csv`), the library clear and other open tabs.
- **Where to Watch lists free services** under their own heading: free and free-with-ads were missing.
- `/api/my-services/` (`GET`, `POST`), `/api/my-services/<provider_id>/` (`DELETE`) and `/api/my-services/bulk/`.

### Fixed
- A write still waiting behind a slow request when its account signed out is no longer sent; it could land in the library of the next account signed in on the same tab. Covers every collection.
- Hiding two titles with the same name from the notifications or For You keeps both messages, each with its own Undo.

### Tests
- Run 2026-12-16: the new and changed Jest files with their direct tests (41 files, 431 tests), the changed pytest files and the direct tests of the changed views (173), the three live TMDB checks on providers and services, typecheck, lint, ruff and the migration check. The e2e suites are left to CI.
- That run found one fault in the app, fixed before release: the open My services list gave its options `aria-selected` without a role, which axe rates critical. antd's virtual list does that, so the picker turns it off. Other selects share it (backlog 92).
- The other faults were in the tests: a missing `matchMedia` stub, an old `showUndo` call shape, and time limits too short for whole dialogs and pages in jsdom.

### Docs
- `ideas.md`: 17 and 9 are built; 11 now waits only for 10. The OpenSpec changes `undo-removals` and `my-services` are archived with specs synced (new `my-services` spec).
- `docs/BUG_BACKLOG.md`: item 92, the same axe fault in the app's other selects.
- `CLAUDE.md`: rules for My services, undoable removals and scanning an open select.

## [0.52.0] - 2026-12-16

Up Next, pasted links, seen marks on person pages and your score's gap from TMDB's. No migration.

### Added
- **Your take says how you compare with TMDB** (`rating-gap`): "2.2 above TMDB's 6.8" next to your score on a movie or show page, measured against the score shown there. Left out when TMDB has no votes.
- **Seen marks on person pages** (`person-seen-marks`): credits you've watched say "Seen", the Movies tab says how many of the person's released films you've seen, and the Crew tab the same for the films they directed. TV credits are marked but not counted.
- **Paste a link into search** (`paste-link`): a TMDB link opens its page here, and an IMDb link or bare id (`tt0137523`) is looked up and opens the match, an episode's at its season. Letterboxd and JustWatch links search for the title in them. Links aren't kept in recent searches.
- **Up Next** (`up-next`, `/up-next`): every show you're in the middle of, as Behind (with how many episodes have aired), On the latest episode (with the next date, or that it has ended) or Stalled (untouched for 90 days). Home's Continue watching shows the same status and links to it. Episodes are named by number only. When TMDB is down, show details up to 7 days old are used, in the notification bell too.
- **`/` goes to the search box** from anywhere on a page, and the `?` list names it.

### Changed
- **The spoiler shield hides two more hints** (`spoiler-shield-gaps`): a hidden episode's score, and every special, since one that aired after the finale can name the ending. Each still has its own "Show details", and the switch shows everything.
- Home's Continue watching asks the server once instead of sending up to six TMDB detail requests, and leaves out shows on the Didn't finish shelf.

### Tests
- The accessibility scan covers the person page with credits on it, one of them seen, and Up Next with a show in every group.
- New live TMDB checks: `/find` for IMDb ids, and the season sizes Up Next counts with.
- Run 2026-12-16: the new and changed Jest files with their direct tests (276), the Up Next, show news, notifications and mock-shape pytest files (89), both live checks, typecheck, lint and ruff. The e2e suites are left to CI.
- That run found three faults, all in the tests: a context mock without the context object, an Enter key never released, and a first render slower than Jest's 5 seconds on a busy machine.

### Reviews
- `/simplify`, `/code-review` (six findings, all in `up-next`, fixed before release) and `/security-review` (none) over this version; see `docs/BUG_BACKLOG.md`.

### Docs
- `ideas.md`: 1a, 3a, 5, 8 and 13 are built, so no P1 idea is left. Their five OpenSpec changes are archived with specs synced.
- The six P2 ideas are proposed as seven OpenSpec changes: `undo-removals`, `my-services`, `watchlist-releases`, `tonight-filters`, `imdb-import`, `letterboxd-import` and `installable-app`.
- `CLAUDE.md`: rules for mocking a context module, a repeated Enter and slow page tests. `.gitignore`: CSV and ZIP files in the repo root, so a personal export isn't committed.

## [0.51.0] - 2026-12-16

Library repair: imported titles get their runtimes, and missing posters and time zones can be fixed in one action each. Adds a migration (`0047_library_runtimes`).

### Added
- **Hours Watched counts imported titles** (`library-runtimes`): watched titles without a runtime get TMDB's in the background, by the same rule Mark as Watched uses (a show is its episodes times their length). A runtime you entered is never changed. The card says how many titles still aren't counted.
- **Repair library** (`library-repair`), in Edit Profile › Data & TMDB when something needs it: look up every missing poster at once, and store this device's time zone on watches that have none, so their days no longer move when you travel. The poster lookup saves as it goes and stops by itself when TMDB doesn't answer.

### Changed
- One background fill from Stats covers up to 500 titles instead of 100, within the same daily budget, and stops at the first failure.

### Fixed
- **Scores are readable on their colored tags** (backlog 89): the score on Movies, TV, Anime, For You and Calendar cards was white on amber, green or red (1.9 to 3.3:1). It is black now, at least 6.4:1; the colors are unchanged.
- **Every select says what it's for** (backlog 90): the list pages' sort and type filters, the Watchlist's watched filter, the episode guide's season and the CSV list import's target list had no name for a screen reader.

### Tests
- The accessibility scan covers Movies, For You and Calendar with cards on them, one per score color.
- The server's runtime rule and Mark as Watched's share one table of cases, so a drift between them fails. The live TMDB check for the metadata fill also asserts a runtime.
- The Movies and For You `visual` baselines need their refresh (the score tags' text color), on top of the one pending since 0.50.3.

### Reviews
- `/simplify`, `/code-review` (four findings, fixed before release) and `/security-review` (none) over this version; see `docs/BUG_BACKLOG.md`.

### Docs
- `ideas.md`: every open idea checked against the code, rescoped and reordered (P1 to P3); those that need a public site, a scheduler, a paid service or stored data the app lacks were dropped with the reason.
- The six P1 ideas were proposed as seven OpenSpec changes. `library-runtimes` and `library-repair` are built and archived here; `spoiler-shield-gaps`, `rating-gap`, `person-seen-marks`, `paste-link` and `up-next` are next.
- `docs/BUG_BACKLOG.md`: 89 and 90 done. New, older than this work: 91, default buttons and the selected tab show gold text on near-white in the light theme. Open items are 81 and 91.

## [0.50.6] - 2026-12-15

Fixes from `/simplify` and `/code-review` over the 0.50.3 to 0.50.5 work (backlog 85-88, moved to Done).

### Fixed
- **The Details button fits its card at every width**: on the Movies, TV, Anime, Search, company and keyword grids the label was cut to "De" at 1280px, and on For You the button was pushed off the card. It is now an info icon with a "Details" tooltip, and the buttons move to their own line on a card too narrow for one row. Its name is "Details for <title>" on every card.
- **A title TMDB gives without a name can be added everywhere** (backlog 85): Didn't finish, Add to List and the For You cards still sent the blank title, which the server refuses. The watched, watchlist, shelf and list hooks now send `mediaLabel`'s "Untitled (#id)" themselves, instead of two of their callers.
- **Cast and Calendar cards are read with all they show** (backlog 86): their links were named by the name or title alone, leaving out the role, type, score and "followed by". "No Image" is now drawn by CSS, so a link named by its title no longer shows text its name lacks.
- **The heatmap's current day stays visible in a contrast theme**: its outline kept the app theme's text color, which could match the page. It uses the system highlight now.

### Changed
- `notAddedParts()` reports failed entries too, so a `bulkImport` caller can't forget them (backlog 87). The collection page's message now ends in "1 failed".

### Tests
- Blank-title adds are tested on the four hooks. The Stats forced-colors check moved to `e2e/forced-colors.spec.ts` with one for the heatmap's current day, sharing `e2e/statsFixtures.ts` (backlog 88). The axe scan's movie and TV pages have a cast card.
- The `visual` baselines still need their refresh (see 0.50.3), now for the card rows on Movies and For You at every width too.

### Docs
- `CLAUDE.md` trimmed to its rules; the full text moved to `CLAUDE_HISTORY.md`.
- `docs/BUG_BACKLOG.md`: 85-88 logged and moved to Done. New, both older than this work: 89, white text on the amber and green score tags is under AA; 90, the filter bars' selects have no label. Open items are 81, 89 and 90.
- A `/security-review` of the 0.50.3 to 0.50.6 changes found nothing to fix.

## [0.50.5] - 2026-12-14

Fixes from the `/code-review` passes over backlog item 75 (the eleven F2 and F3 changes, reviewed in three passes; moved to Done).

### Fixed
- **A write after an in-tab account switch is really sent** (`library-collection-core`): the per-item inflight outlives a sign-out, so the next account's click on the same title and action joined the previous account's pending request, whose result the session check then dropped, and reported success for a write never sent. `createInflight` now joins a pending run only within the session that started it; across sessions it queues behind the old run and sends its own. Covers every library hook and provider built on it (watched, watchlist, ratings, shelf, lists, follows, studios, mutes, hidden recommendations).
- **A title just put on the Didn't finish shelf no longer vanishes** (`library-collection-core`): the shelf's trim of watched titles replaced the state with an array built at render time, overwriting a shelf add that landed in between. It now drops only the watched titles from the latest state.
- **Letterboxd export keeps reviews exactly as written** (`letterboxd-export`): the spreadsheet formula guard put a `'` before a review or title starting with `=` `+` `-` `@`, and Letterboxd stored it as text. The file is written without the guard (`buildCSVString`'s new `formulaGuard` option); every other export keeps it.
- **Home shows an error and Retry when the library fails to load** (`personal-home`): a failed watched, watchlist or ratings load fell through to a mostly blank Home with no message. Retry reloads only the parts that failed.
- **Collection page's "Add unseen to watchlist" reports a failed request as an error** (`collection-pages`): `bulkImport` counts a failed chunk instead of throwing, and the page ignored that count, so a dropped connection showed a green "Added 0 to your watchlist".

### Tests
- `inflight.test.ts`: a repeat run and a repeat clear after an account switch send their own request (both fail on the old code). `letterboxdExport.test.ts`: no `'` prefix. `PersonalHomePage.test.tsx`: failed library load with Retry. `CollectionPage.test.tsx`: a failed request reported as an error. The shelf race has no test of its own (the window between a commit and its effect can't be held open in Jest); the shelf and core suites pass.

### Docs
- `docs/BUG_BACKLOG.md`: 75 moved to Done; the only open item is 81. README, CLAUDE.md and `features.txt` describe the Letterboxd export without the formula guard, the session-scoped inflight and Home's load error.

## [0.50.4] - 2026-12-14

Fixes from the `/code-review` passes over backlog items 73, 74 and 77 (all moved to Done).

### Fixed
- **An import or bulk remove ends quietly when another tab changes the session** (backlog 74, `/code-review`): `postBulkChunks` and `bulkRemove` counted the `SessionChangedError` the request interceptor throws as a failed chunk and kept sending, so a restore could finish with a failure toast after a sign-out in another tab. Both now rethrow any `SessionEndedError`.
- **`manage.py doctor` exits as soon as it has reported** (backlog 73): its TMDB check ran on the shared deadline pool, whose workers Python joins at exit, so a call abandoned at `TMDB_CALL_DEADLINE` could hold the process open for minutes. The check now runs on its own daemon thread.
- **`manage.py seed_demo` makes no TMDB call after it commits** (backlog 73): the bulk views queued a recommendations refresh on commit, which ran discover calls in the command's process and could hold its exit open. The seed drops the callbacks its transaction queued; the server's first For You visit or the startup warm-up computes the first result.
- **TV page no longer crashes on a TBA next episode** (backlog 77): TMDB lists an upcoming episode with a null `air_date`, which `formatDateDMY` split. The Next Episode row now shows only with a date.
- **"Mark as watched?" waits for the watched history** (backlog 77): the finish-show offer read "not watched" while the history was still loading or had failed to load, so it could offer a second watch of a watched show.
- **Episode editor's season stepper can't reach season 0** (backlog 77): with TMDB's `number_of_seasons` at 0 (an announced show), "Next season" capped at 0 and the save failed. An unknown count no longer caps it, and the count shows as "?".
- **Watchlist and watched adds work for a title TMDB gives without a name** (backlog 77): the detail page and poster cards sent the blank title, which the single-item endpoints refuse, while rating already sent `mediaLabel`'s "Untitled (#id)". Both now send that label.

### Tests
- `bulkImport.test.ts` covers a `SessionChangedError` mid-import and mid-remove; `test_doctor` checks the TMDB call runs on a daemon thread; `test_seed_demo` checks the seed queues nothing on commit. `finishShowOffer.test.tsx` covers the offer before the watched history loads, a TBA next episode and the season stepper with no listed seasons; `useTitleActions.test.tsx` the blank-title adds.

### Docs
- `docs/BUG_BACKLOG.md`: 73, 74 and 77 moved to Done with their findings; open items are 75 and 81. README, CLAUDE.md, `features.txt` and `docs/ARCHITECTURE.md` describe the doctor's daemon-thread TMDB check, the seed's dropped refresh, the finish offer waiting for the watched history and the blank-title label on detail-page and card adds.

## [0.50.3] - 2026-12-13

### Fixed
- **Accessibility scan baseline emptied** (backlog 76): fallback avatar colors darkened to at least 4.5:1 under the white initials; the sidebar profile button's name includes the initials it shows; the selected sidebar entry reads 6.4:1 (dark, `#ffd84d`) and 5.9:1 (light, brass) on its fill; danger buttons and danger text reach 4.5:1 in both themes (dark: a lighter red with dark text on the button, like the gold one; light: `#b3261e` under white), while the bell's count keeps its red; poster cards on detail, person and collection pages are named by the title and subtitle they show. `e2e/axe-baseline.ts` is empty, and `themeContrast.test.ts` pins the new colors.
- **Stats donut no longer cuts off its labels** (backlog 82): the Movies vs TV shares moved from labels outside the ring into the legend ("Movies 75%").
- **Stats charts show under forced colors** (backlog 83): bars, the donut and the heatmap keep their colors in a Windows contrast theme, each with a system-color edge.
- **Poster cards' Details button fits on phones** (backlog 84): below 768px it shows only an info icon (same accessible name) instead of a label cut to "Det".

### Changed
- **Two CI changes archived** (`vulnerability-scans`, `visual-regression`): 0.50.2's CI run (48974130196) was green with the gate in `enforce` and the 42 visual comparisons passing; their `ci-pipeline` requirements are synced into the main spec.

### Tests
- New e2e checks in `e2e/stats.spec.ts` for the donut legend and the charts under forced colors. The `visual` baselines need a refresh: the avatar color, the selected menu entry, the Stats donut and the phone card row all change the screenshots.

### Docs
- `ideas.md` opens with an "Open ideas" section, its four tiers moved under it, headed by a table: every idea not yet built (43), with effort, section and dependencies. Every tier idea was checked against the code (2026-12-12): none is built yet; notes name what already exists around each (collection progress for 8, Home's Continue watching for 13, the undo toast for 17, `seed_demo` for 29, the `?` key list for 36, `doctor` for 39), and the "Current limits" facts drop ideas built since (49, 76, 136).
- `docs/BUG_BACKLOG.md` opens with an "Open items" table (73–77, 79–83), each checked against the code on 2026-12-12, and the two open owner decisions (README handle, registration's email-exists answer) moved under it. 78 is closed (CI ran its e2e specs green). New: 82, the Stats donut clips its labels at tablet width (seen in the first visual baselines); 83, Stats charts vanish under forced colors (78's follow-up). Re-checked 2026-12-13: 79 and 80 closed (0.50.2's CI run green with the gate enforced and 42 visual comparisons passing); the review items 73–75 and 77 kept, trimmed to what's left; new: 84, poster cards clip their Details button at phone width. The Deferred entry (each watched title fetched twice per recommendation refresh) is dropped: `shared-title-metadata` already fixed it.
- README, CLAUDE.md and `features.txt` describe the empty axe baseline, the phone Details icon, the donut legend and the Stats charts under forced colors; `.gitignore` covers temporary Jest probes (`src/verify_*`) and the downloaded `visual-baselines/` artifact.

## [0.50.2] - 2026-12-12

### Security
- **Vulnerability gate enforced.** CI's 0.50.1 run left only Trivy findings in the base images' OS packages (glibc, OpenSSL, zstd in `python:3.12.16-slim`; BusyBox in `nginx:1.31.11-alpine3.24`), fixed upstream but not yet in a rebuilt Docker Hub tag. The backend's runtime stage now runs `apt-get upgrade` and the nginx stage `apk upgrade --no-cache` at build time, and `VULN_GATE_MODE` is `enforce`: an unlisted high or critical finding now fails CI.

### Changed
- **TS e2e on four CI shards.** A manual run's shard 1 of 3 reached Playwright's 12-minute `globalTimeout` with 12 tests not run; the suite is now split `--shard=N/4`.

### Tests
- **Visual regression baselines committed** (`visual-regression`): 42 screenshots in `e2e/visual.spec.ts-snapshots/` from the `update-visual-baselines` run (48971023944) on CI's runner image, so the `visual` job now compares instead of skipping.

## [0.50.1] - 2026-12-12

### Changed
- **Dependabot paused.** Its first run opened 21 update PRs at once, each with a full CI run, and main's run queued behind them. Every entry in `.github/dependabot.yml` now has `open-pull-requests-limit: 0` (no version-update PRs; the config stays, to resume one ecosystem at a time), and `test_compose_config.py` pins the 0.
- **Bundle budgets from CI's sizes.** `bundle-budget.json` now holds 110% of the first CI build (entry 515,277 B, all JS + CSS 871,322 B gzipped), replacing the provisional local numbers.

### Security
- **Fixes from the first vulnerability scan.** Django 5.2.17 → 5.2.20, Django REST framework 3.16.1 → 3.18.3 (not 3.18.2, whose API slip 3.18.3 reverted), Pillow 12.3.0 → 13.0.0, certifi → 2026.10.18, follow-redirects 1.16.1 → 1.16.3 (lockfile only). Base images: `python:3.12.16-slim` (CI's `python-version` with it) and `nginx:1.31.11-alpine3.24`, for the Debian and Alpine library fixes Trivy reported. React Router's ReDoS advisory (GHSA-x8j4-g9rr-8j87) is fixed only in v7, so it is allowlisted with a reason until 2027-03-10 (backlog 81). The gate stays in `report` mode until a CI run shows no unlisted finding.

## [0.50.0] - 2026-12-12

### Added
- **Bundle-size budget** (`bundle-size-budget`, idea 75). After the build, CI's frontend job measures the gzipped entry chunk (`main` plus `runtime-main`) and all JS + CSS under `build/static` against `bundle-budget.json` and fails when either is over, with both sizes and their headroom in the run summary (`scripts/check-bundle-size.js`, logic in `scripts/bundleSize.js`). The budgets are provisional (110% of the 2026-12-11 local build) until CI's first numbers replace them.
- **Instance backups** (`instance-backups`, idea 76 part 2, with 239). A `backup` service (the db's pinned image, only `.env.db`, photos read-only) dumps the database and archives the photos every `BACKUP_INTERVAL_HOURS` (24), keeping `BACKUP_KEEP` (7) complete backups in a `backups` volume; a container restart waits until the next backup is due, so restarts don't push older backups out. A profile-gated `restore` service puts one back, emptying the schema first so a backup older than the running release restores cleanly. On-demand backup, restore and off-host copy commands in the README. CI's `docker` job runs a restore drill on the compose stack.
- **Deploy setup kit** (`deploy-setup-kit`, idea 76 parts 1 and 3, with 236). `scripts/setup.py` (standard library) asks for the host name, HTTPS or not, the TMDB key, mail and registration, generates every secret and writes `.env.docker`, `.env.db` and `SITE_HOST` in the root `.env`; it never overwrites, never prints a secret, writes typed values single-quoted (Compose keeps `$` and `#`) and checks its output against the production rules. `docker-compose.tls.yml` + `Caddyfile` add an optional Caddy front (pinned by digest) with automatic certificates, leave nginx reachable only through it and count two proxies. New `TRUST_FORWARDED_PROTO` setting (default off) sets `SECURE_PROXY_SSL_HEADER`; only the TLS overlay turns it on. README "Deploying" guide.
- **Visual regression in CI** (`visual-regression`, idea 74). `e2e/visual.spec.ts` compares sign-in, Home, Movies, a movie page, Watchlist, Stats and For You, in both themes at 375, 800 and 1280 px, with stored screenshots, in a `visual` job of its own (the e2e shards skip it). Posters and fonts are answered locally (`e2e/assets/`: a placeholder poster and Poppins under the OFL), the clock is fixed and motion reduced. Baselines are made only on CI's runner image; the spec skips on Windows. A manual run with `update-visual-baselines` regenerates them as a download. Until baselines are committed the job skips the comparison with a notice. The first baselines still have to be made by that run and committed.
- **Weekly dependency update PRs** (`dependency-updates`, idea 230). `.github/dependabot.yml` covers every pin location (actions, both Dockerfiles, compose's Postgres, npm, the backend's and Python e2e suite's pip pins), Mondays 04:00 UTC before the scheduled CI run; minor and patch grouped per entry, majors one by one, at most 5 open per entry. Node, Postgres, `fast-check`, React 18 family and TypeScript majors are never offered. Paired pins and the generated `constraints.txt` files are finished by hand (README "Finishing a dependency PR"); nothing merges by itself.

### Fixed
- **CI on `main` was red since 0.46.0.** Jest: the Watchlist pagination, pins and teaching-empty-states tests rendered `WatchlistPage` without `RatingsContext`, which it needs since it rates through `useRateTitle`. Backend: ruff failed on long lines in `test_vuln_gate.py` and a mutable `CI_TAGS` class attribute. e2e: the theme-menu checks (TS and Python) matched the sidebar's nav menu too; the sidebar's theme menu is now named "Theme" for screen readers, and the checks find it by that name; in forced colors the Search tab's ink bar stayed gold, because antd's rule loads after `App.css` (now `!important`).
- **The keyboard shortcuts list didn't close on an Escape pressed right after it opened**, before antd moved focus into it. It now closes on any Escape from the page while open.

### Tests
- `test_compose_config.py`: every pin location has a Dependabot entry (weekly, grouped, limit 5), the held-back majors are ignored, no auto-merge in CI.
- `scripts/__tests__/bundleSize.test.js` (`node --test`): entry and total measured with maps skipped, under and over budget, a missing or bad budget file and a build without a main chunk are errors, the checked-in budget is valid.
- `e2e/visual.spec.ts` (`@visual`): 7 pages × 2 themes × 3 widths, Linux only.
- `test_compose_config.py`: backup and restore services (db image, `.env.db` only, photos read-only, `backups` volume, restore profile-gated), `backup.sh`'s interval and retention checks run through `sh`.
- `test_setup_script.py` (the script's output loads into the real settings with `DEBUG` off, a second run changes nothing, no secret in the output, bad answers write nothing), `test_settings_fail_closed.py` (`TRUST_FORWARDED_PROTO` off, on, invalid), `test_compose_config.py` (the TLS overlay: Caddy digest, no nginx ports, two proxies, trust only there).
- Run 2026-12-12: typecheck and lint clean; the changed Jest suites (KeyboardHelp, the three Watchlist/empty-state suites, ThemeChoice, AppShell: 56 tests); `test_compose_config`, `test_setup_script`, `test_settings_fail_closed`, `test_app_config`, `test_vuln_gate` (105 tests); `node --test` for the bundle scripts (5); ruff; `sh -n` on both backup scripts. Not run locally: the e2e suites (visual, theme menu, forced colors, keyboard grids) and anything needing Docker (TLS overlay, backup service, restore drill): CI runs them.

## [0.49.0] - 2026-12-12

Keyboard-driven poster grids (F5, idea 72's first step) and three I1 deploy-and-CI ideas from `ideas.md` (232 with 235, 233 with 238, 231), built as four OpenSpec changes: `keyboard-grids`, `compose-stack-smoke`, `ci-schedule-and-skips` and `vulnerability-scans`. `keyboard-grids`, `compose-stack-smoke` and `ci-schedule-and-skips` archived 2026-12-12 with their specs synced (`accessibility`, `ci-pipeline`, `tmdb-live-checks`) after the local checks passed; `vulnerability-scans` stays open until the first CI scan report fills the allowlist (backlog item 79). The stack, upgrade and image-scan checks, the schedule and the path filter run only on GitHub.

### Added
- **Keyboard grids** (`keyboard-grids`, idea 72). In every poster grid (Movies, TV, Anime, Search's three tabs, company and keyword pages, People, the library pages and the detail, person and collection grids) the arrow keys move focus card to card by position on screen (no column count or width check), Home/End to the first and last loaded card; Tab order is unchanged. On a focused movie or TV card, `w` and `m` click the card's own watchlist and watched buttons (`data-card-action`), so the write, the Mark as Watched dialog and the message are the button's; `m` never unmarks (the watched button drops its marker once watched), since a stray key would delete the watch's date, zone, runtime and platform. `?` opens a "Keyboard shortcuts" dialog (`KeyboardHelp`) listing grid, card and rate-page keys. None of these fire in a field, dialog, drawer or menu, or with Ctrl/Alt/Meta held: the rate page's guard moved to `src/utils/keyTargets.ts` and all three share it. New `useGridKeys` hook (`src/hooks/useGridKeys.ts`).
- **Full-stack check in CI** (`compose-stack-smoke`, ideas 232 and 235). The `docker` job starts the real `docker-compose.yml` with the images it just built (`.github/ci/compose.ci.yml`, `--no-build`, secrets generated per run, `DEBUG` off) and, through nginx alone (`.github/scripts/smoke-stack.sh`), checks health, registration, sign-in, a watchlist add and read-back, and the API's security headers with no compression. An upgrade check builds the backend from the change's starting commit (PR base or the previous `main` commit; there are no release tags), seeds a demo library with `seed_demo`, swaps in the new backend on the same volumes and fails if the library's counts change. Job cap 20 → 35 minutes.
- **Weekly CI run and live TMDB checks** (`ci-schedule-and-skips`, idea 233). The workflow also runs Mondays 06:17 UTC and by hand; those runs add a `live-tmdb` job (`RUN_LIVE_TMDB=1 pytest -m live_tmdb`), the only job given the `TMDB_API_KEY` repository secret, never on a push or pull request, passing with a notice while the secret isn't set.
- **Vulnerability scans in CI** (`vulnerability-scans`, idea 231). A `security` job runs `pip-audit` over `backend/constraints.txt` (pinned in `backend/requirements-audit.txt`) and `npm audit --omit=dev`; the `docker` job scans both built images with Trivy (`aquasec/trivy` pinned by digest, `--ignore-unfixed`). One stdlib gate, `.github/scripts/vuln_gate.py`, lists every finding in the job summary and, in `enforce` mode, fails on an unlisted high or critical finding (pip-audit's advisories carry no severity, so they count as high) or on a `security/allowlist.json` entry without a reason or past (or more than 90 days before) its review date. A report that can't be read fails in either mode. Lands in `report` mode until the first CI report fills the allowlist.

### Changed
- Pushes and pull requests that change only Markdown, `docs/` or `openspec/` no longer start CI (`ci-schedule-and-skips`, idea 238). With required checks this would need job-level filters instead (CLAUDE.md).
- `react-scripts` moved to `devDependencies` (the build toolchain, not bundle code; the image's `npm ci` still installs it). `npm audit --omit=dev` drops from 87 findings to 3 (`follow-redirects`, `react-router`, `react-router-dom`).
- `requirements-audit.txt` and `security/` are kept out of the image build contexts; scanner reports are git-ignored.

### Review fixes (before release)
- `m` on a card never unmarks: `MediaCard`'s watched button carries `data-card-action` only while it would mark, since a stray key would delete the watch's date, zone, runtime and platform. Unmarking stays a click; the `?` list says "Mark as watched".
- The Movies, TV, Anime, Search, company/keyword and People grids render through `MediaGrid` (new `label` option for a named region), so `useGridKeys` is applied only in `MediaGrid` and `MediaCardGrid`.
- CI `concurrency` is per pull request, else per run (`github.run_id`): the weekly and manual runs shared main's group, where GitHub cancels an older pending run even with `cancel-in-progress` off.
- The docker job sets `COMPOSE_FILE` once; Trivy scans `docker save` archives with one DB cache, without the Docker socket, and runs right after the image builds; `VULN_GATE_MODE` is set once for the workflow.
- `live-tmdb` turns `RUN_LIVE_TMDB` on only when the secret is set (one notice step, no per-step guards), reuses the backend job's Postgres service through a YAML anchor and collects only `test_tmdb_live.py`.
- `vuln_gate.py`: severity alone decides what blocks; a package pip-audit couldn't audit (`skip_reason`) is an `unaudited` blocking finding, allowlistable.
- `smoke-stack.sh`: one JSON payload helper, the check's password masked in the log, and no bundle cache-header check (`smoke-frontend.sh` checks it on the same image).
- `test_compose_config.py`: one `_block` helper and one parsed `ci.yml`, a shared action-pin pattern, and new checks that CI's Postgres image equals compose's and that Trivy mounts no Docker socket.

### Tests
- Jest: `useGridKeys.test.tsx` (stubbed 3-column layout: row ends, up/down, Home/End, edges, fields, portalled dialogs, modifiers, Tab untouched), `gridCardKeys.test.tsx` (`w`/`m` through the card's own buttons and messages; `m` does nothing on a watched title), `KeyboardHelp.test.tsx`, and `KeyboardHelp` in `dialogsAxe.test.tsx`.
- e2e: `keyboard-grids.spec.ts` (desktop): arrows across the Movies grid, `w` adds to the watchlist, `?` opens the key list.
- `test_compose_config.py`: the CI override (only compose's services, only the CI image tags, no build/volume/port), the docker job's stack steps, the schedule and path filter, the key only in `live-tmdb` and only on schedule or by hand, the Trivy digest, the exact pip-audit pin, the security job, `react-scripts` a dev dependency and the image install keeping dev dependencies.
- `test_vuln_gate.py`: fixture reports (listed, unlisted, expired and bad entries, report mode, unreadable reports).
- Typecheck, lint, the changed Jest files, `test_compose_config.py`, `test_vuln_gate.py` and `bash -n` pass locally (2026-12-12); e2e, the Docker steps, the schedule and the scans run only in CI. The run caught a `vuln_gate.py` summary missing its final newline and `noUncheckedIndexedAccess` guards in `useGridKeys`.

### Docs
- README (keyboard keys, new files, the CI jobs, schedule, scans and the 60-day schedule pause), features.txt, CLAUDE.md (keyboard grids, the CI stack and upgrade checks, the weekly live job and the path-filter caveat, the scanners and the allowlist rule), `docs/ARCHITECTURE.md` (why the upgrade base is the change's starting commit; the schedule, live job and path filter), BUG_BACKLOG (item 79, the "Deploy checks" note), `ideas.md` 72, 231, 232, 233 and 238 marked built in 0.49.0.

## [0.48.0] - 2026-12-12

Two more F5 shell and theme ideas from `ideas.md` (226, 73), built as two OpenSpec changes: `crash-screen-actions` and `forced-colors-support`. Both archived 2026-12-12 with their specs synced (`load-states`, `accessibility`); typecheck, lint, Jest and the backend config tests pass, and the browser survey (forced-colors 1.1, 2.2; system-theme's 1366×768 sidebar check) is done. The e2e specs run in CI. No backend logic, migration or API change. `/simplify`, `/code-review` and `/security-review` ran (backlog item 78).

### Added
- **Friendlier crash screen** (`crash-screen-actions`, idea 226). A page that fails to render offers **Go back** (to the page the user came from, else Home, never out of the app; not shown where it would land on the same page, and any navigation clears the error screen) and **Copy details** beside Refresh. The report is four lines from `crashReport()` (`src/utils/crashReport.ts`): `CINE DB <version>`, the route pattern rebuilt from `useParams()` (`/movie/:id`, `/reset-password/:uid/:token`; no ids, tokens, search terms, query string or hash, and only the first segment on an unmatched mailed-link path), the error with query strings cut and capped at 300 characters, and the UTC time. No user agent; nothing is sent anywhere. When the clipboard refuses, the report shows as selectable text ("Error details"). The root boundary, outside the router, keeps Refresh only.
- **App version in the bundle.** `APP_VERSION` (`src/constants/app.ts`) from `REACT_APP_VERSION`, which `Dockerfile.frontend` and CI's build set from `package.json`; `dev` otherwise. `test_compose_config.py` checks the Dockerfile line.
- **Windows contrast themes** (`forced-colors-support`, idea 73). One `@media (forced-colors: active)` block in `App.css` (system colors only, `forced-color-adjust: none` only on state marks) keeps every state visible: picked rating stars, the selected menu entry, the active tab's ink bar, switches, radio buttons, segmented choices, the pressed category button on Movies, TV and Anime (which now carries `aria-pressed`), progress and password-strength bars, and a border on cards, dialogs and drawers (`!important`, since antd's own modal and drawer rules are more specific). Nothing changes outside forced colors.

### Tests
- Jest: `crashReport.test.ts` (patterns, mailed links, query strings cut, long messages) and `ErrorBoundary.test.tsx` (the three actions, Go back to `from` or `/home`, Copy, refused or missing clipboard, the root boundary, an axe check of the open error screen).
- e2e: `forced-colors.spec.ts` (desktop, `forcedColors: "active"`): computed-style checks of each mark against the browser's `Highlight`.
- `test_compose_config.py`: the build sets `REACT_APP_VERSION`.
- None of these have run yet.

### Docs
- README (new files, tests and e2e spec), features.txt, CLAUDE.md (the route fallback's actions and the report's no-address-values rule, `APP_VERSION`; the forced-colors block and when a new control needs a rule there).
- `ideas.md` 226 and 73 marked built in 0.48.0; backlog item 78 widened to the four F5 changes, with what's left (forced-colors survey, the no-change look, Stats charts under forced colors).

## [0.47.0] - 2026-12-12

The first two F5 shell and theme ideas from `ideas.md` (219 with 220, 221), built as two OpenSpec changes: `deploy-safe-tabs` and `system-theme`. Both archived 2026-12-12 with their specs synced (new `app-updates`; `load-states`, `theme-readability`), after the tests and the sidebar height check at 1366×768 passed (see 0.48.0). No backend logic, migration or API change. Reviewed under backlog item 78.

### Added
- **Tabs that survive a deploy** (`deploy-safe-tabs`, ideas 219 and 220). Every route page loads through `lazyPage()` (`src/utils/lazyPage.ts`): when a page's chunk is gone after a deploy (`ChunkLoadError`, "Loading (CSS) chunk"), the tab reloads once at the same address, and a second failure within 60 s (`cinedb_chunk_reload` in sessionStorage) shows the route's error state instead of looping. A tab open for 10 minutes checks, when it comes back to the foreground and at most every 10 minutes, whether the served `index.html` names other `/static/js/` scripts than the ones it runs (`src/utils/appVersion.ts`, one `GET /`, `no-store`), and shows "A new version of CINE DB is available" with Reload and Later (`UpdateNotice`, above the bottom nav on phones). The running set is recorded before React renders, and webpack's own chunk scripts are skipped, so a page still loading is never taken for a new version. No `version.json`, build step or nginx change; nothing shows under `npm run dev`.
- **System theme** (`system-theme`, idea 221). The theme choice is Dark, Light or System; System follows the device's light/dark setting live and is the default on a device that never chose (a saved Dark or Light is kept). `cinedb_theme` gains the value `"system"`; `UIContext` exposes `themePreference`/`setThemePreference` and the resolved `theme`.
- **A theme control on phones.** The bottom nav's More drawer has a labelled Dark / Light / System switch (`ThemeSegmented`); phones had no theme control before.

### Changed
- The sidebar's theme button opens a Dark / Light / System menu in the same footer cell (named "Theme: <choice>"), so the sidebar gets no taller; its tooltip hides while the menu is open. The Python e2e theme tests drive the new menu. `toggleTheme` is removed.
- First paint follows the resolved theme, System included: `public/theme-boot.js`, a blocking same-origin script in `<head>` (the CSP forbids inline ones), sets `html.theme-light`/`theme-dark`, `color-scheme` and `theme-color` before the body paints, and `index.css`'s `html.theme-light body` keeps a light device from painting dark first. nginx serves `/theme-boot.js` `no-cache`; `test_nginx_conf.py` and the frontend smoke script check it.
- Both Playwright configs pin a dark device (`colorScheme: "dark"`, Python `color_scheme`), so tests with no saved theme keep today's dark default.

### Tests
- Jest: `lazyPage.test.tsx`, `appVersion.test.ts`, `UpdateNotice.test.tsx`, `themeBoot.test.ts` (the boot script against `readStoredThemePreference` + `resolveTheme` for every stored value and device, and the light first-paint CSS against the light config), `ThemeChoice.test.tsx`, an extended `documentTheme.test.ts`; the two `toggleTheme` tests rewritten for `setThemePreference`.
- e2e: `app-updates.spec.ts` (a 404 page chunk reloads once then shows the error state; a changed `index.html` under `page.clock` shows the notice and Reload reloads) and `system-theme.spec.ts` (light first paint before the bundle, following the device live, saved Dark kept, the sidebar menu and the phone drawer).
- None of these have run yet.

### Docs
- README (Dark / Light / System, new files and tests), features.txt, CLAUDE.md (pages load through `lazyPage`; the version check needs `INLINE_RUNTIME_CHUNK=false` and `index.html` `no-cache`; preference vs resolved theme, `theme-boot.js`, the Playwright `colorScheme` pin).
- `ideas.md` 219 and 221 marked built in 0.47.0; backlog item 78 (the review) opened.

## [0.46.0] - 2026-12-11

The F4 component ideas from `ideas.md` (212 with 242, 210, 70, 208), built as four OpenSpec changes: `shared-detail-header`, `your-take-card`, `card-year-and-score` (archived 2026-12-11, specs synced: requirements added to `ratings` and `title-details`, new `media-cards`) and `axe-checks` (still open until a CI run shows its shard times). No migration or API change. A `/security-review` of the whole diff found nothing; `/simplify` and `/code-review` are still open as backlog item 77.

### Added
- **Your take** (`your-take-card`, idea 210). A rated title's Reviews section opens with the user's score, review (shortened, with "more"), the day it was rated and Edit, which opens the header's rating dialog; "Add a review" when there is none. The section shows even when TMDB has no reviews, follows saves and removals at once and makes no request.
- **Year and your score on cards** (`card-year-and-score`, idea 70). Every `MediaCard` (Movies, TV, Anime, Search, company and keyword pages) shows the release year (read from the date text, so no time-zone shift) and "You 8" when rated, named "Your rating: 8" for screen readers; the line keeps its height when empty, so rows stay even. No request.
- **Accessibility checks** (`axe-checks`, idea 208). `e2e/axe.spec.ts` scans every route with axe (WCAG 2.1 A/AA) in both themes on desktop and dark on the phone, and fails on a violation not in `e2e/axe-baseline.ts` or on a baseline entry that no longer occurs. Jest scans the Rating, Mark as Watched, Add to List, CSV, backup and TMDB import dialogs (`src/testUtils/axe.ts`). `axe-core` and `@axe-core/playwright` 4.14.1, exact pins. The first survey's violations (avatar initials and selected-menu contrast, danger-button contrast, two label-in-name cases) are recorded with reasons as backlog item 76.

### Changed
- **One detail header** (`shared-detail-header`, idea 212). `DetailHeader` renders the backdrop, Back, poster, title, action row and the rating, add-to-list and mark-watched dialogs for both detail pages; `useTitleActions` holds their handlers and state in the page. Buttons, order, names and dialogs are unchanged.
- **One rating save path** (idea 242). Every rating dialog saves and removes through `useRateTitle`, so the messages read the same everywhere: "Rated {title} {score}/10" and "Removed your rating of {title}" (the Watchlist, welcome page and the Ratings page's row Delete used other wording).

### Fixed
- The frontend image build failed since 0.44.0 moved the ESLint config into `.eslintrc.js`: the file wasn't copied into the build stage, so CRA linted with its bare base config and every `react-hooks/exhaustive-deps` disable comment failed as an unknown rule. `Dockerfile.frontend` copies it now, and `test_compose_config.py` checks it is copied and not dockerignored.
- `test_bulk_import.py` expected the single watched add to ignore a past `watchedAt`, which `watch-date-picker` (0.44.0) changed on purpose; it now checks the date is kept.

### Docs
- README (Your take, shared header, card year and score, axe scan, file and test lists), features.txt, CLAUDE.md (Your take, the card meta line, the axe baseline's `desktopOnly` and `:r:` targets).
- `ideas.md` 212, 242, 210, 70 and 208 marked built in 0.46.0 and the F4 section moved under Done; backlog items 76 (the recorded accessibility violations) and 77 (the review) opened.

## [0.45.0] - 2026-12-11

The F3 page ideas from `ideas.md` (68, 204, 197 with 4, 199, 202, 49), built as six OpenSpec changes: `ratings-page`, `teaching-empty-states`, `personal-home`, `collection-pages`, `company-keyword-pages` and `follow-studios` (archived 2026-12-11, specs synced: new `personal-home`, `collection-pages`, `discover-pages` and `company-follows`; requirements added to `ratings`, `load-states`, `title-details`, `notifications`, `data-backup` and `library-reset`; `login-page` and `user-lists` changed). One migration (`0046_followed_company`). A `/security-review` of the whole diff found nothing; `/simplify` and `/code-review` are still open as backlog item 75.

### Added
- **Home** (`personal-home`, ideas 197 and 4). `/home` is where `/` and sign-in land: strips for Continue watching (up to 6 shows with progress that aren't marked watched, with their episode), To rate, New from people you follow (the bell's items), From your watchlist (pins first), For You (the first stored section) and On this day (titles watched on this date in earlier years, by each watch's logged day). Each strip hides when empty and fails on its own with Retry; only Continue watching and For You make requests, and only once the library has loaded, so a new account sees ways to start instead. No sidebar row: the CINE DB wordmark links to Home, which is first in the phone More drawer. Registration still lands on `/welcome`, and a sign-in sent from a page still returns there.
- **Ratings page** (`ratings-page`, idea 68). `/watched/ratings`, linked from Watched, lists every rating, watched or not: your score, TMDB's when the library knows it, the date rated and the start of the review. Search covers titles and review text (`useLibraryFilters`' new `getSearchText`), with a type filter, sorting and pagination; Edit opens the rating dialog and Delete confirms first, through the existing rating writes. Pagination for Watched, Watchlist and Ratings moved into `useLibraryPagination`.
- **Collection pages** (`collection-pages`, idea 199). `/collection/:id` shows a franchise in release order with seen marks, "upcoming" on unreleased parts and "N of M seen"; "Add unseen to watchlist" adds every released part not watched or listed in one bulk write. The movie page links there ("Part of …"), and "Save collection as list" moved to it.
- **Studios and keywords** (`company-keyword-pages`, idea 202). Movie and TV pages show their production companies (up to 6) and keywords (up to 20, a new `keywords` part of the same detail request, trimmed by the proxy). `/company/:id` and `/keyword/:id` list matching titles through TMDB discover with a Movies/TV switch and the usual sorts (both kept in the address), infinite scroll, Back restore and "Save these results as a list".
- **Follow a studio** (`follow-studios`, idea 49). Follow / Following on a company page; the Following page lists followed studios with Unfollow (`FollowedCompany`, `/api/followed-companies/`, 200 per account). The bell adds "From <studio>" items for releases from 32 days ago to 2 days ahead (two discover calls per uncached studio, at most 10 studios per poll, cached 6 h in its own `company_news` alias, at most 3 items per studio, none a followed person already brings), inside the existing poll deadline. Followed studios join the backup (`followed_studios.csv`), the library clear, the Danger Zone text and cross-tab sync.
- **Empty states that teach** (`teaching-empty-states`, idea 204). Empty Watched, Watchlist, Lists and Stats pages offer their fastest ways to start (`StartEmpty`): browse, import a CSV, restore a backup, rate a few titles, and Import from TMDB once a status check says the account is connected; the import dialogs open in place.

### Changed
- The show-news and studio-news bell sources share one per-id fetch loop with late results kept (`deadline_fetch.DeadlineFetcher`).
- The sign-in default and `/` open `/home` instead of `/movies`.

### Docs
- README (Home, Ratings page, collection, studio and keyword pages, followed studios, API rows), features.txt, CLAUDE.md, ARCHITECTURE.
- `ideas.md` 68, 204, 197, 4, 199, 202 and 49 marked built in 0.45.0 and moved under Done; 198 (settings page) and 203 (Stats tabs) moved next to the ideas they wait on (18, 19) and the F3 section moved under Done; backlog item 75 opened for the review.

## [0.44.0] - 2026-12-11

The F2 hooks & utils ideas from `ideas.md` (63, 189, 186, 187, 188, 64), built as five OpenSpec changes: `watch-date-picker`, `accent-insensitive-search`, `convention-guards`, `library-collection-core` and `letterboxd-export` (archived 2026-12-11, specs synced: requirements added to `mark-watched`, `library-filters`, `ci-pipeline` and `data-backup`; `library-collection-core` changes no behavior). No migration. The single watched add accepts an optional past `watchedAt`.

### Added
- **Date watched** (`watch-date-picker`, idea 63). Mark as Watched offers Today (the default, the server stamps now), Yesterday or a picked day (no future days, nothing before 1900). A past day is sent as noon of that day in the device's zone, so it reads as that day everywhere; `POST /api/watched/` takes an optional `watchedAt` under the bulk import's bounds, and the entry is placed by its date in the watched list at once.
- **Export for Letterboxd** (`letterboxd-export`, idea 64). Watched's "Export CSV" became an Export menu: "CSV (this app)" (unchanged) and "Letterboxd (movies)", with Letterboxd's import columns (`tmdbID`, `Title`, `Year`, `WatchedDate`, `Rating10`, `Review`): watched movies with their logged day and rating, plus rated movies not watched; series left out, written without a byte order mark. Not yet tried against a real Letterboxd import.
- **Accent-insensitive search** (`accent-insensitive-search`, idea 189). Every in-app text filter (library pages, Lists, Following, For You, the Calendar, the Add to List picker) matches through `matchesQuery()` (`src/utils/foldText.ts`): accents and case ignored, plus ø, æ, œ, ß, ł, đ and ı, so "amelie" finds "Amélie".
- **Convention guards** (`convention-guards`, ideas 186 and 187). The ESLint config moved to `.eslintrc.js`, whose `no-restricted-syntax` rules fail on a UTC date slice, `navigate(-1)` outside `goBack`, a TMDB `api.get` outside `sharedGet` and a hex color outside the theme files. Property-based tests with `fast-check` (pinned, fixed seed) check the CSV round trip, `cutChars`, `normalizeWatchedAt` and `parseId`.

### Changed
- **One library collection core** (`library-collection-core`, idea 188). `useWatched`, `useWatchlist`, `useRatings` and `useAbandoned` share their load machinery through `useLibraryCollection` (session generations, loading/loaded/error, `guardedReload`, quiet reloads, the sign-out reset, a ref-backed setter) and keep their own writes; their public shape is unchanged.

### Fixed
- Tests: mocks set in `beforeAll` or at module level were emptied by CRA's `resetMocks` (a `Date.now` mock returned `undefined`, which also hid the property test's first counterexample), lookups by exact button name missed antd's icon labels, and several new e2e specs had an unmocked snapshot refresh or ambiguous locators.

### Docs
- README (Export menu, accent-insensitive search, lint guards, test lists), features.txt, CLAUDE.md (the `resetMocks` and icon-label test rules).
- `ideas.md` 63, 189, 186, 187, 188 and 64 marked built in 0.44.0 and moved under Done.

## [0.43.0] - 2026-12-11

The F1 API, auth & session ideas from `ideas.md` (174, 61), built as two OpenSpec changes: `request-timeouts` and `cross-tab-library-sync` (archived 2026-12-11, specs synced: one requirement added to `load-states`, new `cross-tab-sync`). No migration or API change. The changed and new Jest and pytest files pass; the pre-commit review (`/simplify`, `/code-review`, `/security-review`) is still open as backlog item 74, and the new two-tab e2e spec runs only in CI.

### Added
- **Open tabs stay in step** (`cross-tab-library-sync`, idea 61). A successful library write in one tab (watched, watchlist, ratings, Didn't finish, lists and their items, follows, titles hidden from notifications or For You, episode progress, the bell marked seen, an import, a bulk removal or clearing the library) reaches the same account's other tabs, which reload that collection in the background. One `userApi` response interceptor maps the write's path to collection names (`collectionsForWrite`, `src/utils/crossTabSync.ts`) and posts only those names and the bound account id on a `BroadcastChannel`, coalesced over 500 ms and flushed when the page is hidden. `CrossTabSync` (mounted once in `index.tsx`) ignores other accounts and signed-out tabs, batches 300 ms, runs one reload per collection at a time and waits while the tab is hidden. Browsers without `BroadcastChannel` behave as before.
- **Request time limits** (`request-timeouts`, idea 174). Every request to the app's server or the TMDB proxy ends after 45 s with no answer (`REQUEST_TIMEOUT_MS`, `src/constants/network.ts`), and long-by-nature calls (bulk chunks, bulk removes, avatar upload, clearing the library, deleting the account) after 180 s (`LONG_REQUEST_TIMEOUT_MS`). A timed-out request shows "Can't reach the server", frees its inflight slot and lets a held dialog close or retry. Logout and refresh keep their 5 s and 10 s. `test_request_timeouts.py` keeps the default at least 10 s above gunicorn's `--timeout` and above every endpoint budget.

### Changed
- Library hooks' `reload` / `reloadLists` take `{ quiet: true }` (no reloading flag, a failure keeps the list with no error and no rethrow, still through `guardedReload`); the followed-people and muted-titles providers gain `quietReload()`, which fetches only once the list was requested in that tab.
- Account deletion goes through a `deleteAccount()` helper in `userApi.ts` (with the long time limit) instead of an inline call in Edit Profile.
- e2e: the strict catch-all is `installCatchAll()` / `expectAllMocked()` in `e2e/fixtures.ts`, so a test that opens a second tab installs it there too.

### Docs
- README (open tabs feature, request time limits), features.txt, CLAUDE.md, ARCHITECTURE.
- `ideas.md` 174 and 61 marked built in 0.43.0 and moved under Done; backlog item 74 opened for the review.

## [0.42.0] - 2026-12-11

The B7 config & startup ideas from `ideas.md` (165, 58, 168), built as three OpenSpec changes: `server-doctor`, `demo-seed` and `web-workers-env` (archived 2026-12-11, specs synced: new `server-doctor` and `demo-seed`, one requirement added to `container-deployment`). No migration, API or frontend change. The new and changed tests pass (run 2026-12-11, before commit); the pre-commit review (`/simplify`, `/code-review`, `/security-review`) is still open (backlog item 73).

### Added
- **`manage.py doctor`** (`server-doctor`, idea 165). Checks a deploy on demand and prints one line per check: TMDB accepts the API key (`/configuration`, under `TMDB_CALL_DEADLINE`), the mail backend opens a connection (SMTP logs in, nothing is sent; a console or in-memory backend is a warning), every stored TMDB session decrypts with `TMDB_SESSION_KEYS` (counts only, naming `rotate_tmdb_sessions` as the fix), the database cache tables from `settings.CACHES` exist, and no migration is unapplied. Exit status 1 when a check failed. Read-only and not a startup step; every line goes through `redact()` and a failure names only the error type. Run `docker compose exec backend python manage.py doctor` after a deploy or key change.
- **`manage.py seed_demo <username>`** (`demo-seed`, idea 58). Creates an account with a realistic two-year library for manual checks, screenshots and demos: about 150 watched titles with times, zones, runtimes and platforms (evenings and weekends more often), ratings with a few reviews and some strong disagreements for hot takes, rated-only titles, a watchlist with pins, a Didn't finish shelf, four lists, ten followed people across scopes and episode progress on five shows. Titles come from the bundled `userdata/demo_library.json` (213 real TMDB titles, generated once), so it makes no TMDB call; dates are relative to today and `--seed` fixes the shape. Everything goes through the restore's bulk views in one transaction, and the titles' shared details are stored first, so Stats fills genres, language and year without a fetch. An existing username is refused before the password prompt.
- **`WEB_WORKERS`** (`web-workers-env`, idea 168). The backend's gunicorn worker count is set per deploy from the shell or root `.env` (default 3, 1–8). Each worker is roughly 170 MB, so a small host can run one. `docker-entrypoint.sh` checks the value before `migrate` and stops with a message naming `WEB_WORKERS`; threads (8) and `--timeout` stay fixed, so every TMDB pool and time budget is unchanged.

### Changed
- `create_account`'s account creation (registration rules, locked email check, password prompt or `--password-stdin`) moved to `userdata/management/accounts.py`, shared with `seed_demo`.

### Fixed
- A malformed TMDB season answer (no episode list) crashed the whole TV page through the Episode Guide; it now shows an empty season, and malformed episode entries are dropped.
- On phones, the bell's "Notifications" tooltip stayed over its own open list after a tap and covered the first item; it's hidden while the list is open.
- CI: a stats test seeded a score the 0.41.0 database rules refuse (it now drops them inside its transaction, as the repair tests do); three e2e specs from 0.39.0 waited badly (the follow-scope select is opened through its box, the viewport check polls until the account page unmounts) or hit the crash above.

### Docs
- README: Docker setup step 4 (`doctor`), worker count on small hosts, manual checks with a demo account, upgrade notes; CLAUDE.md, ARCHITECTURE, features.txt.
- `ideas.md` 165, 58 and 168 marked built in 0.42.0 and moved under Done; backlog item 73 opened for the review and test runs.

## [0.41.0] - 2026-12-10

The B6 data-layer ideas from `ideas.md` (153, 156, 55), built as three OpenSpec changes: `db-check-constraints`, `shared-title-metadata` and `backup-diff`. A `/simplify` pass, a code review and a security review ran over all three before commit (backlog item 72), findings fixed directly; the security review found nothing. Two migrations (`0044`, `0045`).

### Added
- **Backup comparison** (`backup-diff`, idea 55). Import All from Backup now compares the backup with your library first. Each section lists what the backup has and your library doesn't (picked by default, All/None per section, 20 rows a page), how many titles you added since, and ratings, reviews or episode positions that changed (shown, never overwritten). The button restores only the picked rows ("Restore N picked"), into the lists the comparison showed; Didn't finish titles you've since watched aren't offered. If your library can't be read, Retry is offered and Import All restores the whole backup as before.
- **Database check constraints** (`db-check-constraints`, idea 153). The database refuses an unknown media type, an id of 0 or below, a score outside 0–10 or not a number, a rating off the half-point scale, a negative runtime, an impossible release year or an unknown follow scope, on every library table, so a validation slip fails one write instead of breaking every later read of the account.

### Changed
- **One TMDB fetch per title** (`shared-title-metadata`, idea 156). Stats' metadata backfill and the recommendations fill share one details request: the backfill copies genres, language and year from a fresh title-details row (no request, no daily budget), and its own fetch fills that row too. An imported title costs one lookup instead of two.
- A release year TMDB sends outside 0–3000 is stored as unknown, a language code is cut to 10 characters, and a malformed cast list no longer fails a title's genres, language and year.

### Fixed
- Older backend test fixtures created rows with id 0, which the new constraints refuse; they start at 1 now.

### Migration
- `0044_db_check_constraints`: repairs stored rows first (a NaN score becomes 0, scores clamped to 0–10, ratings snapped to the nearest half step within 0.5–10 or deleted when not a number, negative runtimes and impossible years cleared, unknown follow scopes become `all`, rows with an impossible media type or id deleted), then adds the constraints.
- `0045_mediacache_title_metadata`: `TMDBMediaCache` gains `original_language`, `release_year` and `not_found`, with the release-year constraint.

### Docs
- `ideas.md` 153, 156 and 55 marked built in 0.41.0 and moved under Done; 57 stays in B6 (needs 24).
- `input-validation`, `title-metadata` and `data-backup` specs updated; backlog item 72 records the review.

## [0.40.0] - 2026-12-10

The B5 recommendations ideas from `ideas.md` (66, 140, 141 parts 2–3, 142, 145, 146, 243), built as five OpenSpec changes: `rec-seed-status`, `taste-discover-sections`, `watchlist-in-recs`, `dismiss-recommendations` and `rotate-rec-sections`. A `/simplify` pass, a code review and a security review ran over all five before commit (backlog item 71), findings fixed directly. One migration (`0043`).

### Added
- **Don't recommend** (`dismiss-recommendations`, idea 140). Every For You and personalized card can be hidden for good, with Undo in the toast; "New from" cards keep their "Not interested" (the notification mute). A collapsed "Hidden from For You" list at the bottom of the page shows them again. Up to 5,000; they join the backup (`dismissed.csv`) and Clear my library. Hiding a title starts no recompute.
- **Watchlist sections** (`watchlist-in-recs`, idea 141). Your two newest watchlist titles you haven't watched, rated or shelved get "Because {title} is on your watchlist" sections, after the "Because you watched" ones.
- **Taste-shaped sections** (`taste-discover-sections`, ideas 66, 145, 146). Hidden gems are asked in your top genre per type (falling back to every genre when that has none); "Under 100 minutes: {genre}" for movies; blind spots: "Nothing from the {decade}s yet" and "You haven't watched anything in {language}", in your top genre, once you have at least 20 watched titles.
- **Show others** (`rotate-rec-sections`, idea 142). A section keeps up to 36 titles and shows 12 at a time; "Show others" moves to the next ones and wraps. A dismissed or newly watchlisted card is replaced from the same section. No extra TMDB calls.

### Changed
- **Seed count from the server** (`rec-seed-status`, idea 243). For You's empty state and its "based on N titles" line come from the server's own seed count (the rule the compute uses), not from the page's ratings and watched data; an account with nothing to recommend from gets an instant empty answer and starts no refresh.
- Watchlist titles are never recommended, including ones added after the recommendations were computed; watchlist writes start no refresh.
- No title is served twice across For You's sections, the personalized ones included.
- **Backups** carry the titles hidden from For You (`dismissed.csv`, restored after `muted.csv`). Older backups import as before.

### Fixed
- The Danger Zone test's mocked API lacked the muted-titles call added in 0.39.0, which failed CI's frontend job.

### API
- `GET/POST /api/recommendations/dismissed/`, `POST /api/recommendations/dismissed/bulk/`, `DELETE /api/recommendations/dismissed/<media_type>/<media_id>/`.
- Both recommendation answers carry `seedCount` (additive); sections may hold up to 36 items, the first 12 shown first.
- `POST /api/auth/clear-library/` answers a `dismissed` count too.

### Migration
- `0043_dismissed_recommendation`: the `DismissedRecommendation` table.

### Docs
- `ideas.md` B5 ideas marked built in 0.40.0 and moved under Done.
- New spec `recommendation-dismissals`; `recommendation-sections`, `recommendation-refresh`, `taste-seed`, `tmdb-live-checks`, `data-backup` and `library-reset` updated.

## [0.39.0] - 2026-12-10

The B4 social and notifications ideas from `ideas.md` (128, 129, 130, 131, 132, 133, 136), built as seven OpenSpec changes: `notifications-visible-poll`, `finish-show-prompt`, `follow-role-scopes`, `follow-nudge`, `calendar-followed-people`, `show-news-bell` and `mute-notification-items`. A code review and a security review ran over all seven before commit (backlog item 70), findings fixed directly. Two migrations (`0041`, `0042`) and one new cache table.

### Added
- **Follow scopes and roles** (`follow-role-scopes`, idea 128). Each follow has a scope: everything (the default, as before), acting only, or directing & writing (directing, writing and creator credits). Change it on the person's Following card or on their page. The bell, mark-seen and "New from" count only titles in scope, and each item says the person's role ("as Tyler Durden", "Director", at most two roles).
- **Follow nudge** (`follow-nudge`, idea 132). Rating a title 9 or more on its movie or TV page offers to follow its director (or the show's creators, at most two) with the directing & writing scope and its lead with the acting scope, only people you don't follow yet. "Not now" hides it for the visit. No extra request: the people come from the page's loaded credits.
- **Finish a show** (`finish-show-prompt`, idea 131). On a TV page, progress at the last aired episode of a show that has ended or been canceled offers "Mark as watched", through the usual Mark as Watched dialog (series runtime prefilled). Shows still airing never get it.
- **Show news in the bell** (`show-news-bell`, idea 136). For shows you track and haven't marked watched: "S3E4 is out" when an episode past your progress aired in the last 30 days, and "Season 4 starts <date>" when a new season is dated. Episodes are named by number only. Items open the show on that season (`/tv/:id?season=n`, which the Episode Guide now honours).
- **Not interested** (`mute-notification-items`, idea 129). Hide a title from the bell and every "New from" section for good, with Undo in the toast; a muted show loses its show news too. The Following page lists hidden titles with Unmute. Up to 1,000; they join the backup (`muted.csv`) and Clear my library.
- **Followed people on the Release Calendar** (`calendar-followed-people`, idea 133). A "From people you follow" switch adds the window's dated releases from people you follow (each follow's scope applies), marked with who they're from and included in the `.ics` export. It reads only what the bell already saved, says when some people aren't loaded yet, and a failure there keeps the popular releases.

### Changed
- **Background tabs don't poll** (`notifications-visible-poll`, idea 130). The notifications poll runs only while the tab is visible; coming back polls once only if a poll or a follow-change refresh fell due meanwhile.
- **Backups** carry each follow's scope (`followed.csv` `scope` column; blank or unknown restores as everything) and the muted titles (`muted.csv`). Older backups import as before.

### Fixed
- Select-mode buttons were announced with their icon's name ("check Select"); they're named by their text alone.
- The Watchlist and Watched header buttons overflowed a phone screen since 0.38.0 (Clear All went partly off-screen); the row now wraps.

### API
- `PATCH /api/followed-people/<person_id>/` `{scope}`; follow answers carry `scope`, and follow `POST` and the bulk restore accept it (additive).
- `GET /api/followed-people/upcoming/?from&to`: followed people's dated releases in a range of at most 31 days, from the cache only, with `uncachedPeople`.
- `GET/POST /api/notifications/muted/`, `POST /api/notifications/muted/bulk/`, `DELETE /api/notifications/muted/<media_type>/<media_id>/`.
- Notification items carry `kind` (`release`, `episode`, `season`) and `role` (additive).

### Migration
- `0041_followed_person_scope`: `FollowedPerson.scope` (default `all`).
- `0042_muted_title`: the `MutedTitle` table.
- Cache: a new `show_status` alias (table `show_status_cache` in production, made by the existing `createcachetable` startup step). Person credits move to `person:v4` keys, so they're fetched again over the first polls after the upgrade.

### Docs
- `ideas.md` B4 ideas (128–133, 136) marked built in 0.39.0 and moved under Done; 49 (follow a studio) stays open.
- New specs `follow-scopes`, `follow-nudge`, `finish-show` and `notification-mutes`; `notifications`, `release-calendar`, `spoiler-shield`, `data-backup` and `library-reset` updated.

## [0.38.0] - 2026-12-09

The B3 library ideas from `ideas.md` (47, 118, 119, 120, 122 step 1, 123 with 48), built as six OpenSpec changes: `did-not-finish`, `library-multi-select`, `list-tools`, `library-snapshot-refresh`, `watchlist-pins` and `push-ratings-to-tmdb`. A code review ran over all six before commit (backlog item 69), findings fixed directly.

### Added
- **Didn't finish shelf** (`did-not-finish`, idea 47). Movie and TV pages get "Didn't finish" beside Mark as Watched for a title you haven't watched (its dialog offers to take the title off the watchlist too). Shelf titles have their own page, `/watched/didnt-finish`, linked from Watched with its count. A title is never both watched and on the shelf: marking it watched takes it off, and a watched title can't be shelved. Shelf titles are never recommended and never seed a section; Stats doesn't count them. Up to 20,000 titles; the backup carries them as `didnt_finish.csv`, and "Clear my library" clears them.
- **Select mode** (`library-multi-select`, idea 118). Watched, Watchlist and list pages get Select: a checkbox per card, shift-click for a range, select all on the page, Escape or Done to leave. On the selection: Add to list (all three), Mark watched (Watchlist: one dialog, runtimes looked up at a steady pace, no platform) and Remove (confirmed with the count). Changing search, filter, sort or page clears the selection.
- **List tools** (`list-tools`, ideas 123 and 48). A list page can Duplicate the list ("<name> (copy)", same order) and Merge into another list (titles already there skipped; optionally delete the source, only when every title got in). Watched and Watchlist get Save as list for everything the current search, filter and sort select, in that order (the Watchlist's pinned titles first). A movie in a TMDB collection gets Save collection as list, parts in release order. Each tool reports added, already there and over a limit.
- **Pinned watchlist titles** (`watchlist-pins`, idea 119). A pin button on Watchlist cards; pinned titles that match the current search and filters show in a Pinned band above the grid, newest pin first. Up to 50 pins. Pins survive the Watchlist CSV and the backup (`pinned_at` column); a restore never pins past the limit and says how many came in unpinned.
- **Send my ratings to TMDB** (`push-ratings-to-tmdb`, idea 120). With TMDB connected, Edit Profile reads your TMDB ratings, shows how many app ratings TMDB is missing or holds with a different score, and sends those at a steady pace with progress, waiting out a rate limit and resuming where it stopped. The server sends each rating as stored at that moment; it never deletes or changes a TMDB rating the app doesn't have. A refused session marks the connection "needs reconnecting" and stops.

### Changed
- **Stored titles stay current** (`library-snapshot-refresh`, idea 122 step 1). Opening a movie or TV page updates the title, poster and score stored with your library rows for it (watchlist, watched, lists, ratings, the shelf) when they're out of date, in one request. A missing poster or blank title never erases a stored one, a score moves only from 0 or by 0.1, and a failure is silent.

### API
- `GET/POST /api/abandoned/`, `POST /api/abandoned/bulk/`, `DELETE /api/abandoned/<id>/`: the Didn't finish shelf (paginated; bulk create-only like the other collections).
- `POST /api/watchlist/bulk-remove/`, `/api/watched/bulk-remove/`, `/api/lists/<id>/items/bulk-remove/`: up to 500 `{mediaId, mediaType}` per request; Watched schedules one recommendations refresh per request.
- `POST /api/library/snapshot/`: update the stored title, poster and score of every library row for one title.
- `POST /api/tmdb-auth/push-ratings/`: send up to 2 stored ratings to TMDB per request (throttle `tmdb_push: 60/min`); a `409` part way carries `sent`/`skipped`/`failed`.
- Watchlist entries carry `pinnedAt`; `PATCH /api/watchlist/<id>/` accepts `{pinned}`; the watchlist bulk endpoint accepts `pinnedAt` and answers `pinsDropped` (additive).

### Migration
- `0039_watchlist_pinned_at`: `WatchlistEntry.pinned_at` (nullable).
- `0040_abandoned_entry`: the `AbandonedEntry` table.

### Docs
### Docs
- `ideas.md` B3 ideas (47, 48, 118, 119, 120, 122 step 1, 123) marked built in 0.38.0 and moved under Done.
- `ideas.md` F3 reviewed against the code (2026-12-09) and its two sections (66–68, 197–207) merged into one "F3 Pages: deep dive": seven ideas kept and updated (P1: 68 now a ratings page with review search, 204 empty states that teach, 197 a personal home, 199 collection pages; P2: 198 settings as a page, 202 company and keyword pages, 203 Stats split into tabs), 66 moved to B5 as personal hidden gems, 201 merged into 136, 207 into 72, the franchise half of 8 into 199, and four dropped with reasons (67, 200, 205, 206).
- `ideas.md` F4 reviewed against the code (2026-12-09) and its two sections (70, 208–218, plus 242) merged into one "F4 Components: deep dive": five ideas kept and updated (P1: 212 shared detail header, 210 your take on the detail page, 70 now year and your score on cards, 208 axe checks; P2: 242 one save path for rating dialogs), 215 merged into 70, 213 into 74, and six dropped with reasons (209, 211, 214, 216, 217, 218).
- `ideas.md` F5 reviewed against the code (2026-12-09) and its two sections (72–73, 219–229) merged into one "F5 Shell & theme: deep dive": five ideas kept and updated (P1: 219 tabs that survive a deploy, 221 follow the system theme; P2: 226 friendlier crash screen, 73 now Windows contrast themes, 72 TV mode with keyboard grids first), 220 merged into 219, 228 into 31, and six dropped with reasons (222–225, 227, 229).
- `ideas.md` I1 reviewed against the code (2026-12-09) and its two sections (74–76, 230–241) merged into one "I1 Deploy & CI: deep dive": eight ideas kept and updated (P1: 232 full-stack compose smoke with an upgrade step, 233 scheduled weekly run with the live TMDB checks, 231 vulnerability scanning, 230 dependency updates through Dependabot, 238 skip docs-only pushes; P2: 76 now a self-host deploy kit, 74 visual regression, 75 bundle-size budget), 235 merged into 232, 236 and 239 into 76, and four dropped with reasons (234, 237, 240, 241). Every module's ideas are now reviewed; the module-ideas section is a pointer.

## [0.37.0] - 2026-12-09

The B2 TMDB access ideas from `ideas.md` (111, 43 with 106, 112), built as three OpenSpec changes: `trim-detail-answers`, `tmdb-outage-fallback` and `tmdb-budget-notice`. `/simplify` and a code review ran over all three before commit (backlog item 68), findings fixed directly. One migration (`0038`); no dependency change.

### Added
- **Saved data during a TMDB outage** (`tmdb-outage-fallback`, idea 43). When TMDB can't be reached (connection error, timeout, `5xx`, rate limit, refused key), the server answers with the last copy it fetched instead of an error: a title's or person's details and genre lists up to 7 days old, browse lists (trending, discover, popular…) up to a day. Searches are kept only while fresh, so one-off queries don't push saved details out. A `404` still passes through.
- **One notice for saved data** (`tmdb-outage-fallback`). While pages show saved data, one notice above the page says "TMDB can't be reached right now. Showing saved data, which may be out of date." When TMDB is unreachable and nothing was saved, it says some pages can't load until TMDB is back. It's announced politely to screen readers, disappears once TMDB answers again, and a closed notice stays closed until the next outage.
- **Pause calls to an unreachable TMDB** (`tmdb-outage-fallback`, idea 106). After 5 failures with no success between them, across at least 3 different requests, the server stops calling TMDB for 30 seconds: it answers saved copies, or `503` with `Retry-After` when it has none, then lets one call through to test. One title TMDB keeps failing on, retried, can't trigger it, and neither can the server's own queue being full.
- **Budget notice** (`tmdb-budget-notice`, idea 112). After a big import, when title details still wait for TMDB and today's 1,000-title fetch budget is spent, Stats says "Details for N titles are still being fetched; more tomorrow." and For You says it's built from part of the library for now, never promising more than a day's fetches.

### Changed
- **Smaller detail answers** (`trim-detail-answers`, idea 111). The server keeps only what the movie and TV pages show (10 backdrops, no posters or logos, 15 cast, a movie's directors only, no TV crew) before caching and answering, so a popular title's page downloads a fraction of what it did.
- The TMDB cache keeps each answer compressed with its fetch time, and holds up to 5,000 entries in production (was 2,000). Existing cached entries aren't read after the upgrade (new key prefix), so the first visits refetch.

### API
- TMDB proxy answers carry `X-Cache: STALE` for a saved copy served after a failed refetch (besides `HIT`, `MISS` and `BYPASS`); `X-Cache` is exposed to cross-origin clients.
- TMDB proxy: `503` `{error, code: "tmdb_unavailable"}` with `Retry-After` while calls are paused and nothing is saved.
- `GET /api/stats/` adds `metadataPending` and `tmdbBudgetSpent` (additive).
- The recommendation endpoints add `detailsPending` and `tmdbBudgetSpent` to every answer (additive).

### Migration
- `0038_rec_details_pending`: `UserRecommendationCache.details_pending` (default 0). Filled on the next refresh.

## [0.36.0] - 2026-12-09

Two ideas from `ideas.md`, built as OpenSpec changes: 42 step 2 (`invite-by-mail`) and 95 with 141 part 1 (`taste-seed`). `/simplify` and a code review ran over both before commit (backlog item 67), findings fixed directly. No migration, no dependency change.

### Added
- **Invite by mail** (`invite-by-mail`, idea 42 step 2). `manage.py create_account <username> --email <address> --invite` creates the account without asking for a password (it gets a random one nobody sees) and mails the address a link to choose one. The link is the password-reset link, so it works for the reset lifetime (1 hour by default); after that, "Forgot password?" with that address sends a new one, as the mail says. The mail is sent before the command ends; if sending fails the account is kept and the command exits with an error naming the failure type. `--invite` needs `--email` and can't be combined with `--password-stdin`.
- **Rate a few titles after sign-up** (`taste-seed`, ideas 95 and 141 part 1). A new account now lands on a welcome page with this week's trending movies and shows; tapping one opens the rating dialog. Nothing is marked watched. Continue to For You once a title is rated above 4, or skip to Movies. For You's empty state links to the page.

### Changed
- Titles rated above 4 but never marked watched now feed recommendations like watched titles: their genres and cast count toward For You, they can seed a "Because you rated …" section, and they join the taste clusters (three usable titles of either kind are enough). This is also what makes a TMDB library import show up in For You. For You counts them before showing its empty state.
- A completed password reset now marks the account's address verified: the reset link only works at the address it was mailed to, which is what the confirmation link proves. This is also how an invited user's address becomes verified.
- A recommendations refresh loads the watched and rated titles once and fills title details once for both For You and the taste sections (it did both twice, so one refresh could fetch twice the per-refresh cap and take two daily-budget grants).

### Fixed
- The startup warm-up now also precomputes recommendations for users who have only rated titles, and the startup cache prune keeps the stale title rows those ratings seed from (it kept only watched titles', so an outage after a restart left rated seeds without genres).
- The welcome page offers "Show my recommendations" only once a rating above 4 is saved; with only lower ratings it says they don't shape For You, instead of leading to an empty page.
- A password reset whose account is deleted at the same moment answers "invalid or expired" instead of a server error.
- For You's empty-state bulb is readable in the light theme.

## [0.35.0] - 2026-12-08

Three B1 Auth & account ideas from `ideas.md` (94, 88, 78), built as OpenSpec changes. `/simplify` and a code review ran over all three before commit (backlog item 66), findings fixed directly. Two migrations (`0036`, `0037`); no dependency change.

### Added
- **Import from TMDB** (`tmdb-library-import`, idea 94). With a TMDB account connected, "Import from TMDB" (Edit Profile, and offered once right after connecting) reads that account's rated movies, rated TV, movie watchlist and TV watchlist, shows how many were found, and on confirmation adds them to your ratings and watchlist. It only adds: a title you already rated or listed here stays as it is. Scores are taken as they are (same 0.5–10 scale), dated at the import, and never sent back to TMDB. Rated titles are not marked as watched (TMDB records no watch date), so the import alone doesn't change For You; that needs idea 141. Rated episodes aren't imported. Reading goes one page a second, waits out a rate limit, and a failed page writes nothing and can be retried from where it stopped. Not yet run against a real connected TMDB account: tests use TMDB's documented shapes.

- **Email verification** (`verify-email`, idea 88). Registering with an email, or changing it, mails a confirmation link to that address. Opening the link shows a page with one button; pressing it marks the address verified (loading the page alone does nothing, so a mail scanner can't verify it). Edit Profile shows "Verified" or "Unverified" beside the email, with "Send confirmation link again" for an unverified one. It is soft: an unverified account signs in and works exactly as before. Changing the address makes it unverified again and ends links sent to the old one; links work for 3 days. Existing accounts start unverified and are mailed nothing until they ask. Needs a working mail backend, like password reset.

- **"This wasn't me" link in change notices** (`undo-account-change`, idea 78). The mails sent when an account's email or username is changed now carry a link, valid for 7 days, instead of telling you to contact support. Its page explains what it does and has one button: it puts the notified address back on the account, replaces the password with one nobody knows, signs every device out, clears the failed-attempt count, and mails that address a link to set a new password. It works once, and any later password change ends it. If another account has taken the old address meanwhile, the account's email is cleared and the reset link still goes to the old address. The username is not changed back.

### API
- `POST /api/auth/undo-change/` (new, no sign-in): `{token}`; one `400` "This link is invalid or has expired." for every unusable link; 10/hour.
- `POST /api/auth/verify-email/send/` (new, signed in): mails the link again; `400` with a reason for no address or an already verified one; 5/hour per user.
- `POST /api/auth/verify-email/confirm/` (new, no sign-in): `{token}`; one `400` "This link is invalid or has expired." for every unusable link; 20/hour.
- The user object (`register`, `login`, `profile`) adds `email_verified` (additive).
- `GET /api/tmdb-auth/library/?kind=<rated_movies|rated_tv|watchlist_movies|watchlist_tv>&page=N` (new): `{page, totalPages, items: [{mediaId, mediaType, title, posterPath, voteAverage, userRating?}]}`. `409` without a usable connection (a refused session also marks it), `502` on any other TMDB failure, `400` for a bad kind or page, `429` past 60/min per user.

### Migration
- `0036_tmdb_account_id`: adds `TMDBProfile.tmdb_account_id` (nullable integer). Rollback drops the column.
- `0037_email_verified`: adds `Profile.email_verified` (boolean, default false). Rollback drops the column; outstanding links then lead to the not-found page.

### Deploy
- `nginx.conf`: `/verify-email/…` and `/undo-change/…` are redacted in the access log (address and referer) and served with `Referrer-Policy: no-referrer`; the smoke script checks both pages. Deploy backend, frontend and nginx together. Checked statically only (`test_nginx_conf.py`) until CI's `docker` job runs its smoke script.

### Fixed (code review before release, backlog item 66)
- An email-confirmation link could mark a different address verified if the account's email changed at the same moment; the check and the flag now run under the account's row lock.
- After an import found the TMDB connection refused, Edit Profile kept showing "Connected"; it now switches to "Needs reconnecting" right away.
- A TMDB account id TMDB no longer recognises made every import fail until a reconnect; it is now forgotten and asked for again on the next try.
- "This wasn't me" and a profile change to the same address at the same moment could deadlock (one failed with a server error); both now take their locks in the same order.
- A change notice's "this wasn't me" link could be dead on arrival when a password reset landed while the change was being saved; it is now bound to the password in force.
- After "Secure my account" on a tab still signed in, "Go to sign in" bounced into the app until the ended session failed; that tab is now signed out once the account is secured.

### Internal
- `tmdb_connection.py`: the connection helpers rating sync used (`usable_session_id`, `mark_needs_reconnect`) moved out of `ratings_views.py`, shared with the import (`usable_connection`, `store_account_id`, `forget_account_id`).
- `/simplify`: signed-link tokens share one loader and one lifetime formatter; password reset and the undo share `_reset_url`; the two mailed-link pages share `useLinkAction()` and `LinkButton`; `isPublicLinkPath()` with one path list replaces three per-route helpers.

## [0.34.0] - 2026-12-08

Five B1 Auth & account ideas from `ideas.md`, built as OpenSpec changes, plus the `ideas.md` reorganization. `/simplify` and a code review ran over all five before commit (backlog item 65), findings fixed directly. Two migrations (`0034`, `0035`); no dependency change.

### Added
- **Lockout wait and way out** (`lockout-help`, ideas 79 and 101). A sign-in refused for too many attempts now shows how long to wait ("Try again in 43 min") in a notice that stays on the page and counts down, and, for a wait over a minute (the per-username lock, not the per-IP limit), says a password reset lets you in straight away, with a link. Sign In stays enabled, and editing the username removes the notice. Without a usable `Retry-After` the old message stays.
- **Lockout mail to the owner** (`lockout-help`). When a username reaches the failure limit (sign-in, a profile update's current password or account deletion), its account's address gets one mail per window with the reset page's address. Sent off the request; the response is the same whether or not the account exists or has an address.

- **Backup before delete, and clear my library** (`account-safety-net`, ideas 82 and 100). Edit Profile's Danger Zone offers "Download a backup first" (same file and same refuse-if-incomplete rule as Export All), then "Clear my library": one password-confirmed, all-or-nothing step that removes the watched history, watchlist, ratings, lists, followed people and episode progress and keeps the account, profile, photo and TMDB connection. Every part of the app shows the empty library at once, and recommendations are recomputed once. Importing a backup afterwards restores it exactly. Ratings already sent to TMDB stay there.

- **Registration modes** (`registration-modes`, idea 42 step 1). `REGISTRATION=closed` in the backend env (and a restart) stops new sign-ups: the register endpoint answers `403` without looking at the details, the sign-in page stops offering Register and `/register` says registration is closed. The pages read the mode at run time, so no frontend rebuild is needed; if it can't be read they behave as open. `manage.py create_account <username> [--email] [--password-stdin]` creates accounts in either mode under registration's rules. Default stays `open`. Any other value stops startup.

- **TMDB connection health** (`tmdb-connection-health`, idea 81). When TMDB refuses a rating sync because your TMDB session is no longer accepted (revoked or expired on TMDB's side), Edit Profile now shows "Needs reconnecting" with Reconnect TMDB and Disconnect, and says new ratings aren't reaching TMDB, instead of "Connected". Syncs pause until you reconnect; the local rating is always saved. A refused server key never marks anyone. Ratings made while it was broken aren't sent afterwards.
- **Signed-in devices** (`signed-in-devices`, idea 77). Edit Profile has a Devices tab listing where your account is signed in (a coarse label such as "Chrome on Windows", when it signed in and was last active, and which one is this device), with Sign out per device and "Sign out all other devices". A signed-out device stops at its next sign-in renewal, up to an hour later. Sessions from before this release show as "Unknown device" until they next renew. No IP addresses are stored.

### API
- `GET /api/auth/sessions/` (new): `{sessions: [{id, device, signedInAt, lastActiveAt, current}]}`, current first.
- `DELETE /api/auth/sessions/<id>/` (new): ends another session (`204`); this device's is `400`, an unknown or another account's id `404`.
- `POST /api/auth/sessions/end-others/` (new): `{ended}`. It and the session list answer `401` `{code: "session_unnamed"}` to an access token from before session names, so the client refreshes and retries.
- Access and refresh tokens carry `sid`, `dev` and `sat` claims.
- `GET /api/tmdb-auth/status/` adds `needsReconnect` (additive).
- `GET /api/auth/config/` (new): `{registration: "open" | "closed"}`, no sign-in, not rate limited.
- `POST /api/auth/register/` answers `403` `{"detail": "Registration is closed on this server."}` when closed.
- `POST /api/auth/clear-library/` (new): `{password}` → `{watched, watchlist, ratings, lists, listItems, followed, episodeProgress}` removed counts. Shares the per-username failure limit (`429` with `Retry-After`).

### Fixed (code review before release, backlog item 65)
- The Devices tab showed sign-in and last-active days in UTC; it now uses the device's day.
- A device signed in before this release can use "Sign out all other devices": the server asks it to renew (`401` `session_unnamed`), and the app renews and retries by itself.
- An ended session can no longer slip past its end through a refresh at the same moment: ending sessions and refreshing take the account's row lock, and the list leaves out ended sessions.
- A password change from a session already signed out elsewhere starts a new session instead of one that fails at its first refresh.
- Clearing the library also reloads episode progress on an open TV page.
- Edit Profile's four tabs fit a phone's dialog from 360px (tighter spacing, caption-size labels below 768px); with the default spacing the row scrolled and taps on a tab were sometimes lost. At 320px the row still scrolls.
- The TMDB status answer reads the profile row itself, not the relation cached on the request's user.
- Clear Library no longer updates the dialog after a sign-out; signing out one device no longer spins the "all others" button; `create_account` prints nested errors as plain text.

### Migration
- `0034_tmdb_needs_reconnect`: adds `TMDBProfile.needs_reconnect` (boolean, default false). Rollback drops the column.
- `0035_ended_session`: adds `EndedSession` (user, unique `sid`, `expires_at`). Rollback drops the table; leftover token claims are ignored.

### Internal
- `/simplify` before the review: `_password_gate()` shared by account deletion and library clear; `sessions.end()` owns the end's order and count; the refresh builds its token once; the Devices tab uses `useLatestOnly`; Edit Profile keeps one TMDB status state.
- `_record_login_failure` takes the username and returns the new count (`RETURNING count`); `CORS_EXPOSE_HEADERS` exposes `Retry-After` for a cross-origin frontend.

### Docs
- `ideas.md`: a Modules table (the 13 sweep modules and their paths); one brainstorm per module (ideas 40–76); a B1 Auth & account deep dive ranked P1–P3 (ideas 77–92: signed-in devices, "this wasn't me" links, unlock by email, TMDB connection health, backup before delete, magic links, TOTP, preference sync and more).
- `ideas.md` tidied: built features 1–3 and the module sweep moved to a Done section at the end, with their open follow-ups as Tier 1 entries 1a, 1b and 3a; nine overlapping ideas merged into others (numbers retired, listed under "Merged during cleanup"); the Facts section cut to "Current limits these ideas work around", each tagged with the ideas it affects.
- `ideas.md` B1 reviewed against the code (2026-12-07) and its three sections (40–42, 77–92, 94–104) merged into one "B1 Auth & account: deep dive": eleven ideas kept and updated (P1: 79 lockout wait and way out, 82 backup before delete, 42 registration modes, 81 TMDB connection health, 77 signed-in devices, 94 pull my TMDB library; P2: 101 lockout alert, 88 soft email verification, 100 replace my library, 95 taste seed, 78 "this wasn't me" link), 102 merged into 57, and sixteen dropped with reasons under "Dropped after review" (40, 41, 83–87, 89, 90, 92, 96–99, 103, 104).
- `ideas.md` B2 reviewed against the code (2026-12-07) and its two sections (43–45, 105–116) merged into one "B2 TMDB access: deep dive": four ideas kept and updated (P1: 111 trim oversized appended parts, 43 serve stale cache, 106 circuit breaker; P2: 112 budget you can see), 113 merged into 15, and ten dropped with reasons (44, 45, 105, 107–110, 114–116).
- `ideas.md` B3 reviewed against the code (2026-12-07) and its two sections (46–48, 117–127) merged into one "B3 Library CRUD: deep dive": seven ideas kept and updated (P1: 122 snapshot refresh, 123 list tools; P2: 118 multi-select, 120 push ratings to TMDB, 119 pin on the watchlist, 48 instant lists, 47 did-not-finish), 124 merged into 6, and six dropped with reasons (46, 117, 121, 125–127).
- `ideas.md` B4 reviewed against the code (2026-12-07) and its two sections (49–51, 128–139) merged into one "B4 Social & notifications: deep dive": eight ideas kept and updated (P1: 130 pause the poll in hidden tabs, 131 finish a show from its progress, 128 say why and filter by role; P2: 132 follow nudge, 129 not interested, 133 followed people on the calendar, 136 show news in the bell, 49 follow a studio), 50 merged into 136, and six dropped with reasons (51, 134, 135, 137–139).
- `ideas.md` B5 reviewed against the code (2026-12-07) and its two sections (52–54, 140–152) merged into one "B5 Recommendations & stats: deep dive": five ideas kept and updated (P1: 141 use the watchlist and unwatched ratings, 140 dismiss a recommendation; P2: 142 rotate within a section, 146 blind spots, 145 fits-your-evening), 143 and 149 merged into 19, and nine dropped with reasons (52–54, 144, 147, 148, 150–152).
- BUG_BACKLOG: references to `ideas.md` item 1 and the sweep table point to their new places.

## [0.33.0] - 2026-11-03

A second feature after the sweep: Hot takes on Stats (`ideas.md` item 3), plus `/simplify` and a code review over 0.32.0 and 0.33.0 together (backlog item 64), fixed directly. No migration or dependency change; one additive API field.

### Added
- **Hot takes on Stats** (`rating-hot-takes`, `ideas.md` item 3; archived, specs synced into `watch-stats`). From titles you watched and rated whose TMDB score is known (at least 5): your average offset from TMDB ("You rate 1.4 above TMDB on average", or in line within ±0.2), a contrarian score (average distance), and up to 5 guilty pleasures and 5 not-for-you titles with a gap of 1.5 or more, each linking to its page. Fewer than 5 says how many more ratings it needs and links to rating your watched titles. No migration, no TMDB call.

### Fixed (code review of 0.32.0 + 0.33.0, backlog item 64)
- **Rate page:** a held number key rated one title after another (repeats now ignored); keys pressed in a dialog, popover, menu or drawer over the page acted on the queue behind it; Undo removed whatever was last on its stack when it finished (so a save landing meanwhile lost its undo) and stepped back in the order saves finished, not the order you tapped.
- **Hot takes:** "Rate N more" linked to an empty rate page when every watched title was rated but some lacked a TMDB score (it now says so, with no link); the 1.5 cutoff used the exact TMDB score while the row showed it rounded (now the shown gap); the contrarian score was gold on the light theme, 1.6:1 (now brass there, like the wordmark; the rate page's done star too).
- `toWatchedEntry` is checked with `satisfies Required<WatchedEntry>`, so a left-out field is a type error; `useLists` keys its writes with `titleKey()`, and the import's own lookup key is renamed `lookupKey`; the page builds its queue through the tested `buildRatingQueue`.

### API
- `GET /api/stats/` adds `ratingHabits` (additive): `{count, minCount, unratedCount, avgOffset, contrarianScore, guiltyPleasures[], notForYou[]}`, the figures `null` and the lists empty below the minimum.

### Internal
- `/simplify` over 0.32.0 + 0.33.0 (4 agents, one diff):
  - `titleKey()` (`src/utils/titleKey.ts`) replaces three private key helpers in the library hooks.
  - The rate page sorts the history once per change to it (each time parsed once), not on every save, and counts rated titles from its undo stack.
  - `useWatched` maps rows through one `toWatchedEntry()`.
  - `RatingHabits` is a union of its two states; Stats renders Hot takes without a dead guard.
  - `rating_habits` shares the TMDB-score check with the TMDB average, sorts once, and sends titles as stored (the page labels blank ones, as for other Stats lists).
- Skipped: one shared `matchMedia` test stub (about 15 files outside the diff).

### Tests
- Backend `test_stats_hot_takes.py` (9); `MOCK_STATS` gains `ratingHabits` (mock shape test passes). Jest `HotTakes.test.tsx` (7), 727 pass (92 suites) after the review fixes. TS e2e `stats.spec.ts` + `theme-readability.spec.ts` 58 pass + 2 skip (readability now measures Hot takes text); Python `test_stats.py` 22 pass.

### Docs
- README (features, tree, tests), `CLAUDE.md` (`titleKey()`, `.accent-figure`), `features.txt`, `ideas.md`, BUG_BACKLOG item 64; `rating-queue` and `watch-stats` specs updated for the review fixes.

## [0.32.0] - 2026-11-03

A new feature after the review sweep: rating watched titles in one sitting (`ideas.md` item 2). No migration, API or dependency change.

### Added
- **Rate your watched titles** (`/watched/rate`, `rating-queue`, `ideas.md` item 2; archived, specs synced into a new `rating-queue` spec and `routing`). Every watched title without a rating, newest watched first, one at a time: ten 1–10 buttons (keys `1`–`9`, `0` for 10), Skip (to the end, this visit only) and Undo (removes the last rating made there). A tap saves through the normal rating write (TMDB sync, rating lock, recommendation refresh) and shows the next title at once; a failed save shows the error and puts the title back first, and only saved ratings are counted. Watched shows "N watched titles aren't rated · Rate them", and Recommendations suggests it from 3 unrated titles. Frontend only: no API, migration or dependency change.

### Fixed
- **A watched title's release year and language reach the app after a reload** (backlog item 63). The watched history load dropped `releaseYear` and `originalLanguage`, which only a fresh Mark as Watched filled in (found while building the rate page, which shows the year).

### Internal
- `useRatings` exposes `hasLoaded`, like `useWatched` and `useWatchlist`.
- `src/utils/ratingQueue.ts` (`buildRatingQueue`, `countUnrated`) decides "watched and unrated" for the page and its prompts.
- `navSection` treats `/watched` as a section with sub-pages.

### Docs
- README (features, tree, tests), `CLAUDE.md` (`useRatings.hasLoaded`, `ratingQueue` rule), `features.txt`, `ideas.md`, BUG_BACKLOG item 63.

### Tests
- Jest: queue util, `useRatings.hasLoaded`, rate page (11), prompt (5), nav section, watched load mapping; 716 pass (91 suites). TS e2e `rating-queue.spec.ts` (both projects) plus touched specs 59 pass + 5 skip; Python e2e watched/recommendations/ratings/a11y routing 40 pass.

## [0.31.13] - 2026-11-03

Fixes from the thirteenth and last module of the review sweep (F5, shell & theme: `fix-shell-sweep-f5`, backlog item 62; archived, specs synced into `routing`, `theme-readability`, `load-states`, `browse-filters` and `title-details`), plus the `/simplify` pass and the step 7 code review over 0.31.11 to 0.31.13 together, fixed directly. `/security-review` of the module: no findings. No migration, API or dependency change. The module sweep is complete.

### Fixed
- **Signed-in users are sent on from the sign-in pages however the address is written.** `/login/` or `/LOGIN` used to show the sign-in form to a signed-in user, who could sign in again in place with a stale library. The guard and the post-login target now match routes through the router's own `matchPath` (`isAuthOnlyPath`, `isResetPasswordPath`).
- **No light flash on load.** The saved theme is applied before React renders, and `index.html`'s body starts dark (the CSP forbids an inline script).
- **The browser follows the theme**: the address-bar color (`theme-color`), `color-scheme` (form controls) and Firefox scrollbars.
- **The sign-in, password, TMDB callback and not-found pages have their own error boundary**, inside the theme, like every other route; a crash there no longer falls to the bare root fallback.
- **A malformed restored Anime category can't crash the shell**: it's used only when it's text.
- **The filter drawer closes when you leave the browse pages or sign out**, and Back or Forward to the page it was open on doesn't reopen it (step 7 review).
- **Prime Video links open Prime Video's own search**, which works in every region, not the amazon.com US store.

### Internal
- `applyDocumentTheme()` (`src/utils/documentTheme.ts`) is the only place that sets the body class, `color-scheme` and `theme-color`.
- `TMDBMovieDetail.certifications` typed as the release-date array it holds; appended parts of the raw movie response optional; `AppContextType` picks its UI fields from `UIContextType`, and UI-only callers read `useUIContext()`.
- Dead dark-only `Layout` override removed.
- `/simplify` over the B5 + F4 + F5 diff: shared `useLatestOnly()` replaces three pick counters, one busy effect per import dialog, dead `useWatchlist.toggle` removed, one season lookup in `TVShowDetails`.
- `templateRows()` moved from `CSVUploadModal` to `src/utils/export.ts` (step 7 review).

### Docs
- `CLAUDE.md` (route guard and boundaries, theme on the document, drawer scope, genre-lookup lock, `_number()`), README tree, BUG_BACKLOG items 60–62 and the status table, `ideas.md` (sweep done), `docs/ARCHITECTURE.md` (genre lookup), `features.txt`.

### Tests
- `AppShell.test.tsx` (guard however the path is written, per-route boundary, drawer closed after leaving, on Back and after sign-out), `documentTheme.test.ts`, `providers.test.ts`.
- Step 7 regression tests for all nine review fixes; the drawer and announcer ones fail on the old code.
- Totals: Jest 690 pass (88 suites); backend pytest 741 pass + 25 skip; typecheck, lint, ruff clean. Touched e2e (auth, route-ids, session-expiry, theme-readability, browse-restore, responsive) passed at implementation.

## [0.31.12] - 2026-11-02

Fixes from the twelfth module of the review sweep (F4, components: `fix-components-sweep-f4`, backlog item 61; archived, specs synced into `data-backup`, `accessibility`, `title-details` and `write-feedback`). `/security-review` of the module: no findings. No migration, API or dependency change.

### Fixed
- **An import keeps Edit Profile open until it finishes.** Escape in a held import dialog reached Edit Profile and closed it mid-import; the import dialogs now report busy to it (`onBusyChange`).
- **Imports read only the latest file picked**, and the file input is disabled while an import runs. An unexpected Import All failure shows an error instead of failing silently.
- **The detail pages' watchlist button runs the action it shows** (explicit add/remove). `toggleWatchlist` is removed from the app context.
- **A season TMDB lists with 0 episodes, or without a count, puts no cap on the episode editor**, and Next Episode doesn't move into a season with no episodes.
- **A navigation to a page with the same title is still announced** (Dune 2021 → Dune 1984): the live region is cleared and refilled. A title event during that gap no longer cancels the refill (step 7 review).
- **Long titles re-check their overflow once the web font loads**, so a cut title always has its full-name tooltip.
- **One `<main>` per page**: the Movies and TV grids are a labelled section.

### Changed
- The list-import template CSV goes through the shared CSV writer.
- Each browse card mounts its Mark as Watched dialog only once opened.

### Tests
- `detailActions.test.tsx`, `resultsLandmark.test.tsx`, plus announcer, marquee, Edit Profile busy and import tests.
- Totals at implementation: Jest 662 pass (85 suites); touched TS e2e pass; Python `test_detail.py` 26 pass.

## [0.31.11] - 2026-11-02

Fixes from the eleventh module of the review sweep (B5, recommendations & stats: `fix-recs-sweep-b5`, backlog item 60; archived, specs synced into `recommendation-sections`, `recommendation-refresh`, `title-metadata` and `watch-stats`). `/security-review` of the module: no findings. No migration or dependency change. API: the recommendation endpoints can answer status `"unavailable"`.

### Fixed
- **Recommendation sections reserve only the titles they show.** Marking every scanned candidate as seen starved later sections. A merged taste row also reserves only what the merge keeps (step 7 review).
- **Malformed TMDB answers empty one thing, never the whole compute.** `genres: null` in the metadata backfill, a non-list or non-object result, a non-string release date, or a null or string `vote_average`/`popularity` used to abort every refresh for that user (the last two found in the step 7 review). Result lists go through `tmdb_client.result_list()`, scores through `_number()`.
- **A title in failure backoff no longer marks a refresh as failed**; only a fetch that failed in that run does.
- **No stored result and nothing computing answers `"unavailable"`, not `"pending"`.** The Recommendations page shows that group's error with Retry instead of polling a minute.
- **A failed backfill thread start releases the user.**
- **"Because you watched" names a blank title "Untitled (#id)".**
- **Stats' monthly activity ignores legacy watches dated before 1900 or after next month**, so one bad row can't produce tens of thousands of empty months (the future bound from the step 7 review).
- **Genre family registration is lock-guarded.**
- **Genre names are looked up once a day per process for recommendations too**, through Stats' cache, now `tmdb_client.cached_genre_names()`. Once names are cached, a caller that finds another thread refreshing serves the stale names instead of waiting up to 16 s (step 7 review).

### Security
- Two TMDB warning logs record only the exception type, not its text (which carries the request URL).

### Tests
- `test_rec_sections_b5.py`, plus refresh, backfill, Stats and genre tests.
- Totals at implementation: backend pytest 736 pass + 25 skip, live TMDB 24 pass, Jest 645.

## [0.31.10] - 2026-11-02

Fixes from the tenth module of the review sweep (B6, data layer: `fix-data-sweep-b6`, backlog item 59; archived, specs synced into `account-security`, `api-hardening` and `recommendation-refresh`), plus the `/simplify` pass and the step 7 code review over 0.31.9 and 0.31.10 together, fixed directly. `/security-review` of the module: no findings. **Migration 0033** (index changes only, no data change). No API or dependency change.

### Fixed
- **Rotating the TMDB session keys can't undo a connect or disconnect.** `rotate_tmdb_sessions` read every profile, then wrote back what it read, so a user who disconnected (or reconnected) during the run got the old session stored again. The rows are now locked from read to write.
- **No recommendation is computed twice at once.** A refresh is marked running on the stored row, but a stale poll only checked its own process before starting one. So a second gunicorn worker, or the startup warm-up, computed the same user again (twice the TMDB calls and budget). A stale poll now starts nothing while another process's refresh is marked running; data changes still start or queue one.
- **The startup warm-up claims each user before computing**, in one conditional update: only while the result is still stale and no refresh is running.
  - It skips users a request refreshed after it read its list, and clears only its own mark.
  - Its mark reads as running for 60 s at most, so a run cut off by the 30 s cap doesn't block that user's polls for 10 minutes.
  - One user's database error skips that user instead of ending the run.
- **The warm-up's error line is redacted** like the logs (TMDB key, session ids, request tokens): a command's stderr bypasses the log formatter. It can't be reached today, since every TMDB call in the compute catches its own errors, so this is hardening.

### Internal
- `recommendations.compute_and_save()` is shared by the background refresh and the warm-up.
- New `claim_stale_refresh()` / `release_refresh_claim()` pair.
- `stale_before()` and `_stamp_live_after()` define "stale" and "running" once.
- `userdata.logging.redact()` is split out of `RedactingFormatter`.
- Migration 0033:
  - drops the unused single-column `WatchedEntry.watched_at` index (the per-user composite serves its only query);
  - indexes `TMDBMediaCache.cached_at` for the startup prune;
  - gives `TMDBMediaCache.media_type` `choices`.

### Docs
- `CLAUDE.md` (stale-poll rule, warm-up claim and its 60 s bound, `redact()`), README tree, BUG_BACKLOG item 59, `ideas.md` sweep table.

### Tests
- Backend:
  - The rotation locks its rows (fails on the old code).
  - Polls start nothing under a live stamp from another process, and do once it ages out.
  - The warm-up claims while computing and clears after; skips a user refreshed since; clears only its own stamp on failure; computes a user with no stored result; redacts its error line; survives a DB error on one claim; and its claim ages out after 60 s.
  - `redact()` itself.
- Totals:
  - Before the review fixes: backend pytest 718 pass + 25 skip.
  - After them: recommendation tests 72 pass.
  - ruff clean; `makemigrations --check` clean.

## [0.31.9] - 2026-11-02

Fixes from the ninth module of the review sweep (F3, pages: `fix-pages-sweep-f3`, backlog item 58; archived, specs synced into `accessibility`, `browse-filters`, `library-filters`, `load-states` and `write-feedback`), with its `/simplify` and step 7 fixes (shared with 0.31.10). `/security-review` of the module: no findings. No migration, API or dependency change.

### Changed
- **Genres are kept like the other filters.** Coming back to the same grid (Movies → a title → Movies, by Back or the navigation) keeps the genre picks along with the year, rating and sort. Switching media type drops them all. Before, a normal revisit kept the filters but cleared the genres.
- **Anime reopens in the mode you last used** this session (TV the first time), so its first request matches the filters kept for that mode. It resets on sign-out.

### Fixed
- **No stale genre request on Movies, TV and Anime.** Applied genres lived in a context the app could only clear in an effect, so the grid's first request still carried the old `with_genres` and a second request followed. They now live with the applied filters in `App` and reset in the same render.
- **Anime no longer sends a request in the wrong mode** before correcting itself. This happened on a normal visit after using Anime Movies, and on Back to an older entry in the other mode, where it also lost the Back restore's pages.
- **Watched and watchlist buttons run the action they show.** The For You cards, the Watchlist page and the movie and TV detail pages wrote through `toggle`, which decides at run time. So a title that became watched elsewhere while Mark as Watched was open got unmarked under a "Marked as watched" toast. They now use explicit add/remove, as `MediaCard` already did.
- **The New List and Edit List dialogs stay open while saving.** Cancel, Escape, the mask and the close button wait, and a failed save keeps what you typed.
- **Watched and Watchlist move off an empty page after a failed reload** that kept the list. They used to leave a blank grid with no pager.
- **The People search box follows the address.** Clicking People while searching shows popular people with an empty box, not the old term.
- **A malformed photos answer hides only Photos** on a person page, instead of crashing it.
- **The list page's tab names its state**: "List not found" or "Couldn't load your lists" (and "Page Not Found" for an invalid id), not "List".
- **Saved filter choices are checked.** An unknown saved type filter, sort or Watchlist watched filter falls back to the default instead of selecting nothing.
- **Reset and Forgot password guard against a second submit.** antd's loading button already blocked most of them.

### Performance
- The Calendar's "All" view fetches movies and TV at the same time.
- Watched's sort functions and the Watchlist's watched filter are memoized, so a 20,000-title library isn't re-sorted on every render. They're keyed on the watched history and ratings too, so they still update.

### Internal
- `UIContext` drops `selectedGenres`, `toggleGenre`, `setGenres` and `clearGenres`. `App` holds `activeGenres`: pages get `externalGenres`, `FilterPanel` gets `appliedGenres`, and `onApply` takes `(filters, sortBy, genres)`.
- New `animeModeOf()` in `browseFilters.ts`.
- `useWatchlist` exposes `hasLoaded` like `useWatched`.
- `ListDetailPage` titles through `detailPageTitle`.

### Docs
- `CLAUDE.md` (genres in `App`, Anime mode, explicit watched writes, `hasLoaded` clamp), `docs/ARCHITECTURE.md` (browse filter scope), README tree, features.txt, BUG_BACKLOG item 58, `ideas.md` sweep table.

### Tests
- e2e:
  - `browse-restore.spec.ts`: a same-scope visit keeps genres and filters in one request; a scope change sends no stale genre; Anime reopens in Movies mode in one request; a Back-restore in the other Anime mode sends one request in the restored mode. Each fails on the old code except the scope change.
  - `double-submit.spec.ts`: Enter twice on Reset/Forgot password; the New List dialog holds and keeps its input.
  - `library-filters.spec.ts`: list titles.
- Jest:
  - RecCard and Watchlist writes are add/remove.
  - Unwatched drops a title once it's watched.
  - Clamp after a failed reload.
  - Unknown saved filters fall back.
  - The People box follows `?q=`.
  - Person photos answered as `{}`, `null` or with bad entries.
  - `FilterPanel` takes genres through props.
- Totals:
  - Jest 644 pass.
  - Touched TS e2e: 130 pass after the review fixes.
  - Python e2e (lists, watchlist, recommendations, browse, auth): 86 pass before the review fixes.
  - Lint and typecheck clean.

## [0.31.8] - 2026-11-02

Fixes from the eighth module of the review sweep (F2, hooks & utils: `fix-hooks-sweep-f2`, backlog item 57; archived, specs synced into `data-backup`, `write-feedback`, `library-filters`, `load-states` and `view-state-restore`), plus the `/simplify` pass and the step 7 code review over all uncommitted work, fixed directly (its findings in the B4 code of 0.31.7 included). No migration, API or dependency change.

### Fixed
- **The Movies/TV type filter works on Watchlist, Watched and a list's page.** The three pages never passed the type accessor to the shared filter hook, so picking "TV Shows" left movies in the grid (since 0.15.8).
- **Impossible dates no longer fail an import batch.** `Date.parse` rolls 30 February, 29 February in a non-leap year and `T24:00` into the next day, while the server rejects them, so one such cell failed its whole 500-row chunk. Every import now treats them as unreadable: that row gets the import time.
- **Ids are read strictly.** `550x` was imported as title 550, `1.9` and `1e9` as title 1, and an id past 2,147,483,647 failed its chunk. A title, person or show id, season or episode is now digits only, 1 to 2,147,483,647; anything else skips that row.
- **Backup follows and episode progress use the shared per-row rules**: a name cut to 500 characters, a bad profile path dropped, a bad or future follow date replaced by the restore time, strict ids. One bad row no longer fails the whole Following batch.
- **Overlapping library reloads show the newest.** When an import's reload finished before the first load of a large library, the older load landed last and the imported titles vanished until the next reload; "loading" also ended with the first reload to finish. Only the newest reload now applies and ends loading (watchlist, watched, ratings, lists, followed people), and an older one settles with the newest one's outcome, so an import whose refresh was overtaken by a failed reload still says the refresh failed.
- **Back-restore is gentler and survives a failure.** Restoring 20 saved pages fired 20 requests at once against the proxy rate limit, and one failure lost them all: Retry loaded page 1 only and the scroll position was gone. Pages are now fetched 4 at a time, no more start after a failure or once the page is left, and Retry restores the same pages and scroll position.
- **A recommendation or similar title without genres doesn't crash the detail page**, and a details answer without a genre list shows Recommendations and Similar unfiltered.
- **Clicks on one collection run in the order made.** A repeated add during a pending add joined it even when a Clear was queued in between, so the Clear undid it; likewise a repeated Clear joined the first even with an add queued after it. Both now run after what was queued.
- **Notifications (B4 follow-ups):** past a poll's deadline no new followed-people fetch starts (they only ran late); mark-seen also records titles in the window that the bell left out because you'd watched them, so unmarking one doesn't bring it back as new; the watched check reads only the titles in question, not the whole watched history, on every poll and mark-seen.

### Internal
- `guardedReload` takes `{ reloadSeq, onSettled, maxRetries }`; callers clear their loading flag in `onSettled`. `FollowedPeopleContext` drops its own `cancelled` flag for the reload counter plus the session check.
- `usePaginatedFetch` keys a restore on the `fetchPage` it's for (`restoreForRef`), cleared on success or when another query loads.
- `INT32_MAX` lives once in `src/constants/limits.ts` (imports and route ids). `parseId`, `parseTitle`, `parsePosterPath` exported from `csvParse.ts`; `backup.ts`'s own `positiveInt` gone. `genreIdsOf` for a details answer's genres. `mediaTypeOf` accessor for library pages.
- Removed: `Inflight.whenIdle` (unused) and `todayLocalISO` (callers use `localISODate`).

### Docs
- `CLAUDE.md` (strict ids and real-moment times, `getType` rule, newest-reload and `onSettled`, restore pool, add/clear order, mark-seen rule), README tree, features.txt, `ideas.md` sweep table, BUG_BACKLOG item 57.

### Tests
- Jest: `guardedReload.test.ts` (newest wins, older settles with the newest outcome, chains), `filterByGenreOverlap.test.ts`, `csvParse.test.ts` (impossible dates, strict ids), `backup.test.ts` (follows and progress per row), `inflight.test.ts` (add/clear/add, clear/add/clear), `usePaginatedFetch.test.tsx` (4 in flight, stop on failure and on leave, Retry restores all, a new query loads page 1), `useWatched.test.ts` (overlapping reloads). e2e `library-filters.spec.ts`: type filter on Watchlist, a list with search, Watched kept over a reload.
- Backend: no fetch starts past the poll deadline, mark-seen records watched in-window titles, `watched_keys` reads candidates only; `conftest.py` waits out late followed-people fetches before clearing (`_late_pending`), so none lands in the next test.
- Totals: backend pytest 709 pass + 25 skip, Jest 633 pass, e2e (library-filters, import, browse-restore, write-feedback, detail-and-nav, notifications) pass; ruff, lint and typecheck clean.

## [0.31.7] - 2026-10-31

Fixes from the seventh module of the review sweep (B4, social & notifications: `fix-social-sweep-b4`, backlog item 56; archived, specs synced into `notifications`, `library-limits` and `endpoint-time-budgets`), with the `/simplify` pass applied before archive, plus a CI-only test failure. The step 7 review of the fix was started and stopped, so it hasn't run. No migration or dependency change. **Deploy note:** followed people's cached credits move to new keys, so each followed person is fetched from TMDB once more after the upgrade (spread over polls).

### Fixed
- **Seen notifications stay read.** Mark-seen replaced the seen set with whatever summaries happened to be cached, so a person whose credits had expired or failed to load (more than 40 cold follows, a slow or failing TMDB) lost every seen title, which came back unread once they were fetched again. It now keeps the earlier seen titles and adds the ones the bell showed, capped at 500, newest first.
- **Only what the bell showed is marked seen.** Mark-seen recorded the whole 30-day window (up to 500) where a poll returns 30, so a title past the list was marked read without ever being shown.
- **A malformed TMDB answer can't break notifications or "New from".** A credit with a non-list `genre_ids` or a non-integer id raised past the catch and returned 500 for every follower of that person. Credits are now cleaned when fetched: kept only with an integer id, a movie or TV type and a title; a missing or null score is 0; an answer whose credit lists aren't lists is a failed fetch (not cached, retried).
- **Followed-people fetches have bounded threads.** Each poll and "New from" load built its own 5-thread pool and abandoned it at the deadline, so threads grew with requests. They now share one 16-thread pool per process (at most 5 per request), separate from the proxy and deadline pools; the shared TMDB connection pool grows to 48.
- **A slow TMDB still makes progress.** Fetches that finished after a request's deadline were thrown away, so while every call outlasted the 15 s budget nothing was ever cached. They're now kept (bounded, in memory) and cached by the next call.
- **A full credit cache evicts a person's two entries together.** `DatabaseCache` culls in key order, and `person_new:*` sorted before `person_recent:*`, so every "New from" list went first. The keys are now `person:v3:<id>:new` and `person:v3:<id>:recent`.
- **CI-only failure of the proxy deadline test.** `test_incomplete_backfill_keeps_a_larger_stored_result` called real TMDB (it skipped the TMDB mocks its neighbours use), which left a live keep-alive connection in the shared session; the deadline test then reused it and never reached its fake connect. The test now uses the mocks, and the deadline test clears the session's pool before and after.

### Changed
- **Follows and episode progress have limits:** 1,000 followed people and 20,000 shows with progress per account, like the other library limits. A follow or a new show past the limit is a 400 naming it; a backup restore fills up to it and reports the rest ("follow limit reached", "episode progress is full"). Re-following, and progress on a show already tracked, are never refused.
- Notification items carry `voteAverage` (one credit-to-item mapping now serves notifications and "New from").

### Internal
- One response helper each for follows and episode progress, one watched-titles query (`watched_keys`), one reader of stored seen keys (`_seen_keys`), batched cache writes for arrived and late results.

### Docs
- `CLAUDE.md` (person credit keys, cleaning, `FOLLOWED_POOL` and late results, mark-seen rule, limits, pool sizes, related manager for `library_limits.get_or_create`), `docs/ARCHITECTURE.md` (seen-set merge, followed-people pool, cache key layout), README, features.txt, `ideas.md` sweep table, BUG_BACKLOG item 56.

### Tests
- `test_notifications_cache.py`: malformed credits dropped and an unreadable answer retried, null score is 0, a person's keys adjacent, mark-seen records only what a poll shows, seen titles survive a mark-seen while their person isn't cached, an item past the list is unread once it moves in, the cap keeps the newest. `test_notifications.py` / `test_followed_people.py`: late fetches served by the next call without a TMDB request, a failed late fetch not kept, at most 5 fetches in flight and no per-call pool. `test_library_limits.py`: follow and progress limits, single and bulk. `test_startup_warmup.py`: the followed pool covers the request threads and the session pool covers every pool. `test_tmdb_live.py`: person credits checked in their cleaned shape. Shared `tests/waiting.py`; `conftest.py` empties late results between tests. Jest: the two new import-summary phrases.
- Totals: backend pytest 706 pass + 25 skip, live TMDB 24 pass, Jest 587 pass, `import.spec` + `notifications.spec` 32 pass; ruff, lint, typecheck and `makemigrations --check` clean.

## [0.31.6] - 2026-10-31

Fixes from the sixth module of the review sweep (B7, config & startup: `fix-config-sweep-b7`, backlog item 55; archived, specs synced into `api-hardening`, `service-health` and `recommendation-refresh`), plus the `/simplify` pass and step 7 code review over the combined I1 + B7 diff, fixed directly. No migration, API or dependency change. **Deploy note:** with `DEBUG` off the backend now refuses to start on a weak `SECRET_KEY` or `JWT_SIGNING_KEY`, without `TMDB_API_KEY`, or on an unrecognised boolean value; check `.env.docker` before upgrading.

### Fixed
- **Production refuses weak signing keys.** With `DEBUG` off, a `SECRET_KEY` (or a set `JWT_SIGNING_KEY`) under 50 characters, with under 5 distinct characters, or with the `django-insecure-` prefix stops startup (Django's own W009 rule), so the `.env.example` placeholder can't sign tokens in production. A blank `JWT_SIGNING_KEY` means `SECRET_KEY`; the error never prints the value.
- **Production refuses to start without `TMDB_API_KEY`**, instead of serving every TMDB page as an error.
- **Boolean settings can't silently read as off.** `DEBUG` and `EMAIL_USE_TLS` take `true/1/yes/on` or `false/0/no/off` in any case; blank means the default; anything else stops startup (`EMAIL_USE_TLS=true` used to turn STARTTLS off, since only `True` matched).
- **`npm run dev` serves right away.** `start.py` starts `runserver` after `createcachetable` and runs the token flush, cache prune and recommendation warm-up beside it, as Docker does. It stops warming once Django exits, and an error or Ctrl+C in the launcher terminates the server instead of leaving it on :8000.
- **Each dev device gets its own anon rate limit.** `start.py` defaults `TRUSTED_PROXY_COUNT` to 1 (CRA's proxy), so login and register limits are no longer shared by every device through `127.0.0.1`. The settings default stays 0.
- **The startup warm-up backs off like a background refresh.** `save_recommendations()` sets the failure backoff itself on a kept-outage result (after its transaction), and the warm-up skips users already backing off or with a refresh running.
- **Trailers play after leaving a password-reset or TMDB-callback page in-app** (0.31.5 regression): the page's `no-referrer` policy outlived the navigation and YouTube refused the embed (Error 153); the iframe now sets its own `referrerPolicy`.
- **The Docker background startup block always exits 0**, because gunicorn reaps it like a worker and halts on exit code 3 or 4.

### Changed
- CI's backend image check passes a `TMDB_API_KEY` placeholder.
- `backend/.env.example` documents the key rule and generator, key rotation signing users out unless `JWT_SIGNING_KEY` is set, the boolean spellings and the dev proxy count.

### Docs
- `CLAUDE.md` (startup order, fail-closed list, `_env_bool` rule, warm-up backoff), `docs/ARCHITECTURE.md` (fail-closed settings, dev throttle identity, trailer referrer), README (env samples, startup, `DEBUG` spellings), BUG_BACKLOG items 54 and 55, `ideas.md` sweep table, features.txt.

### Tests
- `test_settings_fail_closed.py`: weak keys refused (value not printed) and allowed under `DEBUG`, blank JWT key falls back, missing TMDB key, boolean spellings incl. blank and an unrecognised value. `test_startup_warmup.py`: server starts before the best-effort steps, steps stop once it exits, `finally` terminates it, dev proxy hop, entrypoint block ends `exit 0`. `test_rec_refresh_bounds.py`: warm-up runs the real command and sets the backoff only on a refused result, skips backed-off and refreshing users, sets the marker outside the save transaction. `TrailerEmbed.test.tsx`: player's referrer policy. `test_production_rendering.py`'s prod env gets the stronger key and TMDB key.
- Totals: backend pytest 693 pass + 25 skip; 2 failed under the full suite's load and pass alone (the known proxy deadline test, and `test_metadata_backfill`'s successive-runs test, whose code and test this release doesn't touch; its file passes 22/22); ruff, typecheck and lint clean; TrailerEmbed Jest pass. No e2e covers trailers, so none was rerun.

## [0.31.5] - 2026-10-31

Fixes from the fifth module of the review sweep (I1, deploy & CI: `fix-deploy-sweep-i1`, backlog item 54; archived, specs synced into `ci-pipeline`, `container-deployment` and `service-health`), including the three hardening notes from that module's `/security-review`, which found nothing exploitable. Deployment and CI only: no app code, API, migration or dependency change. Docker and nginx behaviour is checked here only statically; CI's `docker` job and the next deploy are the real check.

### Fixed
- **A slow boot can't leave the Docker stack down.** The entrypoint ran the token flush, title-cache prune and recommendation warm-up (up to ~150 s together) before gunicorn, past the backend healthcheck's ~100 s window; an unhealthy backend left the frontend, which waits for it, never started. gunicorn now starts right after `migrate` and `createcachetable`, the three bounded steps run in the background beside it, and `start_period` is 300 s (the first passing check still ends it).
- **Recreating only the backend container no longer 502s the API.** nginx resolved `backend` once at startup; it now resolves it per request through Docker's DNS (`resolver 127.0.0.11`, variable `proxy_pass`), and boots even when `backend` doesn't resolve.
- **Password-reset and TMDB-callback tokens can't reach nginx's error log.** Only the access log was redacted, and the error log records `referrer:` verbatim on an upstream error. Those two pages are now served with `Referrer-Policy: no-referrer`, so their API calls carry no referer; every other page keeps `strict-origin-when-cross-origin`.

### Changed
- `X-Forwarded-Proto` reaches Django only as `https` or `http`, never another client value (Django doesn't read it today; a comment warns against trusting it).
- CI pins what still floated: the backend job's Postgres service uses compose's tag + digest, and Node `22.23.2` / Python `3.12.14` match the production images exactly.
- CI's `docker` job runs `manage.py check --deploy` inside the built backend image with `DEBUG` off and placeholder settings, and starts the frontend image without `--add-host`. The smoke script checks the no-referrer header on the token pages.
- The `frontend` and `backend` CI jobs are capped at 20 minutes (they had GitHub's 6-hour default).
- The frontend image copies `.npmrc` and runs a plain `npm ci` instead of restating `--legacy-peer-deps`.

### Internal
- The backend CI job's three copies of its `env:` block are one job-level block.

### Docs
- `CLAUDE.md` (background startup steps, token-page referrer map, per-request backend resolution, forwarded scheme, backend image check, CI version pins), `docs/ARCHITECTURE.md` (background steps and healthcheck, no-referrer token pages, per-request resolution), BUG_BACKLOG item 54, `ideas.md` sweep table, README, features.txt.

### Tests
- `test_startup_warmup.py`: both startup paths run the same best-effort steps with the same bounds; in Docker they sit in the background block after the required steps, and gunicorn is the last line. `test_nginx_conf.py`: resolver and variable `proxy_pass`, the referrer-policy map, the normalized forwarded scheme. `test_compose_config.py`: healthcheck window, digest on CI's service image, CI Node/Python equal to the images', `.npmrc` copied.
- Totals: backend pytest 676 pass + 25 skip (the load-sensitive proxy deadline test failed under the full suite and passes alone); ruff and `makemigrations --check` clean. `check --deploy` with the CI step's settings exits 0 locally (four expected `--deploy` warnings). No frontend code changed, so Jest and e2e weren't rerun.

## [0.31.4] - 2026-10-30

Fixes from the fourth module of the review sweep (B3, library CRUD: `fix-library-sweep-b3`, backlog item 53; archived, specs synced into `data-backup`, `input-validation`, `ratings` and a new `library-limits`), the code review and `/simplify` pass of that fix, and a CI fix. No migration or dependency change. The bulk response gains two counts.

### Fixed
- **Two rating writes to one title at once can't leave TMDB with a different score from the app.** Each read-compare-write ran unlocked, so one could skip its sync on a stale "unchanged" score. Rating writes now hold a session-level lock per user and title from the read through the TMDB sync, so writes and syncs for a title run one after another.
- **Adding a title TMDB lists without a poster or score works**: single adds accepted only a sent `posterPath`/`voteAverage` and answered 400 otherwise.
- **Rating again without a review keeps the stored review** (it was erased), and a restored review is trimmed like a typed one, so saving it unchanged no longer counts as a change.
- **Clearing the watched history is one delete and one recommendations refresh**, not one refresh per row.
- **Import counts add up to the rows sent:** results also report rows without a TMDB id and rows over a library limit, and each import dialog and the backup restore shows them.
- **An import whose account was deleted mid-run gets a 401 and stores nothing**, not a 500.
- **A title imported without a name shows as "Untitled (#id)"** on cards, in Stats' top items and in button names, and Rate and Mark watched send that label, because single writes refuse a blank title.
- **A backup restore that hits the list limit says so** with the server's reason, instead of a bare "couldn't be created".
- **CI:** the `docker` job no longer fails when GitHub's cache service is unreachable; the buildx cache export gives up after 3 minutes with a warning (`ignore-error=true,timeout=3m`).

### Added
- **Library limits:** 20,000 watched, 20,000 watchlist and 20,000 ratings per account, 200 lists and 2,000 titles per list. A single add past a limit is a 400 naming it (an update to an existing entry never is); a bulk import fills up to the limit and reports the rest as `overLimit`; rows stored before the limits stay readable and removable. Checks run under an advisory lock per user and collection, so racing adds can't pass a limit together and an import into one collection doesn't hold up adds to another.

### Changed
- Bulk responses are `{added, skipped, ignored, overLimit}` (were `{added, skipped}`); `skipped` now includes repeats within one request. Stats' top-rated and recent items carry `mediaId`.

### Internal
- `views.py` (a re-export layer) removed: `urls.py` and tests import from the domain modules. Single adds share `library_limits.get_or_create()`; bulk results share `emptyBulkResult()`/`addBulkResult()`; one import result toast (`importResultToast`) and one map of "is full" wording; unused `bulkMarkWatched` removed.

### Docs
- `CLAUDE.md` (library limits, rating lock, `mediaLabel`, bulk counts, CI cache export), `docs/ARCHITECTURE.md` (rating lock, counted limits, bulk counts and the deleted-account 401), BUG_BACKLOG items 49 and 53, `ideas.md` sweep table, README, features.txt.

### Tests
- New: `test_library_limits.py` (each limit, updates allowed, racing adds, bulk fill, lowered limits, per-collection lock, counts that add up, account deleted mid-import), `mediaLabel.test.ts`, `importSummary.test.ts`. Added to: `test_ratings.py` (racing writes, lock released after a sync error, review kept, trimmed restore), `test_input_validation.py` (missing poster or score), `test_watched.py` (clear: one delete, one refresh, no reverse relations); count assertions updated across the bulk tests. `WatchlistPagination.test.tsx` (blank title), `importSession.test.tsx`, `CSVUploadModalLookups.test.tsx`, `bulkImport.test.ts`.
- Totals: backend pytest 663 pass + 25 skip before the review follow-ups (one proxy deadline test failed under full-suite load and passes alone), touched backend files 134 pass after; Jest 585 pass; touched TS e2e pass (import, watchlist, library-filters, stats); Python e2e stats/watched/watchlist/lists 75 pass.

## [0.31.3] - 2026-10-30

Fixes from the third module of the review sweep (F1, frontend API, auth and session: `fix-session-sweep-f1`, backlog item 52; archived, specs synced into `auth-session` and `write-feedback`), plus the code review of the B2 and F1 fixes together. Mostly frontend; the review follow-ups touch `tmdb_client.py`. No API shape, migration or dependency change.

### Fixed
- **A profile save or photo change answered after a sign-out can't switch accounts.** A password change whose response landed after A signed out and B signed in stored A's fresh tokens and user, switching that tab (and every other tab) to A. `updateProfile` now drops a response unless the session is still the one that sent it and the returned user is the tab's account (and rejects, so no "Profile updated" toast); `setUserData` ignores any other account, which covers late avatar uploads and removals. The security review rated it a privacy and correctness bug, not an exploit: it needs A to abandon a pending save.
- **Edit Profile can't be closed while a save, photo change, TMDB disconnect or account deletion is in flight** (no close button, outside click or Escape), as the rule for dialogs with a write in flight requires.
- **A 401 after another tab signed out no longer forces a logout carrying this tab's page.** It rejects as `SessionChangedError`, now a `SessionEndedError`, so an import refused this way ends quietly instead of counting a failed section.
- **Followed people reload like the library:** a reload that raced a follow is run again instead of dropping it, a result from a previous session is ignored, and a rerun never goes out after a sign-out.
- **TMDB requests carry only this tab's account token**, and after a token is refused once, later requests skip it until a new one is stored, so an expired token no longer doubles every browse request.
- **TMDB writes on a pooled connection TMDB had closed are retried** (POST joins the read retry; every write here is safe to resend), and the shared session's pool is 32, enough for the threads that share it, so extra connections aren't discarded under load.

### Internal
- `useLocalStorage`'s setter is stable, so `UIContext`'s memo holds; `fetchTrending` is typed by media type; `currentAccessToken()` and `tabAccountChanged()` in `userApi`.

### Docs
- `CLAUDE.md` (session rules for account updates, the 401 case, the TMDB token, followed-people reloads, Edit Profile's busy hold), BUG_BACKLOG items 51–52 (verdicts, security reviews, the combined review's outcomes), `ideas.md` sweep table, README, features.txt.

### Tests
- New: `AuthContext.lateResponse.test.tsx`, `ProfileModalBusy.test.tsx`. Added to: `userApi.test.ts` (401 after another tab signed out), `tmdb.test.ts` (token once, other account's token never sent), `FollowedPeopleContext.test.tsx` (reload racing a follow), `sessionGeneration.test.tsx` (late followed list), `useLocalStorage.test.ts` (stable setter), `test_tmdb_deadline.py` (POST retried). `importSession.test.tsx` now stores the bound user, as a signed-in tab does.
- Totals: Jest full suite pass (79 suites) before the review follow-ups, touched suites after (38); touched TS e2e 152 pass; Python `test_profile.py` 19 pass; backend touched files 104 pass.

## [0.31.2] - 2026-10-30

Fixes from the second module of the review sweep (B2, TMDB access: `fix-tmdb-sweep-b2`, backlog item 51; archived, specs synced into `tmdb-proxy-cache`, `endpoint-time-budgets` and `recommendation-sections`). Backend only: no API shape, migration, setting or dependency change.

### Fixed
- **Every backend TMDB call shares one pooled, retrying connection.** Only the proxy had it; recommendations fills, metadata backfills, followed-people credits, rating sync and TMDB connect paid a TLS handshake per call and failed on a single connection reset, which could trip the recommendations outage guard and its 10-minute backoff. The session now lives in `tmdb_client`, and one `_request` serves every call.
- **A slow TMDB on the proxy can't hold up other endpoints.** Proxy calls abandoned at their deadline kept running on the deadline pool that rating sync, TMDB connect and Stats share; the proxy now has its own pool.
- **A rejected server key no longer reads as a signed-out user.** The proxy passed TMDB's `401` through, which the frontend took for its own expired token (and retried every call without it); `401`/`403` from TMDB are now `502`. A TMDB `429` keeps its `Retry-After`, so import lookups wait the time TMDB asks for.
- **A malformed TMDB answer is a failed call, not a crash or raw ids.** A non-object body counts as a failed call; `null` genre, cast and result lists read as empty; a genre list with nothing usable falls back to the built-in names, so recommendations never label sections with genre numbers.
- The proxy's cache key ignores parameter order, so the same request in another order is a hit.

### Security
- **The proxy forwards only plain TMDB paths** (letters, digits, `_`, `-` between single `/`); anything else is a `400`. A decoded `?` or `..` used to be rewritten into the upstream URL behind the cache and credential checks. Hardening: the security review found no exploit (the cache key carries any smuggled session id, and the host is fixed).

### Internal
- `get_genre_ids` (unused) removed; the proxy reuses the client's timeout instead of restating it; `tmdb_budget.take()` writes only when the grant or the day changed.

### Docs
- `CLAUDE.md` TMDB section (shared session, proxy pool, path allowlist, status translation, test patch targets), BUG_BACKLOG item 51 (verdicts, security review), `ideas.md` sweep table, README, features.txt.

### Tests
- `test_tmdb_proxy.py`: non-plain paths refused before TMDB, nested paths forwarded, `401`/`403` → `502` uncached, `429` keeps `Retry-After`, reordered params hit, a full proxy pool doesn't delay other TMDB calls; the connect-hang deadline test warms the URLconf first (a cold scipy import on the first request took seconds of its 2 s window). `test_tmdb_deadline.py`: every verb through the shared session, non-object bodies, malformed genre lists, `null` lists. `test_rec_refresh_bounds.py`: a spent budget writes nothing. Tests that patched `requests.<verb>` patch `_session.request`.
- Totals: backend pytest 644 pass + 25 skip, plus that deadline test passing after its fix; live TMDB checks 24 pass.

## [0.31.1] - 2026-10-30

Fixes from the first module of the review sweep (B1, auth & account: `fix-auth-sweep-b1`, backlog item 50; archived, `account-security` spec synced with 4 added and 3 modified requirements), the review of that fix, and a CI runner pin. Backend only: no API shape, migration, setting or dependency change.

### Security
- **A profile edit can no longer undo a password reset.** The edit saved the whole user row it had loaded when the request was authenticated, so one in flight while a reset committed put the old password hash back (and with it the old password and old tokens). It now saves only the fields it changes.
- **A TMDB session that couldn't be stored is revoked at TMDB** instead of staying live and unknown to the app, and the connect token's single use holds even for two requests submitted at once.
- **Signing in ends reset links mailed before it**: a successful login now records `last_login`, which Django's reset token covers.

### Fixed
- **A failed profile edit or account deletion no longer signs the session out.** Checking the current password used `user.check_password()`, which re-hashes and saves the password when the hasher's parameters changed, outside the action's transaction. Both now use the setter-less hasher check, once per request; the profile's "rehash only" token reissue is gone.
- **Password reset reaches every active account on the address** (legacy accounts can share one), one link each; inactive and password-less accounts get none. The response is unchanged.
- **A successful sign-in clears that username's failure count**, as a reset already did.
- A malformed TMDB session answer (non-string, empty or non-object) is a 502 that keeps the old session, not a 500 or a "connected" reply with nothing stored.

### Internal
- One background mail helper for the reset link and the email/username change notices. Only the exception type is logged around the TMDB create-session call.

### Fixed (CI)
- **Both e2e jobs failed at browser install** once GitHub's `ubuntu-latest` became Ubuntu 26.04, which Playwright 1.60.0 doesn't support ("Playwright does not support chromium on ubuntu26.04-x64"). Every job now runs on a pinned `ubuntu-24.04`.

### Docs
- `CLAUDE.md` (password-gated actions verify without rehashing; profile saves edited fields only; sign-in clears the count), `docs/ARCHITECTURE.md` (rehash entry rewritten), BUG_BACKLOG (module-sweep workflow, item 49 proven green, item 50 with per-finding verdicts), `ideas.md` (module review sweep as top priority), README, features.txt.

### Tests
- `test_password_bound_tokens.py`: a profile edit keeps a concurrent reset; a password check never rehashes, on success, on a failed edit or a failed deletion; several gated fields verify once. `test_tmdb_auth.py`: an unstored session is revoked, the old one kept; a token read by two requests creates one session; malformed session answers are 502s. `test_account_security.py`: reset mails per account on a shared address, none to inactive or password-less accounts, same answer for 0/1/2 matches; sign-in clears the count, a limited sign-in clears nothing, sign-in ends an earlier reset link.
- Totals: backend pytest 632 pass + 25 skip (before the review follow-ups; the 5 touched test files, 102 tests, pass after them).

## [0.31.0] - 2026-10-30

Database-layer fixes from the 2026-10-28 review (`fix-db-layer`, backlog item 48), TMDB sessions encrypted at rest (`encrypt-tmdb-session`, split out of item 48), and one shared movie/TV card (`merge-media-cards`). All three OpenSpec changes are archived and their specs synced (`account-security`, `api-hardening`, `recommendation-refresh`, `service-health`; the card merge is a refactor with no spec change). Migrations 0030–0032; new dependency `cryptography`. A 2026-10-26 `/security-review` of 0.30.0 found nothing. There are no open backlog items.

### Breaking
- **`TMDB_SESSION_KEYS` is required with `DEBUG` off.** Add it to `.env.docker` before upgrading (generator and steps in README, "Upgrading an existing deployment"). Migration 0031 then encrypts the stored sessions in place and connected users stay connected; `migrate userdata 0030` decrypts them again for a rollback.

### Security
- **TMDB `session_id` encrypted at rest** (`EncryptedSessionField`, Fernet through `MultiFernet`, `userdata/secret_fields.py`). Its own key list, not `SECRET_KEY`: the first key encrypts, all decrypt. Under `DEBUG` a key derived from `SECRET_KEY` is added last, so dev needs no setup. A value no key can read comes back blank, i.e. "not connected", and only the exception type is logged. New `rotate_tmdb_sessions` command re-encrypts every row under the first key, in one bulk update.

### Fixed
- **Per-user list indexes are back.** Migration 0008's `(user, date)` indexes lived only in a migration, so 0009 dropped them as drift. Watchlist, Watched, Ratings, Lists, followed people and episode progress now declare `(user, -<date>, -id)` in `Meta.indexes` (migration 0030), matching each view's `order_by`; `EXPLAIN` on the dev DB shows an index scan with no sort.
- **A user's first recommendations save can no longer be overwritten by an older compute.** `select_for_update` locked nothing when no row existed yet; saves now take a per-user advisory lock, so the compute that started last wins on the first save too.
- **Password reset is all-or-nothing.** Setting the password, revoking refresh tokens and clearing login failures run in one transaction; a failure keeps the old password and the link stays usable.
- **Deleting an account or renaming it clears the old username's login-failure count,** so whoever registers that name next doesn't start rate limited.
- Two stale comments (`LoginFailure` key, `OutstandingToken` flushing) now match the code.

### Added
- **`prune_media_cache` startup step** (`start.py` and the Docker entrypoint, best-effort, 60 s): deletes `TMDBMediaCache` rows older than `CACHE_TTL_DAYS` that no watched entry uses; watched titles' stale rows stay as the outage fallback. A `(media_id, media_type)` index on `WatchedEntry` (migration 0032) keeps its "is anyone watching it" check cheap.

### Changed
- **One poster card for movies and TV:** `Movie.tsx` and `TVShowCard.tsx` are replaced by `MediaCard.tsx`, fed through `toMediaSummary(item, type)` (`src/utils/mediaSummary.ts`) by the Movies/TV/Anime grids and Search's Movies/TV tabs. Same DOM, labels, links and toasts. Its watched/watchlist writes are explicit add/remove, never toggle, and Home/Anime/Search pass a stable `onKnowMore`, so the memoized cards skip re-rendering when a page appends.

### Fixed (CI)
- **The TypeScript e2e job no longer runs out of time.** At 412 tests on one worker, the suite outgrew the job's 15-minute cap, and the 0.28.2, 0.29.0 and 0.30.0 runs were cancelled before it finished, with no report uploaded (the upload ran only on `failure()`). It now runs as 3 shards on separate runners; Playwright's `globalTimeout` (12 min on CI) fails a slow shard with its report before the job cap, and the report also uploads on cancel (`playwright-report-<shard>`). A full local run found no failing test (4 load-induced failures at 4 workers all passed at CI's 1 worker).

### Internal
- `/simplify` pass over the release: one shared comment for the library-list indexes in `models.py`, one label per card action in `MediaCard`, a single empty check in `EncryptedSessionField`.

### Dependencies
- `cryptography` 50.0.2 (pinned in `requirements.txt`, transitive pins in `constraints.txt`).

### Docs
- README (Docker `.env.docker` template, breaking upgrade note, key rotation, component and backend trees, tests), `docs/ARCHITECTURE.md` (why sessions are encrypted with their own key), `CLAUDE.md` (encrypted-session rule, `TMDB_SESSION_KEYS` in the fail-closed list, `Meta.indexes` rule, prune step, `MediaCard`), BUG_BACKLOG (item 48, twelfth and thirteenth reviews; item 49, the CI timeout; item 47's two product questions moved to ideas.md), ideas.md, features.txt.

### Tests
- `test_list_indexes.py` (every library list's `order_by` has a matching index), `test_prune_media_cache.py`, `test_tmdb_session_encryption.py` (stored token, blank, removed key → disconnected with nothing logged, rotation and command, migration forward/rerun/reverse, connect/status/rating with an unreadable session), reset atomicity and deleted or renamed account failures in `test_account_security.py`, first-save race in `test_rec_quality.py`, `TMDB_SESSION_KEYS` in `test_settings_fail_closed.py`, warm-up order in `test_startup_warmup.py`.
- Jest: `mediaSummary.test.ts`, `MediaCard.test.tsx`.
- Totals: backend pytest 616 pass. The Docker image build with the new wheel is checked only by CI's `docker` job.

## [0.30.0] - 2026-10-21

The Episode Guide stops spoiling episodes you haven't reached (`spoiler-shield`, archived; new `spoiler-shield` spec). Frontend only: no backend, API, migration or dependency changes.

### Added
- **Spoiler shield:** for a show you track and haven't marked watched, the Episode Guide hides the title, still and overview of every episode after your progress. The tracked episode and earlier ones show as usual, specials are never hidden, and air date, runtime and score stay visible. Hidden content is left out of the page (not blurred), so screen readers can't read it and the still isn't downloaded.
- **"Show details for episode N"** reveals one episode; it stays revealed across season switches while you're on the page.
- **"Hide spoilers" switch** in the guide, shown where the shield applies, remembered on the device like the theme.
- **The guide opens on your current season** when you track the show. A later Next Episode or Edit re-applies the shield but never moves the season you're viewing.

### Changed
- The guide waits for your episode progress before showing episodes, so it never flashes one it would hide; the first season is requested meanwhile, so it costs no extra round trip, and retrying a failed progress load keeps the list on screen. If progress fails to load, it shows every episode with a note that spoilers aren't hidden.

### Fixed
- `useEpisodeProgress` reported "not loading" on the render before its request started, which read as "no progress" for a moment (backlog 46). Loading is now derived from the last settled show and retry, like the library hooks.

### Internal
- `PosterPlaceholder` takes optional `children` (default "No Image") and `aria-hidden`; the guide's hidden still reuses it.

### Docs
- BUG_BACKLOG item 47 (review of this release: early first-season fetch, Retry keeps the list, shield rule inlined, scoped e2e switch; hidden-row score and specials left for a decision).
- README (Episode Guide feature, tree, tests), `docs/ARCHITECTURE.md` (why hidden content is absent and why the guide waits), `CLAUDE.md` (spoiler-shield convention), features.txt, ideas.md (item 1 done), BUG_BACKLOG item 46.

### Tests
- `spoilerShield.test.ts` (`isEpisodeHidden`), `EpisodeGuide.test.tsx` (hidden content absent and no still, reveal one, reveal survives a season switch, switch off persists, no switch without progress or when watched, shows nothing while progress loads and shares the early first-season request, Retry keeps the list, error note, opens on tracked season, progress change keeps the viewed season), `useEpisodeProgress` loading on the first render.
- Python e2e: a later episode hidden at S1E1 and shown after "Show details".
- Totals: Jest 547 pass; Python `test_detail.py` 26 pass (before the review fixes, which changed only that file's switch locator). Checked in the real app (dark, light, phone width).

## [0.29.0] - 2026-10-17

The account pages get the CINE DB look (`pilot-login-redesign`, then `auth-pages-identity`; both archived, specs synced into `login-page`, new `auth-pages` and `theme-readability`). Frontend only: no backend, API, migration or dependency changes.

### Changed
- **Sign in, Create account, Forgot password and Reset password share one stage:** a gold projector beam falling onto the form's card, the "CINE DB" wordmark as the page's heading and a one-line tagline. Forms, buttons, links, messages and tab titles are unchanged. The beam fades up once and doesn't animate under reduced motion.
- **Primary buttons have dark text on gold** (white measured about 1.6:1), and **links are gold in dark mode and brass in light mode** instead of antd's blue, everywhere in the app.
- **The sidebar's "CINE DB" is the same wordmark,** brass in light mode, where the gold measured 1.5:1 on cream. It takes slightly less height than before.

### Fixed
- The light-theme "No Image" placeholder text reaches 4.5:1 (it measured 4.26:1).
- **The sign-in page no longer scrolls on phones.** Pages were sized to `100vh`, which on mobile browsers is taller than the screen with the address bar shown; the shell and the account-page stage now use `100svh` (with `100vh` as the fallback), and the stage's spacing tightens on short screens so sign-in fits at 320×568.
- **The account pages adapt to the screen's height.** Spacing and the wordmark scale with it; on short screens the tagline goes, and on very short ones the header is hidden (kept for screen readers) and the card tightens. While an account page is open, an Android keyboard shrinks the page instead of covering it (`interactive-widget=resizes-content`, set by `AuthStage` only, so the bottom nav elsewhere is unaffected), so sign-in fits above the keyboard down to about 330px of space. Safari ignores this and still scrolls the focused field into view. Create account's longer form still scrolls on short screens.
- After a failed sign-in, focus returns to the password field reliably (it could fire before the field was re-enabled).

### Docs
- `CLAUDE.md`: Wordmark, AuthStage, link/button tokens and the scoped keyboard viewport setting; `LINK_BRASS` in the shared constants. README and features.txt updated.

### Tests
- `themeContrast.test.ts` pins link colors (rest, hover, active) and the primary button's text on gold, hover and active. `AuthStage` and `Wordmark` unit tests.
- e2e: contrast of every text on each account page in both themes, the sidebar wordmark (full and rail), the primary-button text and a link on signed-in pages; 320px fit, reduced motion, the signed-in reset page above the bottom nav, sign-in with no vertical scroll from 844 down to 330 px tall (keyboard-sized), the keyboard viewport setting only on account pages, and no sidebar scrollbar at 1366×768 on browse pages.
- Totals: Jest 528 pass; touched Playwright specs (theme-readability, auth, responsive) 158 pass; Python `test_auth.py` + `test_a11y_routing.py` 38 pass.

## [0.28.2] - 2026-10-16

Follow-up fixes from three code reviews of 0.28.1 and its own follow-ups (`fix-titles-import-rules`, `fix-library-backup-edges` and `fix-restore-text-edges`, backlog items 43–45). All three OpenSpec changes are archived and their specs synced. Frontend only: no backend, API, migration or dependency changes. There are no open backlog items.

### Fixed
- **Detail and person pages title what they show.** The tab title (and the screen-reader announcement) is "Page Not Found" for an invalid id, the page's not-found heading for a 404, and its error heading for a failed load, instead of the generic "Movie · CINE DB". A request that succeeds with an empty body now shows the error state with Retry, titled to match, instead of a blank or nameless page. A record TMDB gives no name keeps the generic title.
- **The Watchlist's Watched/Unwatched filter never shows a grid built on missing data.** It shows the skeleton while the watched history loads (and while a Retry runs), the error with Retry only when that history never loaded, and keeps the filtered grid when a later background reload fails. The move to the last non-empty page waits for the watched history, including a reload in progress, so a deep-linked `?page=3` isn't reset.
- **One bad cell in a backup no longer fails a whole 500-row batch.** A poster, runtime, platform, time zone, personal rating, time or oversized review the server would reject is dropped for that row only; a title over 500 characters is shortened.
- **Length limits count characters the way the server does.** A cut title never ends in half an emoji (which the database refused, failing the whole batch), and reviews, platforms and time zones full of emoji are no longer dropped as too long.
- **Backup times from a clock slightly ahead are kept.** Times up to 5 minutes past the device's clock are restored as given, the same leeway the server allows.
- **Every import follows the same lookup rule.** The Watched CSV, list CSV and backup imports look up only rows the file doesn't give both a poster and a score, the file's values win, and each title is looked up once however many rows or backup sections carry it. Importing the Watched export into a list makes no lookups, and "N saved without a poster" counts titles, not rows.
- **A backup restore keeps the score it already looked up.** A row without a poster is looked up for it anyway; when its backup score is 0, it now keeps TMDB's score. Rows with a poster are still never looked up for their score.
- **Imports stop changing their dialog once you sign out,** including right after the poster lookups finish.

### Changed
- `useWatched()` exposes `hasLoaded` (a successful load this session), which the Watchlist filter uses alongside `isLoading`.
- `lookupImportPosters` owns the skip, merge and per-title rules for all three importers; `csvParse.ts` has one parser per column (`parseTitle`, `parsePosterPath`, `parseScore`, `parseRuntime`, `parseBoundedText`, `parseUserRating`) shared by both CSV readers, over code-point helpers (`charLength`, `cutChars`).
- `isRecord()` in `src/utils/appended.ts`.

### Tests
- Jest (517): page titles for every detail state (`detailTitles.test.tsx`), the Watchlist filter and clamp across load, retry and reload (`WatchlistPagination.test.tsx`), per-title lookups and the merge rule (`importPosters.test.ts`), backup bounds, code-point lengths and the time leeway (`csvParse.test.ts`), restore scores and per-title lookups across sections, and no dialog change after a sign-out (`importSession.test.tsx`).
- e2e: `import.spec.ts`'s restore waits up to 15 s, covering the client's retry-once pause plus the paced lookups.

### Docs
- `docs/BUG_BACKLOG.md`: items 43–45 logged and archived; two stale "still open" notes corrected.
- CLAUDE.md: detail-page titles, the Watchlist's watched-history states, the import lookup and per-column parsing rules.
- README and features.txt: import and restore behavior, honest load states, new test files.

## [0.28.1] - 2026-10-16

Follow-up fixes from a code review of 0.28.0 (`fix-a11y-import-followups`, backlog item 42). The OpenSpec change is archived and its specs synced. Frontend only: no backend, API, migration or dependency changes. There are no open backlog items.

### Fixed
- **A malformed per-country release-dates entry can't crash the movie page.** The certification reads each entry through the shape guards, so a bad one empties only the Certification cell. It used to throw, and the whole page hit the error boundary.
- **Screen readers hear the new page's real title.** The route announcer waits for the new page to report its title, and on detail, person and list pages until the name has loaded or the load has failed. It no longer reads out the previous page's title or a generic "Movie · CINE DB", and never announces the first page load (StrictMode's dev-only replay included).
- **A deep-linked Watchlist page survives the Watched/Unwatched filter.** The step that moves to the last non-empty page also waits for the watched list, so `/watchlist?page=3` isn't reset to page 1 before that data arrives.
- **Changing the region while Mark as Watched is open keeps the runtime you typed.** Only the platform list is recomputed, and the details aren't fetched again.
- **An oversized `poster_path` in a Watched CSV is dropped for that row only,** like runtime and platform, instead of failing the whole chunk.
- **Reduced motion now covers JS-driven motion too.** Stats' charts don't animate, and Watchlist/Watched page changes and the Calendar's Jump to Today scroll instantly.
- **Re-importing the app's own Watched export makes no TMDB lookups** for rows that already carry a poster and a score, which the export always has. A 900-row re-import used to take about 10 minutes of paced lookups. The file's values still beat the lookup's.

### Changed
- `useScrollBehavior()` (`src/hooks/useScrollBehavior.ts`) is the one place programmatic scrolls get their `behavior` (`"auto"` under reduced motion), replacing three copies of the same check.

### Tests
- Jest: certification with a malformed entry (`renderCertifications.test.ts`), the announcer's settled title and first-load skip, Watchlist's deep-linked page clamp (`WatchlistPagination.test.tsx`), Mark as Watched across a region change, Stats charts under reduced motion (`StatsMotion.test.tsx`), import lookups skipped for covered rows (`CSVUploadModalLookups.test.tsx`), oversized `poster_path` and the `vote_average` column in `csvParse.test.ts`.
- e2e: `import.spec.ts` mocks the TMDB poster lookups, so the import result is a plain success.

### Docs
- `docs/BUG_BACKLOG.md`: item 42 archived.
- CLAUDE.md: page titles with `{ loading }` on list pages too, `useScrollBehavior()` for programmatic scrolls, import lookups only for rows the file doesn't fully cover.
- README and features.txt: reduced motion over charts and scrolls, re-import without lookups, the new hook and test files.

## [0.28.0] - 2026-10-15

Bug-audit release, part 13, which closes the sixth audit (backlog items 35–41 all done): accessibility, motion and page titles (`a11y-motion-titles`, item 37), bounded background load and threaded workers (`bound-background-load`, item 38), and library, region and docs polish (`polish-library-docs`, item 40). All three OpenSpec changes are archived and their specs synced.

### ⚠️ Notes for deploy
- **gunicorn now runs threaded workers** (`--workers 3 --worker-class gthread --threads 8 --timeout 30`, `docker-entrypoint.sh`). Memory stays at three processes; up to 24 requests run at once. Under `gthread`, `--timeout` guards a hung worker rather than a slow request, so the per-endpoint TMDB budgets bound requests. Checked only statically here (gunicorn doesn't run on Windows); the first Docker deploy is the real check.
- **Expired session-token rows are deleted at every start** (`flushexpiredtokens`, capped at 60 s and best-effort in both `docker-entrypoint.sh` and `start.py`). The first start after a long uptime may delete many rows; a timeout or error only logs and startup continues.
- **Dependency bumps:** Pillow 12.1.1 → 12.3.0, requests 2.33.0 → 2.34.2, psycopg2-binary 2.9.9 → 2.9.13 (`requirements.txt` and `constraints.txt`). Django 5.2, DRF 3.16 and gunicorn 23 stay. No migrations.
- **Region setting:** existing users get their browser's region by default. Users outside the US now see their own country's providers and certification, with the US data labelled as such when TMDB has nothing for their country.

### Added — region (`polish-library-docs`, backlog item 40)
- **Where to Watch, the movie certification and Mark as Watched's platform list use your region,** not always the US. It defaults to the device's locale region and can be changed in Edit Profile → Data & TMDB (options from TMDB's watch-provider regions). It's kept per device like the theme, including across sign-out. When TMDB lists nothing for your region, the US data is shown and labelled ("Showing United States availability…", "R (US)").

### Fixed — library and imports (`polish-library-docs`)
- **The Watchlist paginates** like Watched (12–96 per page, page and size in the address); every entry used to render as an animated card at once. Removing the last items on the last page moves back a page.
- **The Watched page's CSV keeps runtime, platform and poster** on export and reads them back on import, so its own export no longer loses them.
- **A CSV file that can't be read says so** ("Couldn't read that file.") in both CSV import dialogs, instead of showing nothing.
- **A backup restore reports a list it couldn't create as failed, even an empty one,** instead of reading as success.
- **A missing list shows "List not found"** (the not-found state detail pages use); a failed load still offers Retry.
- **The For You tooltip describes what recommendations are built from** (your own watches, ratings and follows). It claimed "patterns from similar viewers", which the app never used.

### Fixed — accessibility and motion (`a11y-motion-titles`, backlog item 37)
- **Motion follows the OS "reduce motion" setting:** page transitions, card hover effects and CSS animations stop, the Stats count-up shows the final number, and long titles don't scroll.
- **Every page has its own tab title** ("Watchlist · CINE DB"; detail and person pages use the title's or person's name), and screen readers hear the new title after an in-app navigation, without focus moving.
- **Library card buttons name their title** ("Remove from watchlist: Dune"), so a grid's buttons can be told apart.
- **Sidebar and bottom-nav entries are real links:** a new tab on Ctrl/middle click, one history entry on a plain click.
- **Password fields declare current and new password,** so password managers fill and save the right ones.
- **Mark as Watched holds while saving:** the dialog can't be closed, a second confirm is ignored, and a failed save keeps what you entered.
- **Long card titles end in an ellipsis** with the full title as a tooltip, re-measured on resize.
- **Secondary and muted text meets WCAG AA (4.5:1)** in both themes (light secondary `#706753`, light tertiary `#776e58`, dark tertiary `#9090a8`); a contrast unit test and the readability e2e test check it.

### Fixed — load (`bound-background-load`, backlog item 38)
- **A few requests waiting on a slow TMDB no longer block the whole backend.** Three sync workers meant three such requests stalled sign-in and everything else; threaded workers give 24 slots at the same memory. The TMDB deadline pool and the proxy's connection pool grew to 16 to match.
- **Background metadata backfills run at most 2 at a time per process,** so a burst of Stats visits no longer starts a thread, pool and DB connection per user.
- **Expired session-token rows no longer pile up:** they're removed at every start.

### Tests
- Jest: region helpers, Where to Watch region and fallback, CSV export columns, unreadable files and the failed empty list, page titles and announcer, reduced motion (count-up, marquee), Mark as Watched holding, contrast tokens.
- e2e: changing the region in Edit Profile, Watchlist pages and last-page removal, a missing list (`library-filters.spec.ts`), `a11y-titles.spec.ts`. Both e2e configs now pin the browser locale to `en-US`, since the region default comes from it.
- Backend: `test_token_flush.py`, backfill concurrency cap, pool sizes pinned to the thread count; a live TMDB shape check for `watch/providers/regions`.

### Docs
- `docs/BUG_BACKLOG.md`: items 37, 38 and 40 archived; the sixth audit is closed.
- CLAUDE.md: page titles, reduced motion, the contrast floor, threaded workers and backfill slots, the region preference (`pickRegion`, never `results.US`), library pagination, the Watched CSV columns.
- `docs/ARCHITECTURE.md`: reduced motion, page titles and the announcer, Mark as Watched holding, contrast pinned by computation; threaded workers and capped backfills, token flushing; region as a device preference, Watchlist pagination.
- README: features, project tree and test lists; "Regional watch provider switching" dropped from the roadmap (done).

## [0.27.0] - 2026-10-15

Bug-audit release, part 12: the first changes from the sixth audit (backlog items 35–41, logged in `docs/BUG_BACKLOG.md`). Live TMDB checks (`live-tmdb-smoke`, item 41), browse results that make sense on real data (`fix-browse-results`, item 35), crew credits and a seen-based unread rule for follows (`follow-crew-credits`, item 36), and account hardening (`harden-account-input-2`, item 39). All four OpenSpec changes are archived and their specs synced. Items 37, 38 and 40 remain open.

### ⚠️ Notes for deploy
- **Migration `0029_notification_seen_items`** adds a nullable JSON column and drops `seen_same_day`. Existing checkpoints keep the old date rule until the user next marks notifications seen; a new user's first notifications all show as unread.
- **Followed people's cached credits use new keys** (`person_new:v2:`, `person_recent:v2:`). Entries cached before the deploy are never read and expire within 6 hours, so the first polls refetch credits from TMDB, 40 people per poll as usual.
- **Passwords too similar to the username, email or name are refused again** (`UserAttributeSimilarityValidator`, dropped in 0.15.3). Existing passwords keep working; only new ones are checked.
- **Failed-login counters now key on the exact username.** Counters for usernames with capitals restart once, within the current hour.

### Fixed — browse results (`fix-browse-results`, backlog item 35)
- **The Release Calendar shows the whole week.** It took the earliest 60 releases, and TMDB dates hundreds of titles per day, so every movie fell on day one. It now lists the window's most popular releases, which cover every day, and says so.
- **Sorting by rating, release date or title shows real titles.** Rating (High to Low) led with 10.0 titles that had one vote, Release Date (Newest) with placeholders dated up to 2099, and Oldest and Title (A–Z) with 1870s shorts and punctuation-named uploads. Each sort now needs a minimum vote count (`src/constants/discover.ts`), and Newest stops at today.
- **A search stays on the page it was made on.** A sidebar search no longer turns People into "People results for …", a People search no longer shows up in the sidebar box, and Movies/TV/Anime never come back in a search mode with no box to clear it. The People page's search lives in its own address (`/people?q=…`), so Back and reload keep it.
- **iCal export holds only what the Calendar shows,** with the title filter applied.
- **The sidebar and bottom nav highlight a list's page under My Lists.**

### Fixed — follows and notifications (`follow-crew-credits`, backlog item 36)
- **Following a director, writer or composer now works.** Only acting credits were read, so following Christopher Nolan gave nothing. Every crew job now counts, once per title. Talk-show and news appearances are left out, here and in "Because you like {actor}".
- **"New from {name}" lists new and upcoming work,** newest first. It used to list the person's best-rated titles of all time, because a 6.0 rating minimum dropped every new release.
- **Unread now means "not seen when you last opened the bell".** A title TMDB adds late with an earlier date used to stay read forever.
- Follow and unfollow on the same person no longer share one in-flight result: an unfollow during a pending follow runs after it and reports its own outcome.

### Security — account (`harden-account-input-2`, backlog item 39)
- **Changing the username needs the current password,** like the email (sign-in is by username, so a stolen access token could rename the account and lock its owner out). A wrong password counts toward the per-username limit, and the address on file is told about the rename.
- **New passwords can't be too similar to the username, email or names,** at sign-up, on a profile change (checked against the values the account will have) and on a reset. Django's default threshold is kept: `alice2024` is refused for `alice`, `alicealice` still passes.
- **The per-username failure limit matches usernames exactly,** as sign-in does: failures on `Alice` no longer lock out `alice`.

### Added — live TMDB checks (`live-tmdb-smoke`, backlog item 41)
- **`backend/userdata/tests/test_tmdb_live.py`** checks every field and appended part the app reads against the real TMDB API, for every feature that reads TMDB, plus query checks for the Calendar, the sort minimums and crew credits. Opt-in only: `RUN_LIVE_TMDB=1 pytest -m live_tmdb` with a real key; plain `pytest` and CI skip it and stay offline. Its no-network drift checks always run: they fail when the frontend's `append_to_response` lists, Anime keyword or sort minimums change without the test's copies, or when TMDB's genre lists stop matching the genre chips.

### Docs
- `docs/BUG_BACKLOG.md`: the sixth audit (items 35–41) logged; 35, 36, 39 and 41 archived.
- CLAUDE.md: running the live checks and when; sort minimums, no grid search mode and People's own search; `navSection`; person credits (crew, no talk/news, versioned keys) and the `seen_items` rule; the username password gate, similarity validator and exact-username failure key.
- `docs/ARCHITECTURE.md`: crew credits, new work and the seen set; the username gate and similarity threshold; the Calendar's popularity sort.
- README: features, test lists (new live, Calendar, search-scope and account tests).

## [0.26.0] - 2026-10-14

Bug-audit release, part 11, which closes the fifth audit (backlog items 0–34 all done): cache placement, notifications load and log redaction (`notifications-cache-hygiene`, backlog item 29), bounded recommendation refreshes (`bound-rec-refresh`, item 28a), recommendation quality fixes (`rec-quality-fixes`, item 28b), pinned CI, tests and images (`harden-ci-3`, item 34a), and app config and dev setup (`tidy-app-config`, item 34b). All five OpenSpec changes are archived and their specs synced.

### ⚠️ Notes for deploy
- **Three migrations:** `0026_notificationcheckpoint_seen_same_day` adds a JSON column with a default (no table rewrite); `0027_tmdbtitlebudget` adds a small per-user table; `0028_rec_quality` adds two nullable columns and, in one `UPDATE`, unsettles watched titles that were settled only because TMDB listed no genres (they're fetched once more, within the per-run cap and the daily budget).
- **New cache table** `person_credits_cache`, created by the existing `createcachetable` step at startup (`start.py`, `docker-entrypoint.sh`). Credits cached in `default` before the deploy are never read again and expire within 6 hours, so the first polls after the deploy refetch followed people's credits from TMDB, 40 at a time per poll as usual.
- **`FRONTEND_URL` is now required with `DEBUG` off** (`tidy-app-config`): the backend refuses to start without an absolute `http(s)` URL there, instead of mailing password-reset links to `localhost:3000`. The documented `.env.docker` already sets it; check any other deploy before upgrading.
- **Local dev:** `npm run dev` now takes its Python from `DJANGO_PYTHON` (root `.env` or the shell), falling back to `python` on the `PATH`. Set it to the env with the backend requirements (see `.env.example`).

### Fixed
- **Followed people's cached credits can't evict rate-limit counters any more.** They had shared the main cache, where past 50,000 entries every write dropped a third of the keys, rate-limit counters first. One account could trigger this on purpose by bulk-following and polling. Credits now have their own size-limited cache, apart from the TMDB proxy's too.
- **A notifications poll no longer loads every followed person's full credit list.** It reads a small per-person summary of recent and upcoming releases, so following thousands of prolific people no longer costs hundreds of MB per poll. Notifications are the same.
- **A release dated the day you mark notifications seen, which appears later that day, now shows as unread.** It used to count as read because it shared the mark-seen date.
- **`guest_session_id` is redacted from server logs,** in URLs and JSON bodies, like `session_id` and `request_token`.

### Fixed — recommendations under load (`bound-rec-refresh`, backlog item 28a)
- **A TMDB outage no longer turns every For You poll into a full recompute.** A refresh whose result is kept back because TMDB failed now waits 10 minutes before polls can start another; the stored recommendations are shown meanwhile. Watching or rating something still refreshes at once.
- **One refresh fetches at most 200 titles' details** (never-cached first, then the oldest), instead of every uncached or week-old title in one burst; a huge imported library no longer means tens of thousands of TMDB calls and one enormous database query.
- **Background title lookups are limited to 1,000 per user per day,** shared by the genre backfill and the recommendations cache, so clearing and re-importing unknown titles can't keep spending the server's TMDB quota.
- **At most 4 recommendation refreshes compute at once per server process;** the rest wait their turn instead of each holding a database connection.
- **A refresh that can't start its thread no longer leaves "pending" forever.**
- **The startup warm-up skips users whose recommendations are fresh** and warms the oldest first.

### Fixed — recommendation quality (`rec-quality-fixes`, backlog item 28b)
- **Titles you rated low no longer shape "Your Taste" sections,** and titles without genres no longer skew them; with fewer than three usable titles there are no taste sections.
- **A taste that mixes a movie-only and a TV-only genre (Horror and Reality) shows titles again** instead of an empty, dropped section.
- **Titles TMDB listed without genres are checked again after 30 days,** so new releases get their genres and release year; only titles TMDB doesn't know are settled for good.
- **Titles you've rated are never recommended,** even if you never marked them watched.
- **A genre id TMDB adds later works for both movies and TV.**
- **An older recompute can no longer overwrite a newer one** when two server processes refresh the same user.

### Changed — CI, tests and images (`harden-ci-3`, backlog item 34a)
- **Everything CI runs is pinned.** Actions by commit SHA (version in a comment); `wait-on` as an exact devDependency, called with `npx --no-install`; the Python e2e environment through a new `e2e/python/constraints.txt`; `@playwright/test` exact at `1.60.0`, and a backend test fails when it differs from the pip `playwright` pin.
- **The workflow token is read-only** (`permissions: contents: read`).
- **A failed Python e2e run uploads its Playwright traces** (7 days), like the TS job.
- **Base images are pinned by exact version and digest:** `node:22.23.2-alpine3.24`, `nginx:1.31.5-alpine3.24`, `python:3.12.14-slim`, `postgres:15.19-alpine3.24`. A static test fails on any `FROM`/`image:` without a digest.
- **The backend image no longer ships its tests or dev-only files,** and the frontend build context leaves out `.git`, `.github`, `.claude`, `openspec`, `docs` and tool caches.
- **nginx no longer sends its version** (`server_tokens off`).
- **Two checks that couldn't fail now can:** the list-name e2e test asserts the 60-character cap (it allowed 100), and `test_e2e_mock_shapes.py` compares the TS DTO types in `src/types/domain.ts` with the serializers, so a stale type fails the suite. TMDB-shaped TS e2e literals `satisfies` the `TMDB*` types.
- `@types/node` follows the Node 22 runtime (`^22`).

### Changed — app config and dev setup (`tidy-app-config`, backlog item 34b)
- **Reset links can't point at localhost in production:** a missing or malformed `FRONTEND_URL` stops startup with `DEBUG` off, and a trailing slash no longer doubles the link's slash.
- **A backup restore of many long reviews no longer loses whole chunks.** Bulk imports split requests by size (about 2 MB of JSON) as well as by 500 rows, so 500 ratings with 5,000-character reviews stay under the server's 2.5 MB body limit instead of failing as one 400.
- **The Django admin is gone.** It had no registered models, wasn't routed in production, and in dev was an unthrottled login form. `createsuperuser`/`changepassword` still work; existing databases keep an unused `django_admin_log` table.
- **`npm run dev`, `npm start` and `npm run django` no longer hardcode a machine-specific Python path:** `scripts/run-django.js` reads `DJANGO_PYTHON` and names it in the error when it isn't found.
- `backend/.env.example` lists every setting the backend reads (`FRONTEND_URL`, `JWT_SIGNING_KEY`, `CONN_MAX_AGE`, `DEFAULT_FROM_EMAIL`, `EMAIL_TIMEOUT` were missing), and `test_app_config.py` fails when a new one isn't listed.

### Docs
- CLAUDE.md: the `person_credits` cache alias (bulky or user-growable cached data never goes in `default`), poll summaries vs full lists, `seen_same_day`, `guest_session_id` as a credential.
- `docs/ARCHITECTURE.md`: why credits get their own alias, why polls read summaries and how the window is sized, and the same-day seen list.
- CLAUDE.md / README: how each pin is bumped (action SHAs, image digests, e2e constraints, the Playwright version check), Python e2e traces, the TS DTO check, what the backend image leaves out.
- `docs/ARCHITECTURE.md`: the reviews line no longer names the removed `fetchTVReviews`; the Python e2e conftest docstring describes the 501 catch-all.
- `docs/BUG_BACKLOG.md`: item 29 archived; specs `notifications` and `api-hardening` synced; item 28 split into 28a (`bound-rec-refresh`, archived; specs `recommendation-refresh`, `title-metadata`, `service-health` synced) and 28b (`rec-quality-fixes`, archived; specs `recommendation-sections`, `title-metadata`, `recommendation-refresh` synced).
- CLAUDE.md / `docs/ARCHITECTURE.md`: refresh backoff, fill cap, the per-user title budget (`tmdb_budget.take`) for any background title fetch, and the refresh semaphore; only a 404 settles title metadata (30-day recheck otherwise), clustering input, rated titles excluded, `save_recommendations` outcomes and `started`.
- CLAUDE.md / README / `docs/ARCHITECTURE.md`: `DJANGO_PYTHON` and `scripts/run-django.js` replace the hardcoded interpreter path; `FRONTEND_URL` is fail-closed (and why it isn't taken from `Host`); the bulk byte budget; the admin's removal; `backend/.env.example` and the root `.env.example` document every setting.
- `docs/BUG_BACKLOG.md`: item 34b archived as `tidy-app-config`; specs `api-hardening`, `data-backup` and the new `dev-environment` synced. Items 0–34 are all done.

## [0.25.0] - 2026-10-14

Bug-audit release, part 10. Fixes from the fifth audit: backend account and input hardening (`harden-account-input`, backlog item 30), the 0.24.0 import and progress follow-ups (`fix-import-followups`, item 31), frontend state fixes (`fix-frontend-state`, item 33), bounded TMDB calls during requests (`bound-tmdb-calls`, item 27), and frontend honest states and accessibility (`honest-states-a11y`, item 32). All five are archived under `openspec/changes/archive/`. Items 28, 29 and 34 remain open.

### ⚠️ Notes for deploy
- **One migration:** `0025_loginfailure` adds the `userdata_loginfailure` table (per-username failed-password counts). Counts held in the cache are dropped on deploy, so any username currently locked out is unlocked once.
- **New settings:** `EMAIL_TIMEOUT` (default 10 s, env-overridable), throttle rates `password_reset_confirm` (10/hour) and `followed_recs` (30/min).
- **API changes:** `PATCH /api/episode-progress/<id>/` now returns `405` (use `POST`, which requires both `season` and `episode`). `voteAverage` outside 0–10 is rejected with `400`. The app's own client is unaffected by either.
- **No nginx or Docker changes.** Items 30 and 27 are backend only; items 31, 33 and 32 are frontend, apart from one notifications field (`personName` falls back to "Person <id>").

### Security
- **The per-username login lockout really lasts an hour.** In production, every failure reset the lock's expiry to 5 minutes, and a parallel burst of failures counted as about one. Failures are now counted in a database table, atomically, over a window that runs from the first failure. `Retry-After` gives the real time left.
- **Wrong passwords on a profile update or account deletion count toward the same limit**, and both return `429` while the username is locked. A stolen session could previously guess the password about 5,000 times a day. Profile edits that don't send a password are unaffected.
- **A password reset clears the lockout**, so someone locked out by another person's guessing can sign in right after resetting.
- **Reset confirmation has its own rate limit**, so a few rejected passwords on the confirm form no longer block requesting a new link, or the reverse.
- **Avatar uploads over 16 megapixels are rejected** before decoding, and stored avatars are scaled down to at most 1024 px a side. A small single-colour PNG could make one upload use most of a GB of memory.
- **Followed-people recommendations are rate limited per user** (30/min), like the other endpoints that spend TMDB quota.

### Fixed
- **A crafted `voteAverage` can no longer break Stats.** Values outside 0–10 are rejected on every write, and Stats ignores any already stored.
- **A stalled mail server can't half-apply an email change.** The previous-address notice is sent after the change commits, on a background thread, and every mail connection gives up after `EMAIL_TIMEOUT`. Before, the request could be killed after the change was saved but before the session's new tokens were issued.
- **Episode progress needs both season and episode.** A `PATCH` with only `episode` used to reset the season to 1.
- **Two avatar uploads at once leave one file.** One upload's new file used to stay on disk, served, even after account deletion.
- **Adding to a list that is being deleted gives `404`**, not `500`.
- **The email-uniqueness lock folds case the way the uniqueness check does** (`upper`), so two addresses the check calls equal always take the same lock.

### Fixed — import and progress follow-ups (`fix-import-followups`, backlog item 31)
- **An import can't write into the next account.** A backup restore or CSV import that is still running when you sign out stops before its next write, and its poster lookups stop too. Before, signing in as someone else in the same tab sent the rest of the import with that account's session.
- **Import dialogs can't be closed while they run**, so an import can't be started twice at once. A second run alongside the first created every list twice.
- **Removing episode progress while "Next Episode" is saving really removes it.** It waits for the advance and then runs, and its message is its own. It used to report "removed" with the advance's result while progress had moved on. Episode-progress results that arrive after sign-out are also dropped.
- **A rate-limited poster lookup pauses all lookups** for the wait the server asks, instead of only itself, so the others don't use up their retries in the same window.
- **CSV watched times must be ISO 8601 with an offset.** Other formats (`05/01/2024`) are dropped for that row only, instead of failing a whole 500-row batch. A date alone (`2024-05-01`) is kept as noon UTC, so it shows on that day instead of the day before in western time zones.
- **Notifications:** a late answer from an earlier check can't replace a newer one, follow changes refresh after a 1.5 s pause (following many people quickly no longer hits the rate limit), and restoring follows refreshes them.
- **Opening Profile no longer fetches your followed people.**
- **A followed person with a blank name shows as "Person <id>"** on cards and in notifications.
- **The filter drawer seeds only genres of the media type you're browsing.**

### Fixed — frontend state (`fix-frontend-state`, backlog item 33)
- **A failed first page on Home or Anime no longer loads page after page behind the error screen.** Infinite scroll stays off until Retry succeeds. Before, the scroll trigger stayed in view and fetched again after every page it loaded, spending the TMDB rate limit.
- **Browse settings end with the session.** Signing out resets the search term, "include adult", genre picks, and the applied filters and sort, so the next account in the tab starts from the defaults.
- **Follow buttons wait for your followed-people list.** They're disabled while it loads, so a follow made during the load can't be undone by it, and people you follow never show "Follow".
- **Library screens follow the order you acted in:**
  - A reload that started before a write is run again instead of dropping what you just added.
  - Clear All (and clearing a list) waits for pending adds, and adds made during a clear wait for it.
  - Unmarking while a mark is still saving now unmarks.
  - Saving a rating twice sends one request.
- **Library pages count as loading from the first render after sign-in**, so `/watched?page=3` keeps its page and the empty state doesn't flash.
- **Mark-seen can't be undone by a notifications check that raced it.**
- **Downloads aren't cut short.** CSV, backup, template and calendar downloads release the file only after the download has started.
- **A request replayed after a token refresh can't start a second refresh.**
- **After signing out, the next sign-in in the tab goes to the default page**, not the previous account's last page. An expired session still returns you to where you were.

### Fixed — TMDB calls during requests (`bound-tmdb-calls`, backlog item 27)
- **No request can be held past the server's timeout by TMDB.** Every TMDB call made while a request waits now has a wall-clock limit for the whole call, every connection attempt included: the TMDB proxy (20 s), connecting a TMDB account and rating sync (10 s), and Stats' genre lookup (8 s per call). The proxy's old limit assumed one connection attempt per try, but TMDB's host has four addresses and each was tried in turn, so a stalled TMDB could hold a request about 37 s, past the 30 s at which the server kills it.
- **Account deletion and TMDB disconnect never wait on TMDB.** The account is deleted (or the session cleared) first, and the TMDB session is revoked afterwards in the background. A slow TMDB used to be able to stop an account deletion after revoking the session.
- **Reconnecting TMDB can't leave a revoked session stored.** The new session is saved before the old one is revoked. If saving fails, the old session is kept and not revoked.
- **Rating sync to TMDB happens after the local save, within 10 s.** Deleting a rating removes it locally first. A slow TMDB delays the save by at most the limit and never fails it. Before, a stalled sync could get the request killed after the rating was saved, so the app showed an error for a change that had in fact succeeded.

### Fixed — honest states (`honest-states-a11y`, backlog item 32)
- **Cancel in a list's Delete confirm no longer opens the list**, and confirming deletes it without opening a "List not found" page. Clicks in the confirm popup bubbled up to the card.
- **For You says when something failed instead of showing less.** A failed watched-history load shows an error with Retry, not "No watched titles yet". When one recommendation group fails after others loaded, the others stay and a warning with Retry appears. A failed group no longer hides the "Crunching…" state of groups still being prepared.
- **A person page whose credits failed to load says so**, with Retry, instead of "No credits available". Retry reloads only the credits. If one of the two credit lists failed, the tabs that loaded stay, with a warning above them.
- **Readable errors on the register, forgot-password and reset-password pages.** A network failure or a proxy error page no longer reads as "Invalid or expired reset link.", "Make sure the backend is running" is gone, and a nested error can't show `[object Object]`.
- **The Lists page keeps its cards while lists reload** in the background, instead of blanking to a spinner.
- **A People search with no matches says so**, instead of an empty grid.
- **Edit Profile shows "Checking TMDB connection…" until it knows**, so a connected account is never offered "Connect TMDB Account" for a moment.
- **Hand-edited addresses fall back to defaults:** `/watched?page=-2`, `?page=1.5` and `?pageSize=-5` show page 1 at 48 per page, and an unknown `?tab=` on Stats or Search shows the default tab instead of a blank panel.

### Changed — browse and search (`honest-states-a11y`, backlog item 32)
- **"Include Adult Content" applies with Apply**, like every other control in the filter drawer. It used to change the results the moment it was switched, outside the draft.
- **Movies/TV/Anime category buttons are disabled while a search or filter decides the results.** They had no effect then but resent the same request.
- **Switching Anime between TV and Movies sends one request.** The first used to be a movie request with TV "Airing Today" parameters.
- **Search results use the same cards as the Movies and TV pages**, so they have a watchlist button too.
- **A year range entered backwards (2020 → 1990) is applied as 1990–2020.** The year fields now go up to five years ahead instead of stopping at 2030.

### Accessibility (`honest-states-a11y`, backlog item 32)
- The filter drawer's fields are linked to their labels, and the adult content switch is announced by name.
- Add to List rows are real checkboxes named after each list (Tab and Space work, a row click toggles once).
- Card buttons name their title ("Add to watchlist: Fight Club"), so a grid's buttons can be told apart.
- Opening the phone Search drawer no longer puts two `id="global-search"` elements on the page.
- The search box shows the search in effect after opening a `?q=` address or picking a recent search.
- The ten-star rating stays on one line on 320 px phones.

### Theme and conventions (`honest-states-a11y`, backlog item 32)
- The detail-page watchlist icon uses the same colors as the cards (blue when in the watchlist, the theme's text color otherwise), not always gold.
- The detail backdrop fades into the light theme's background in light mode, and card shadows are tuned per theme.
- The profile dialog's fallback avatar uses the same initials and color as the sidebar's.
- Stats uses the shared rating colors; budget and revenue are formatted the US way regardless of browser locale.
- A person with two roles in one cast no longer repeats a React key.

### Docs
- `docs/ARCHITECTURE.md`: why the failure counter is a table and not the cache, the separate reset buckets, the avatar caps and the after-commit email notice; the adult switch in the filter draft, per-group For You failures, credits-only Retry, query-value fallbacks and the portaled-confirm propagation fix.
- CLAUDE.md: the new throttle scopes, and that every password check goes through the shared failure counter; import session guards, inflight actions/`runExclusive`/`guardedReload`, browse-state reset on sign-out, `personLabel`, and `call_with_deadline` budgets for every TMDB call made during a request.
- README: new test files and the `guardedReload`, `personLabel`, `queryParams` and `initials` utilities in the project tree; new e2e counts.
- `docs/BUG_BACKLOG.md`: items 30, 31, 33, 27 and 32 archived. Item 30's backfill-budget note moved to item 28, its same-day notification note to item 29.
- CLAUDE.md: the adult switch is part of the filter draft; drawer label wiring; `SearchBox` `id` prop and term sync; `parseIntParam`/`pickKey` for address values; `getInitials`; Search uses `Movie`/`TVShowCard`; card button names include the title.
- Item 32's two plausibles checked (SearchBox sync and 320 px stars reproduced and fixed).

## [0.24.0] - 2026-10-13

Bug-audit release, part 9. Implements the last four OpenSpec changes from `docs/BUG_BACKLOG.md`: `spec-test-gaps` (21c), `fix-recs-correctness` (item 23), `fix-import-export-2` (item 24) and `fix-write-guards-2` (item 25). All are archived under `openspec/changes/archive/`, and every backlog item is now done.

### ⚠️ Notes for deploy
- **One migration:** `0024_followedperson_followed_at_default` changes `FollowedPerson.followed_at` from `auto_now_add` to `default=timezone.now`, so a restore can keep follow dates. Schema default only, no data change.
- **New routes**, all additive:
  - `GET /api/episode-progress/`: every show's progress, paginated
  - `POST /api/episode-progress/bulk/` and `POST /api/followed-people/bulk/`: create-only, all-or-nothing restores
- **Response change:** the followed-people list adds `followedAt`. Older clients ignore it.
- **Email uniqueness** is now re-checked under a Postgres advisory lock (`pg_advisory_xact_lock`). No unique index was added, because existing accounts may already share an address.
- **No nginx or Docker changes.**

### Fixed — recommendations (`fix-recs-correctness`)
- **Genres are matched per media type.** A new `genre_families.py` maps TMDB's movie and TV genre ids into shared families. Action and Adventure count with TV's "Action & Adventure", Sci-Fi and Fantasy with "Sci-Fi & Fantasy", War with "War & Politics". For You counts, "More like what you love", the "Based on your taste" sections and the KMeans vocabulary all count families. Every discover call converts back to that type's own ids, so a movie genre is never sent to TV discover, and a mixed cluster no longer matches nothing and makes its section vanish.
- **Stats' Top Genres and Rating by Genre** use the same families, so one taste is no longer split in two.
- **Ratings refresh recommendations.** Creating a rating, changing its score, deleting it, or a bulk import that adds ratings schedules a refresh, coalesced per user. A review-only edit doesn't.
- **Disliked titles don't seed "Because you watched".** Titles rated 4 or below are skipped. Unrated titles stay eligible.
- **For You saves only complete results.** A group still computing after polling ends shows "taking longer than usual" with Retry, and leaving before every group answered saves the snapshot as incomplete.
- **Marking a card watched on For You** updates its icon without refetching and reshuffling the groups.

### Fixed — imports and backups (`fix-import-export-2`)
- **Backup format v3** adds followed people (with follow dates) and episode progress. "Export All" fetches both when it runs, and refuses to produce a file if either fails. "Import All" restores both and reports their counts. v1 and v2 backups still import.
- **Imports are paced.** Poster and score lookups share one schedule (90 per minute, 4 at a time), wait out a 429 for its `Retry-After`, treat a 404 as final, and show progress ("Looking up posters: 40 / 300"). The result says how many rows ended up without a poster. Before, a 300-row import hit the proxy limit and silently saved about 40% of its rows without posters.
- **The Watched CSV round-trips.** Importing the Watched page's own CSV keeps each watch's date and time zone. A blank or unreadable date falls back to "now" for that row only, and a future date is dropped for that row only.
- **Lists that share a name stay separate.** A backup's list joins an existing list only if that list existed before the import, and two same-name lists in one backup each keep their own items and description.
- **Accurate bulk counts:** a row that a concurrent request created first counts as skipped, not added.

### Fixed — writes and controls (`fix-write-guards-2`)
- **Episode progress:**
  - A failed load shows "Couldn't load your episode progress" with Retry, and hides Track/Edit/Next. Before, it looked like "not tracked", and saving overwrote the real position with S1E1.
  - Next, Save and Remove send one write per double click.
- **Ratings:** saving with only a changed review no longer pushes the score to TMDB. The rating dialog can't be closed (Cancel, ×, Escape, outside click) while a save or removal is in flight.
- **Confirm buttons:** a new `ConfirmIconButton` hides the icon's tooltip while its confirmation is open. It's used for the unmark and remove actions on Watched, Watchlist and List detail cards. On touch screens, the tooltip used to stay up and block the confirm button.
- **Back:**
  - A detail or person page's Back goes back in history only when there's an in-app page to return to. Otherwise it goes to Movies, TV Shows or People (`goBack()`).
  - Browser Back to the People page restores its loaded pages and scroll.
- **Filter drawer:** edits are a draft, genre chips included, re-seeded each time the drawer opens. Apply commits everything at once, so the grid fetches once, not twice.
- **Notifications** refresh right after a follow or unfollow, and leave out titles you've already watched.
- **New items first:** a new list or follow shows first, as the server orders it.
- **Email:** two concurrent sign-ups or email changes can no longer claim the same address.
- **Provider links:** TMDB's watch-provider link is used only if it's http(s). Otherwise the logo shows without a link.

### Tests and fixes from the spec check (`spec-test-gaps`)
- **New tests for spec scenarios that had none:**
  - the three import dialogs, driven through real file inputs (`e2e/import.spec.ts`)
  - For You left mid-computation
  - rating remove, and no Remove on an unrated title
  - failed mark-as-watched and failed episode-progress save
  - a failed background refresh
  - per-list search and unmarking the last item on the last page (`e2e/library-filters.spec.ts`)
  - focus after a failed login, and the phone drawer's account controls
  - fail-closed on the default `SECRET_KEY`, and key redaction with `DEBUG` on
  - Anime "Airing Today" dates, and genres dropped on a media-type switch
  - every `theme-readability` scenario (`e2e/theme-readability.spec.ts`)
  - a warm-up hang or non-zero exit during startup
  - container config: HSTS only over HTTPS, the db reads only `.env.db`, `backend/.dockerignore`
  - app identity, and an unknown path opened while signed out
- **Bugs the new tests found, fixed:**
  - The phone drawer's profile and sign-out buttons were announced as initials plus name, and "Sign Out". They're now "Edit profile" and "Sign out".
  - A failed library reload after a successful import was silent. The import dialogs now show an error notification.
  - Switching Anime between TV and Movies sent one request with the old genre.
- `start.py`'s warm-up moved into `backend/warmup.py` so it can be tested. Behavior is unchanged.

### Developer
- `npm run lint` uses `--cache` (`.eslintcache`, now in `.gitignore`).

### Tests
- **Backend:** 395 → 448 (1 skipped). New: `test_genre_families.py`, `test_recommendation_genres.py`, `test_email_uniqueness.py`, `test_startup_warmup.py`, `test_compose_config.py`, plus bulk follows/progress, rating-triggered refresh, review-only sync and watched-filtered notifications.
- **Jest:** 278 → 304. New: `goBack`, `pacedLookup`, `WatchProviders`, episode-progress errors and in-flight guard, new-first ordering, follow-triggered notification refresh.
- **TS e2e:** 207 → 300 across both projects. New: `import.spec.ts`, `library-filters.spec.ts`, `theme-readability.spec.ts`, `browse-restore.spec.ts`, plus new write-feedback and Back cases.
- **Python e2e:** 192.

## [0.23.0] - 2026-10-13

Bug-audit release, part 8. Implements four OpenSpec changes from `docs/BUG_BACKLOG.md`: `fix-detail-and-nav` (item 19), `fix-stats-math` (item 20), and item 21 split in three, of which `harden-ci-2` (21a) and `polish-colors-docs` (21b) are done. All four are archived under `openspec/changes/archive/`. Still open: 21c `spec-test-gaps`, and items 23–25.

### ⚠️ Notes for deploy
- **One migration:** `0023_list_timestamps_default` changes the defaults of `UserList.created_at` and `UserListItem.added_at` from `auto_now_add` to `default=timezone.now`. Schema defaults only, no data change. It's applied by the normal migrate step.
- **New route:** `POST /api/lists/<id>/items/bulk/`. It is additive, and older clients keep working.
- **nginx changes:**
  - `gzip` is on for the app's text assets. It is off for `/api/` and `/media/`.
  - Files under `/static/` get `Cache-Control: public, max-age=31536000, immutable`, but a 404 never does.
  - The entry page is still revalidated on every load.
- **CI changes:**
  - TS e2e tests are no longer retried.
  - `npm run lint` now covers `e2e/`.
  - Jest fails when it finds no tests.
  - A new `docker` job builds both images and checks the frontend image's nginx (`.github/scripts/smoke-frontend.sh`).
- **Unverified on the dev machine (no Docker):** the `docker` job and the real nginx behaviour. Its first CI run is the real test. `test_nginx_conf.py` checks the config statically.

### Fixed — detail pages and navigation (`fix-detail-and-nav`)
- **No stray `0`** in detail facts. Runtime, season count and episode count show only when TMDB has a positive number.
- **Where to Watch** shows Streaming, Rent and Buy. With nothing available it says so for the US, and never shows a header over nothing.
- **Browse cards are links.** The Movies/TV/Anime grid posters, the hero's "View Details" and the notification items are real links, so Tab/Enter, middle-click and Ctrl-click work, and Back still restores the grid.
- **Back from a recommendation card** returns to the page it came from (Following, For You).
- **Person pages have a Crew tab.** It shows one card per title with the jobs joined. The default tab follows what the person is known for, and credits are newest first.
- **Mark as Watched runtime is editable.** For TV it is prefilled with episodes × episode runtime when TMDB has both. Runtime and providers come from one request, so a providers failure no longer loses the runtime.
- **Smaller fixes:**
  - Following recommendations refetch when the followed set changes.
  - Follow is disabled while followed people failed to load.
  - The Add to List dialog resets and tells a failed load apart from "No lists yet".
  - CSV import templates list only the columns the import reads.
  - A multi-page Back restore never shows a title twice.
  - A poll in flight can't bring back a badge just marked seen.
  - Both search boxes share recent searches.
  - Watchlist scroll is restored only on a return from a detail page.
  - The Anime hero always shows an anime.
  - The TMDB callback spinner shows its text.
  - CSV exports start with a UTF-8 BOM, so Excel shows non-ASCII titles correctly.

### Fixed — Stats and list restores (`fix-stats-math`)
- **Half-star ratings land in even buckets** (6.5 → 7, 7.5 → 8). Every Stats average rounds half up (7.25 → 7.3). It used to be banker's rounding.
- **Monthly activity has no gaps.** It covers every month from the first watch through the current month, with `0` for empty ones.
- **Average TMDB rating leaves out unscored titles** (stored as `0`). With none scored, it is empty.
- **A followed person's movie and TV show sharing an id both appear** in their recommendations section.
- **Stats labels:**
  - The Rating by Genre tooltip says "Avg rating".
  - Heatmap dates are dd-mm-yyyy, and its info text says it counts watched titles.
  - The Top Genres empty text no longer sends you to For You.
- **The activity heatmap is keyboard-readable:** one Tab stop, arrow keys move by day and week, and the focused day is shown and announced.
- **List restores keep dates and order:**
  - The backup restore and the per-list CSV import add items in batches of 500 through the new bulk endpoint. Before, they sent one request per item, which also spent the daily request limit.
  - Lists keep their creation time (the backup manifest gains `createdAt`; older backups still import), and items keep their added time.
  - A CSV without dates keeps its file order.

### CI and production web server (`harden-ci-2`)
- **No e2e retries:** a test that fails once fails CI, and its trace is kept in the uploaded report. The dev-server start timeout is now 300 s.
- **Flaky waits fixed:** the notification-popup scroll check waits for the scroll to be handled instead of 200 ms, and a ratings test lost a non-waiting fallback.
- **New test:** a two-page watched history loads every entry.
- **Lint covers `e2e/`**, with three Jest/Testing Library rules that misfire on Playwright code turned off there only.
- **CI fails on zero Jest tests.** Ruff now targets Python 3.12.
- **Docker job:** builds both images and checks the frontend image's real nginx (headers, revalidated entry page, 404 for a missing chunk, gzip and long-lived cache on a hashed bundle).
- **Faster CI:** Playwright browsers are cached, and a newer push to a PR cancels its older run (runs on `main` are never cancelled).
- **nginx:** compression and long-lived caching for static assets (see deploy notes).

### Polish — theme colors and docs (`polish-colors-docs`)
- **Light mode reads better:**
  - Idle watched/watchlist icons use the theme's text color instead of pure black (one hook, `useActionIconColor()`, replaces 11 inline copies).
  - Empty-state icons, the review caption on Watchlist cards, the genre-chip border and the "No Image" placeholder take their colors from the theme. The placeholder is no longer a dark block in light mode.
- **No color literals left in `src/`** except named constants and Stats' chart palette and heat scale, which are fixed on purpose.
- The phone avatar initials use the caption size (12 px).
- **The browser tab says "CINE DB"**, like the installed app.
- `start.py` accepts `POSTGRES_PASSWORD` like `settings.py`, and `CORS_ALLOWED_ORIGINS` is documented.
- **Docs fixed:** ARCHITECTURE.md's account of what each page persists, `CLAUDE.md`'s note on `playwright-core`, garbled characters and a stale CORS comment in `settings.py`, and the `api-hardening` spec's wording on proxy parameter order.

### Tests
- **Backend:** 372 → 395. New: `test_stats_math.py`, list-item bulk import, a followed person's movie and TV show sharing an id, and the nginx gzip/cache checks.
- **Jest:** 245 → 278.
- **TS e2e:** 207 across both projects, 3 skipped. New: `detail-and-nav.spec.ts`, `stats.spec.ts`, the two-page watched history and the tab title.
- **Python e2e:** 192.

## [0.22.0] - 2026-10-12

Bug-audit release, part 7. Implements three OpenSpec changes from `docs/BUG_BACKLOG.md`: `speed-up-pages` (item 26), `fix-upstream-resilience` (item 17) and `fix-account-edges` (item 18), all archived under `openspec/changes/archive/`. Items 19–21 and 23–25 are still open.

### ⚠️ Notes for deploy
- **No migrations.** The TMDB proxy cache uses a new `DatabaseCache` table, `tmdb_proxy_cache`, which the existing `createcachetable` step in `docker-entrypoint.sh` (and `start.py`) creates on boot.
- **CSP change:** `nginx.conf`'s `img-src` adds `https://i.ytimg.com` for trailer thumbnails.
- **Production now keeps DB connections for 60 s** (`CONN_MAX_AGE`, overridable from the environment). Under `DEBUG` it stays 0.
- **Dev:** API traffic now goes through CRA's `proxy` (`package.json`), so restart `npm run dev` once. If your root `.env` sets `HOST=0.0.0.0`, change it to `HOST=::` (see `.env.example`). Production `REACT_APP_*` values and nginx routing are unchanged.
- **Unverified on the dev machine (no Docker):** `nginx -t` on the new CSP line and the `tmdb_proxy_cache` table creation. `test_nginx_conf.py` checks the config statically.

### Performance (`speed-up-pages`)
- **Dev API calls are same-origin.** The clients default to relative URLs (`/api`, `/api/tmdb`, media `""`), and CRA proxies them to Django on port 8000 over IPv4. That removes the CORS preflight on every call and the ~300 ms IPv6 → IPv4 fallback on every new connection (`localhost` resolved to `::1` while `runserver` listens on IPv4 only).
- **Movie and TV detail pages load in one TMDB request** (`append_to_response`) instead of 5–6. Each appended part goes through shape guards (`src/utils/appended.ts`), so a missing or malformed part empties only its own section.
- **Identical TMDB requests in flight are shared** (`sharedGet` in `src/api/tmdb.ts`), so the dev double mount and two components asking at once cost one request. A failure reaches every waiter and isn't kept.
- **The TMDB proxy caches successful responses** in its own `tmdb` cache alias: 10 min for lists and search, 6 h for details, 24 h for genres and configuration, with an `X-Cache: HIT|MISS|BYPASS` header. Requests carrying a TMDB `session_id`/`guest_session_id`, and `account`/`authentication` paths, are never cached, and neither are errors.
- **Library lists load 500 rows per request** (`page_size`, max 500). A 1,300-title watched history takes 3 requests instead of 13.
- **Images are sized for display:** grid posters `w342`, hero and detail backdrops `w1280` (`original` only in the full-screen preview). The hero backdrop is no longer lazy-loaded.
- **Trailers load on demand** (`TrailerEmbed`): a thumbnail with a play button, and the `youtube-nocookie` player only after you press it.
- `App` no longer re-renders the whole route tree on every library change.
- Production reuses DB connections (see deploy notes).

### Fixed — TMDB trouble (`fix-upstream-resilience`)
- **A failed "load more" no longer retries in a loop.** Movies, TV, Anime, People and Search show "Couldn't load more" with Retry (`LoadMoreError`), and scrolling doesn't request again until you retry. Before, the page re-requested continuously while TMDB was failing.
- **A title or person deleted from TMDB no longer freezes recommendations.** A TMDB 404 is now an answer, not an outage: it's stored as empty (title details, similar titles, person credits) instead of marking the refresh failed, which had kept an old result forever and restarted a full recompute on every For You visit. The notifications poll caches such a person as having no credits instead of refetching them on every poll.
- **A metadata-backfill failure inside a recommendations compute now counts as an upstream failure**, so a result clustered on genre-less titles can't replace a good stored one.
- **Overlapping refreshes keep the right status:** a finishing refresh clears only its own "refreshing" stamp, not a newer one set by another server process.
- **Two more endpoints answer within a time budget:** followed-people recommendations (15 s, returning what arrived) and Stats' cold genre-name lookup (a short per-call timeout; a failed lookup's fallback is cached for 5 minutes, not 24 hours). Tests pin both under gunicorn's `--timeout`.

### Fixed — account edges (`fix-account-edges`)
- **Accounts without an email can save profile changes**, password changes included. Every save used to fail with "This field may not be blank." Clearing an email now needs the current password, and two accounts without an email never conflict.
- **One implausibly old imported date can't break Stats.** Bulk imports reject timestamps before 1900-01-01, and a row already stored with one falls back to UTC instead of making `/api/stats/` raise `OverflowError` on every request.
- **A response that lands after sign-out is dropped.** The library hooks (watched, watchlist, ratings, lists) and the notifications poll check the session generation, so the next account signed in in that tab never sees the previous account's bell items or library. The notifications error flag resets on logout.
- **The Edit Profile dialog opens with the saved profile every time**, with every password field empty. Typed passwords and unsaved edits used to survive closing and reopening it.
- **"Export All" never saves a partial backup silently.** While part of the library is still loading or failed to load, it says why instead of producing a file, and a failure while building the file shows an error.
- **A forced logout returns you to your page** after signing in again, instead of landing on `/movies`.
- TMDB connect/disconnect errors use the shared error text, so an unreachable server reads "Can't reach the server…".

### Docs
- CLAUDE.md: same-origin dev traffic and `HOST=::`, the proxy cache and `sharedGet`, image-size constants, `TrailerEmbed` and `appended.ts`, `LoadMoreError`, 404-is-settled in the upstream-failures rule, the session-generation guard for new data hooks, library page size, and `CONN_MAX_AGE`.
- `docs/ARCHITECTURE.md`: rationale for each change above. `docs/BUG_BACKLOG.md`: items 17, 18 and 26 marked done.
- New specs: `page-performance`, `tmdb-proxy-cache`, `endpoint-time-budgets`. Updated: `load-states`, `container-deployment`, `recommendation-refresh`, `title-metadata`, `notifications`, `account-security`, `input-validation`, `auth-session`, `data-backup`.

### Tests
- The backend suite grew from 318 to 372 tests: proxy cache (TTL tiers, credential bypass, errors not cached, alias isolation), page size, `CONN_MAX_AGE`, 404 handling at every recommendations/notifications site, backfill health, the own-stamp clear, followed-people and Stats genre budgets, blank-email profiles, the 1900 bound and the Stats overflow guard.
- Jest grew from 224 to 245 tests: `fetchAllPages` past page 1, in-flight request sharing, `TrailerEmbed`, `LoadMoreError`, the infinite-scroll failure loop, `usePaginatedFetch` load-more errors, and stale-session response guards.
- E2E: new `e2e/session-expiry.spec.ts` (forced logout returns to the page); TS and Python detail-page mocks moved to the combined `append_to_response` shape; Python profile tests follow the dialog's reset behavior.

## [0.21.0] - 2026-10-09

Bug-audit release, part 6. A third and fourth audit (2026-10-09) logged backlog items 16–25 in `docs/BUG_BACKLOG.md`. This release implements two OpenSpec changes from them, `fix-ci-lint` (item 16) and `harden-security-3` (item 22, plus two log fixes from item 17), both archived under `openspec/changes/archive/`. Items 17–21 and 23–25 are still open.

### ⚠️ Notes for deploy
- **`EMAIL_BACKEND` is now required when `DEBUG` is off.** Without it the backend refuses to start and names the setting, so a deploy can't silently print live password-reset links to the log. `.env.docker` already sets it. To send no mail, set it explicitly to `django.core.mail.backends.console.EmailBackend`.
- **New migration `0022_watchedentry_metadata_settled`.** It's additive: one boolean column, plus a data step that marks titles the backfill had already found missing on TMDB.
- **A TMDB connection in progress during the deploy fails once.** The user clicks Connect again.
- **Unverified on the dev machine (no Docker):** `nginx -t` on the new `log_format`/`map` lines. `test_nginx_conf.py` checks the config statically. If nginx rejects it, the frontend container won't start and the old image keeps serving.

### Security (`harden-security-3`)
- **Connecting TMDB completes only for the account that started it.** The server remembers the request token it issued to each user and accepts only that token, once, within 60 minutes. Before this, a link like `/tmdb-callback?request_token=<T>&approved=true` for a token the sender had approved in their own TMDB account would connect the victim's account to it, and every later rating would sync to the sender. A refused link says to connect again from your profile. Reconnecting also revokes the previous TMDB session.
- **TMDB credentials never reach the logs.** Log redaction now also strips `session_id` and `request_token` values, which `requests` puts in every HTTP error message. Rating sync logs only the error type. A user who never connected TMDB no longer writes an ERROR traceback on every rating.
- **Imports can't flood TMDB.** A metadata backfill run fetches at most 100 titles, newest watches first. A title TMDB doesn't know is now marked in the database, so other server processes and restarts never refetch it. It used to be held per process, so the same missing titles were fetched again by every worker after every restart. The in-memory failure backoff is capped at 10,000 entries.
- **Reviews (5000 characters) and list descriptions (200) are capped**, on single and bulk writes. They had no limit, so one account could store multi-megabyte values that every load of its ratings or lists pulled into a server worker. Text already stored above the caps still loads. The rating dialog shows a character count.
- **Repeated failed logins for one username are limited.** After 20 failures within an hour, from any number of IPs, sign-in for that username returns `429` until the hour passes, whether or not the password is right. This is on top of the per-IP limit. Password reset still works.
- **Password-reset email is sent in the background**, so the response time no longer shows whether an email is registered. The remaining trade-offs are documented in `docs/ARCHITECTURE.md`.
- **Profile photos are re-encoded on upload.** Location, camera serial and other embedded details are removed, the photo stays upright, and a truncated image is rejected.
- **The nginx access log never records password-reset links or TMDB callback tokens**, in either the request line or the referer. The reset page's own API call carries the reset link as its referer.
- **Oversized backups are refused before unpacking.** The importer rejects files over 50 MB, or ZIPs whose entries would expand past 50 MB each or 200 MB in total, so a crafted ZIP can't freeze the tab.

### Fixed
- `main`'s CI was failing at lint: a test's `"javascript:alert(1)"` input tripped `no-script-url`, so Jest and the build never ran in CI (`fix-ci-lint`). The rule stays on for app code.

### Docs
- `docs/BUG_BACKLOG.md`: items 16–25 from the third and fourth audits. The fourth round added cross-cutting passes (sibling hunt, cross-feature flows, adversarial security, spec conformance) and the first live Playwright run of the app.
- `docs/ARCHITECTURE.md`: rationale for each security change above, and the trade-offs accepted with them.
- CLAUDE.md: `TRUSTED_PROXY_COUNT`'s settings default is 0 (compose sets 1), and the new log, backfill, avatar and nginx conventions.

### Tests
- The backend suite grew from 270 to 318 tests. New cases cover TMDB connect binding, replay, expiry and revocation, credential redaction, rating-sync logging, the backfill cap and the persisted settled state (including the migration's data step), length caps, the per-username login limit, background reset mail, email fail-closed, avatar EXIF and orientation, and nginx log redaction.
- Jest grew from 220 to 224 tests (backup size guard, read against the installed JSZip).

## [0.20.0] - 2026-10-08

Bug-audit release, part 5. Implements the five OpenSpec changes from the second audit (`docs/BUG_BACKLOG.md` items 11–15): `fix-session-sync`, `honest-tests`, `surface-failures-2`, `harden-backend-2` and `harden-deploy-2`, all archived under `openspec/changes/archive/`. Every backlog item is now closed.

### ⚠️ Notes for deploy
- **Docker: the database password moves to its own file.** Before the next `docker compose up`: `cp .env.db.example .env.db`, set `POSTGRES_PASSWORD` to the value currently in `.env.docker` (keep it the same, since the existing `pgdata` volume was initialized with it), then delete both `POSTGRES_PASSWORD` and `DB_PASSWORD` from `.env.docker`. Without `.env.db`, compose refuses to start and names the file. See README → Docker Setup → "Upgrading an existing deployment".
- **New migration `0021_userrecommendationcache_refreshing_since`.** It's additive (one nullable column).
- **Frontend dependencies changed:** run `npm ci`. axios 1.7.2 → 1.20.0, react-router-dom 6.24.1 → 6.30.6. `json2csv`, `file-saver`, `@types/file-saver` and `@testing-library/user-event` were removed, and `concurrently` and `@testing-library/*` moved to `devDependencies`.
- **Node 22** is now declared (`.nvmrc`, `engines`). A newer Node only warns.
- `TRUSTED_PROXY_COUNT` is now set from the environment in compose (default 1). Behind an extra proxy or TLS terminator, set it in the shell or the root `.env`.
- The Docker checks for this release (`nginx -t`, the cache/404 curls, `docker compose config`) were waived on the dev machine (no Docker there). `test_nginx_conf.py` checks the config statically; verify the rest on first deploy.
- Two react-router advisories are fixed only in v7 and don't apply to how the app uses the router. They wait for a v7 upgrade (see `docs/BUG_BACKLOG.md`, item 14).

### Fixed — sessions across tabs (`fix-session-sync`)
- Each tab is bound to the account it shows. Signing out in another tab signs this one out, signing in as a different account in another tab reloads this one, and a profile update in another tab is adopted. Until the other tab's change arrives, the API client refuses to send a request with another account's token. Writes used to land in the wrong account.
- Token refresh and logout have their own `token_refresh` throttle (60/min per IP) instead of the shared `anon: 300/day` bucket. About 12 users behind one NAT could exhaust that and get logged out.
- Only a rejected refresh (`400`/`401`) ends the session. A `429`, `5xx`, timeout or network error fails the request and keeps you signed in.
- A password rehash during a profile edit now reissues this session's tokens, so saving your profile can't sign you out.

### Fixed — failures shown as failures (`surface-failures-2`)
- Following, the Calendar and the "from people you follow" recommendations show an error with Retry when they fail to load, instead of an empty state. The profile dialog shows an "unknown" TMDB state instead of offering Connect when the status check fails.
- The Calendar and the hero banner ignore responses for a filter or media type you've already left.
- Register and the create/edit list dialogs submit once, even on a double-click.
- Error messages never show an HTML error page or a raw network error. A network failure says "Can't reach the server. Check your connection and try again."
- The sidebar avatar is a real "Edit profile" button, and Sign Out is labelled. List cards, Search results and Recommendations/Following cards open from the keyboard (poster links).
- Lists show their creation date as your local day, and Stats' recently-watched dates use `dd-mm-yyyy`.
- Calendar `.ics` export is standards-compliant (`DTSTAMP`, escaped titles, folded long lines).
- Home and Anime infinite scroll stop at TMDB's 500-page limit instead of erroring.
- The search term and tab are in the URL (`/search?q=…&tab=…`), so reload, a shared link or a sign-in round trip shows the same results.

### Fixed — backend hardening (`harden-backend-2`)
- Time-zone values that are tzdata directory names (`America`, `Etc`, `America/Argentina`) fall back to UTC instead of causing a 500 on Stats, notifications, mark-watched and watched imports.
- Recommendation refreshes no longer write to the database from worker threads (each opened and leaked its own connection), and the refresh thread closes its connection when it ends.
- A refresh during a TMDB outage keeps the previous recommendations instead of replacing them with empty ones for 12 hours.
- The recommendations "updating" status is right whichever server process answers. It used to say "ready" while another worker was still refreshing. A refresh killed mid-run stops counting after 10 minutes.
- A notifications poll fetches at most 40 uncached people within 15 seconds and caches each as it arrives. Hundreds of follows used to run past gunicorn's 30s timeout on every poll, so the worker was killed and nothing was ever cached. Large follow lists are now covered over consecutive polls.
- Avatars get a new file name per upload, so a new photo shows at once instead of the cached old one. The old file is deleted only after the new one is saved, so a failed replace keeps your photo. Deleting your account deletes the photo too.
- Disconnecting TMDB, or deleting your account while connected, revokes the session on TMDB's side (best-effort, never blocking).

### Fixed — deploy and dependencies (`harden-deploy-2`)
- A redeploy never leaves an open tab on a blank page: `index.html` is sent with `Cache-Control: no-cache`, and a missing old chunk is a 404 instead of `index.html` served as JavaScript. No security header was lost.
- The database container receives only its password, not the app's secret key, TMDB key or mail credentials. The password is defined once, in `.env.db`.
- Both `.dockerignore` files exclude every env file and editing copy (`.env.*`, `*.env.bak`) except the committed examples.
- CI installs a pinned ruff (0.15.16) and builds the same CSP-safe bundle the image ships (`INLINE_RUNTIME_CHUNK=false`).

### Security
- **TMDB proxy calls carry the user's token**, so its rate limit applies per user, not per shared IP. A `401` on this public data is retried once without the token and never ends the session.
- **Detail and person pages accept only a numeric id.** A crafted URL like `/movie/..%2F..%2Fwatchlist` used to make the TMDB proxy path request `/api/watchlist` instead. It now shows "Page not found" and fetches nothing.
- **Exported CSVs can't run as spreadsheet formulas.** Cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading `'`, and the app's importers remove it again, so backups round-trip exactly and older backups import unchanged.
- **A TMDB person homepage becomes a link only for `http`/`https` addresses.** A `javascript:` value is shown as text.

### Tests (`honest-tests` and the changes above)
- Tests that couldn't fail were fixed: `if locator.count() > 0:` guards, "network error" tests that only checked the page body, sleeps before asserting absence, and bare-array list mocks (Python mocks now reject them like the TS fixtures).
- E2E mock records match the API's serializers, and `test_e2e_mock_shapes.py` pins them so they can't drift.
- New coverage includes tab sync, the token-refresh throttle, load failures, double-submit, search URLs, invalid route ids, untrusted links, the nginx config, CSV neutralization, the TMDB client's token handling and every backend fix above. Each new test was shown to fail against a temporary break of the behavior it covers.
- Found while testing: the refresh-status stamp wasn't cleared when a short refresh started and finished in the same clock tick (Windows), which left the status "updating" for up to 10 minutes. Fixed.

## [0.19.0] - 2026-10-07

Bug-audit release, part 4. Implements the remaining six OpenSpec changes from `docs/BUG_BACKLOG.md`: `user-local-dates`, `a11y-routing`, `harden-docker`, `fix-nav-polish`, `harden-logging` and `fix-password-revoke-race`, all archived under `openspec/changes/archive/`. This closes items 0–10 of the first audit. A second full audit, run after these changes, logged items 11–15 in the backlog; none of them are fixed in this release.

### ⚠️ Notes for deploy
- **Every user is signed out once.** Tokens are now bound to the password (see Security), and tokens issued before this release carry no password claim, so they're rejected at their next use.
- **Rotate the TMDB API key if old production logs were ever shared.** Before this release, urllib3's retry warnings wrote the full TMDB URL, `api_key` included, to stderr (`docker logs`) unredacted.
- **Docker: one-time media-volume ownership fix.** The backend container now runs as an unprivileged `app` user (uid 10001), and the existing `media_data` volume was created by the old root container. Follow README → Docker Setup → "Upgrading an existing deployment" before the first `docker compose up --build`.
- **Docker: the backend now uses only the migrations baked into the image** (no host bind mount, and `migrate --noinput` instead of `--run-syncdb`). Rebuild both images.
- **New migration `0020_watchedentry_watched_tz`.** It's additive: existing entries get a blank time zone and keep displaying in the viewing device's zone.
- `tzdata` is now a direct backend dependency (`requirements.txt` + `constraints.txt`).
- The Docker checks for this release (image build, container uid, nginx header emission, media chown) were waived on the dev machine (no Docker there). Verify them on first deploy.

### Fixed — dates follow the user's day (`user-local-dates`)
- "Today" uses the requesting device's time zone, sent as an `X-Timezone` header on every authenticated request. A missing or unknown zone falls back to UTC and never errors.
- Each watched entry stores the time zone it was logged in (`watched_tz`). The Watched page date, the Stats heatmap, the monthly chart and "recently watched" use it, so a watch never moves to a different day on another device.
- The Watched page shows a short zone label (e.g. `07-10-2026 · IST`) when a watch was logged in a zone whose offset differs from this device's.
- The Calendar's 7-day window, and the notification window and its unread rule, use the device's local day (they used the UTC day).
- Watched CSV export and backups carry a `watched_tz` column. Older backups without it still import.

### Fixed — accessibility and routing (`a11y-routing`)
- Every card that opens a detail or person page is a real link: Tab, Enter, and middle-click or Ctrl/Cmd+click to open a new tab. This covers detail-page Recommendations/Similar, cast cards, person credit tabs, Home's Recently Watched, Calendar, `PersonCard` and `LibraryItemCard`. Cards with their own buttons keep them as separate controls.
- A visible focus outline in both themes.
- The TV detail page's episode-progress icon buttons have accessible names.
- Unknown URLs show a "Page not found" page instead of silently redirecting to Movies.
- A signed-in user who opens `/login`, `/register` or `/forgot-password` is sent on to where they were headed, without the login form flashing. Password-reset links still work while signed in.

### Fixed — navigation (`fix-nav-polish`)
- The notification popup opens fully on-screen at every breakpoint. It used to open 85–290px off the left edge. In the 64px sidebar rail, the bell itself used to be clipped off-screen; the rail footer is now a 2-column icon grid that takes no extra height.
- Phones get a Filters button in the bottom nav on Movies, TV and Anime. Below 768px there was no way to open the browse filters at all.
- CINE DB app icons (a gold "C" monogram, from `public/icon.svg`) replace the React-logo favicon and install icons.

### Security
- **Password changes end other sessions immediately and reliably** (`fix-password-revoke-race`). Tokens carry a password-bound claim (simplejwt `CHECK_REVOKE_TOKEN`), and the token-refresh endpoint now checks it too. A refresh that was in flight on another device during a password change used to mint a token that survived revocation and kept rotating. Other devices' access tokens now stop at once instead of lasting up to 60 minutes.
- **The TMDB API key no longer reaches logs** (`harden-logging`). The redacting log handler moved from the app's logger to the root logger, so Django, urllib3 and every other library is redacted.
- **Production 500s are logged with a traceback.** With `DEBUG` off they used to log nothing at all. Routine 4xx responses stay out of the log.
- **Docker hardening** (`harden-docker`):
  - the backend runs as non-root, and `media/` is excluded from the build context
  - nginx sends a Content-Security-Policy matching exactly what the app loads, HSTS when the request arrived over HTTPS, and `X-XSS-Protection: 0`
  - the React build stops inlining its runtime chunk, so `script-src 'self'` needs no inline exception
  - with `DEBUG` off, the API renders JSON only, and `STATIC_ROOT` is set

### Changed
- Removed the unused `web-vitals` dependency.
- `.gitignore` ignores every `.env.*` file except the committed `.env.example` templates.
- `NotificationBell` takes its popup placement from its host. The sidebar footer's layout moved from inline styles into `App.css` classes.

### Docs
- `docs/BUG_BACKLOG.md`:
  - items 0–10 are done
  - the migration-0018 item was closed as won't-fix
  - the second audit is logged as items 11–15 (`fix-session-sync`, `harden-backend-2`, `surface-failures-2`, `harden-deploy-2`, `honest-tests`), plus 4 rounds of follow-up hunts and a longer "verified fine" list
- `CLAUDE.md` and `docs/ARCHITECTURE.md` updated: per-host popup placement and the rail icon grid, password-bound tokens, root-logger redaction, local dates, `CardLink`, and the Docker runtime rules.

### Tests
- Django pytest 226. New: local dates, logging redaction, password-bound tokens, production rendering.
- Jest 157 in 22 suites. New: `CardLink`, `formatDate`, `postLoginPath`.
- pytest-playwright 176. New: a11y/routing, local dates.
- Playwright TS 38 per project (chromium + mobile-chrome). New: the notification popup stays inside the viewport and anchored on scroll at 7 viewport/page combinations; the phone Filters button; the bottom nav fits at 320px.
- New capability specs in `openspec/specs/`: `local-dates`, `accessibility`, `routing` and `container-deployment`. `data-backup`, `notifications`, `browse-filters`, `app-identity`, `api-hardening`, `service-health` and `auth-session` gained or changed requirements.

## [0.18.0] - 2026-10-07

Bug-audit release, part 3. Implements five OpenSpec changes from `docs/BUG_BACKLOG.md` (`fix-browse-filters`, `fix-data-correctness`, `ci-coverage`, `fix-dependency-drift`, `frontend-polish`; archived under `openspec/changes/archive/`). Findings left over, plus 4 found while verifying this release, stay in the backlog (items 5, 7d, 7e, 8).

### ⚠️ Notes for deploy
- **Django 5.2 LTS.** `requirements.txt` used to say `django<5.0` while dev and tests ran 5.2. Every backend dependency is now pinned, with a generated `backend/constraints.txt` for transitive ones; install with `pip install -r backend/requirements.txt -c backend/constraints.txt`.
- **Rebuild the Docker images.** The backend image is now `python:3.12-slim` and installs with the constraints file; the frontend build image moves from `node:18-alpine` (end of life) to `node:22-alpine`. The image build and compose healthcheck haven't been run on this release yet (no Docker on the dev machine); the same pinned set passed the full backend suite in a fresh Python 3.12 venv. Run `docker compose build --no-cache && docker compose up` and check `python -m django --version` reports 5.2 on first deploy.
- No new migrations.
- The TMDB proxy now always uses the server's API key; a client-supplied `api_key` query parameter is dropped.

### Fixed — browse filters and navigation
- Genre chips follow the media type: TV and Anime-TV show TV genres ("Action & Adventure", "Sci-Fi & Fantasy"), movie pages show movie genres. Picks reset when the media type changes, so a movie-only genre id is never sent to TV discover.
- Picking a genre always applies: it switches the grid to discover, since category endpoints ignore `with_genres`.
- "Filters active" counts only real filters; `includeAdult: false` and the default sort no longer do, so category buttons keep working after Apply/Reset.
- Applied filters belong to one media type and reset when moving between Movies, TV and the Anime tabs (a hidden runtime filter no longer carries over to TV). Movie-only sorts map to their TV equivalent or are dropped.
- Anime "Airing Today" shows only anime with an episode airing today.
- Browser Back / swipe-back from a detail page restores the browse page's category, Anime tab, loaded pages and scroll, like the in-app Back button.
- Search tabs each keep their own scroll position.
- A For You snapshot taken mid-computation no longer stops polling for 5 minutes.
- The login redirect keeps the original query string and hash.
- List detail pages keep search/sort/type filter per list; Watched pagination steps back when the current page empties; library search trims the query; Home's Recently Watched shows the newest title first.

### Fixed — data correctness (backend)
- New-release notifications cover every followed person, not just the 10 most recent. Each person's TMDB credits are cached for 6 hours; a failed fetch is never cached.
- A failed TMDB call never overwrites cached title data with empty genres/cast; the existing row is kept, or nothing is stored so the next run retries.
- Watched titles get genres, language and release year filled in regardless of library size (Stats' Top Genres and Rating by Genre used to stay empty below 3 watched titles). One bounded background backfill per user (new `metadata_backfill.py`) replaces a fresh 20-worker pool per `/stats` request; unknown titles aren't retried, failed ones back off for an hour.
- Mark-as-watched stores original language and release year (the endpoint accepted and dropped them; the dialog now sends them).
- Editing a rating syncs to a connected TMDB account; re-rating updates `rated_at`.
- Recommendation section keys are unique (media type in "because you watched" keys, person ids for actor/followed sections, same-label clusters merged).
- List items come back newest-first with an id tiebreaker; the TMDB proxy keeps repeated query parameters.

### Fixed — frontend polish
- Stats in light mode: labels, heatmap month/legend labels, empty heatmap cells, chart and heatmap tooltips and poster captions use theme tokens. Light mode used to draw them near-white on cream (the heatmap was invisible). Dark mode is unchanged apart from a slightly bluer tooltip background.
- For You: a failed load shows the shared error with a Retry that refetches in place, instead of reloading the browser tab.
- Installed-app name and page description say "CINE DB" (they said "React App" / "Web site created using create-react-app"); `theme-color` matches the dark background.
- `FilterPanel` drawer and `NotificationBell` popup no longer use a bare fixed width; Add to List inputs have `id`/`name`/`autoComplete="off"`.
- Dev only: `usePaginatedFetch` no longer fetches every first load and Back-restore twice under StrictMode.

### Changed
- One `ratingColor()` / `avatarColor()` in `src/utils/colors.ts` replaces 5 and 2 copies; remaining hardcoded green/gold hex values use `WATCHED_GREEN` / `RATING_GOLD`; new `RATING_WARN`, `RATING_BAD`, `STILL_URL`, `LOGO_URL` constants.
- All 7 explicit `any`s in `src/` replaced by real types (`TMDBTVDetail.created_by`, `TMDBMovieDetailResponse` for the raw detail fetch; `RegisterPage` catches `unknown`).
- Removed CRA leftovers: `src/logo.svg`, `src/reportWebVitals.ts` and the template comments in `public/index.html`.
- Stale Express references removed from `docs/ARCHITECTURE.md` and the e2e conftest.

### CI and tests
- CI runs on Node 22 / Python 3.12 and now also checks `tsc` (app + e2e specs), `eslint --max-warnings=0` and `makemigrations --check`. The TypeScript Playwright suite runs in a new `e2e-ts` job (chromium + mobile-chrome); the dead `TMDB_API_KEY` is gone from the frontend build env.
- Both e2e suites register a strict catch-all first: an unmocked app API call fails the test with its URL. List mocks use the real paginated shape.
- Stale TS specs fixed (`auth.spec.ts` password label, `movies.spec.ts` mobile search box).
- A backend test fails if the installed Django's major.minor doesn't match the pin.
- Tests: Django pytest 197 (new: lists, followed people, episode progress, profile, recommendation endpoints, metadata backfill, data correctness, dependency versions). Jest 123 in 19 suites (new: browse filters, browser-Back restore, color helpers, `FollowedPeopleProvider`, `useEpisodeProgress`). pytest-playwright 166 (browser-Back restore, For You retry). Playwright TS 27 per project.
- 11 new capability specs in `openspec/specs/` (`browse-filters`, `view-state-restore`, `library-filters`, `title-metadata`, `ratings`, `recommendation-sections`, `user-lists`, `ci-pipeline`, `e2e-fixtures`, `app-identity`, `theme-readability`); `login-page`, `notifications`, `api-hardening` and `load-states` gained requirements.

## [0.17.0] - 2026-10-06

Bug-audit release, part 2. Implements three OpenSpec changes from `docs/BUG_BACKLOG.md` (`harden-input-validation`, `fix-backup-roundtrip`, `surface-failures`; archived under `openspec/changes/archive/`).

### ⚠️ Notes for deploy
- **Migration `0019_bulk_import_timestamps`:** `added_at` / `watched_at` / `rated_at` move from `auto_now_add` to `default=timezone.now`, so bulk imports can keep original timestamps. Single-item creates behave as before.
- **Watchlist and rating `PATCH` can no longer change `mediaId`/`mediaType`** (now a `400`). The frontend never sent these.

### Security / input validation
- Malformed input gets a `400` with a field message, never a `500`, and is never stored in a form that breaks later reads.
  - `NaN`/`Infinity` rejected for every float input. A stored `NaN` used to make every later GET of that account's watchlist/watched/ratings/lists/stats return `500`.
  - String inputs limited to their column length; ids must be positive and fit Postgres `integer`; `mediaType` is `movie`/`tv` only; `releaseYear`, `runtimeMinutes`, episode `season`/`episode` bounded.
  - Endpoints that read the body directly (bulk watched, follow, episode progress, login, delete account, password reset ×2, TMDB session) return `400` on a JSON array body or wrong field types.
  - Ratings must be a multiple of 0.5 (TMDB rejects anything else).
- Avatar: decompression-bomb images and any other decoder failure get a `400` ("File is not a valid image.").
- Profile username follows the registration character rules; two concurrent renames to the same name return `400` instead of an IntegrityError `500`.

### Fixed — backup and import
- **Backup format v2:** the ZIP gains `manifest.json` (lists with names, descriptions and empty lists) and `ratings.csv`; `watched.csv` gains `runtime_minutes` and `platform`. v1 backups still import unchanged.
- Restore keeps original `watched_at`/`added_at`/`rated_at`, runtime, platform, ratings with reviews, and list names/descriptions. Existing entries are never overwritten, and re-running an import creates no duplicates.
- Every import write is awaited; each section reports what it actually added, skipped and failed, and one failed section no longer stops the others.
- New `POST /api/watchlist/bulk/` and `POST /api/ratings/bulk/`; `POST /api/watched/bulk/` accepts per-entry type, timestamp, runtime and platform. All create-only and all-or-nothing per request; the client sends at most 500 entries per request.
- One RFC 4180 CSV parser for every import (quoted commas/quotes/newlines, CRLF, BOM, `,`/`;`/tab delimiters). Single-file imports honor a `type`/`media_type` column and let you re-select the same file.
- Paginated watched/watchlist/ratings/followed-people/lists endpoints add an `id` tiebreaker, so bulk-imported rows with identical timestamps no longer page as duplicates or get skipped.

### Fixed — failures shown as empty or success (frontend)
- Every load now ends as loading, error with Retry, empty, or content:
  - A failed watchlist/watched/ratings/lists load shows an error with Retry instead of "your watchlist is empty". Library pages show a skeleton on the first frame instead of the empty-state call to action.
  - A failed Stats request shows an error, not "Start watching…".
  - Movie/TV detail pages only fail when the main details request fails; a failed reviews/similar/providers/credits/images call just empties that section. Unknown ids show "not found". Retry refetches in place instead of reloading the browser.
  - Person page: unknown id shows "not found" instead of a blank page; switching people never shows the previous person; a title the person has several roles in appears once.
  - Browse/search grids clear the previous category's results, show an error with Retry when the first page fails, and drop "load more" responses from an earlier query.
  - Episode guide no longer gets stuck on its skeleton when switching back to a loaded season; episode progress resets when the show changes.
- Writes report their real outcome:
  - "Marked as watched/unwatched", clear watchlist, clear/delete list, remove from list, follow/unfollow and episode-progress updates show success only after the server confirms, and an error otherwise.
  - The rating dialog stays open with the stars and review text when a save fails.
  - A double-click on any watchlist/watched/follow/list toggle sends one request and shows one message.
- Notifications: one poller for the whole app (the sidebar and bottom-nav badges always agree), and items that were unread when you open the dropdown stay bold until you close it.
- The profile dialog's Danger Zone password and new-password fields are cleared when it closes and after a failed account deletion.

### Added
- **Remove rating** button in the rating dialog for titles you've rated.
- 5 new OpenSpec capability specs in `openspec/specs/`: `input-validation`, `data-backup`, `load-states`, `write-feedback`, `notifications`; `account-security` and `avatar-upload` gained requirements.
- Tests: Django pytest now 151 (new: input validation, bulk import). Jest now 93 in 14 suites (new: bulk-import client, backup/CSV round-trip, in-flight dedupe, library-hook load/error states, `usePaginatedFetch`). pytest-playwright now 158 (stats error + Retry).

### Changed
- Followed people and notifications state moved into app-wide providers (`FollowedPeopleProvider`, `NotificationsProvider`); a grid of person cards makes one request instead of one per card.
- `useToast` is memoized and collapses identical messages.

## [0.16.0] - 2026-10-05

Bug-audit release. Implements four OpenSpec changes (`harden-security-p0`, `fix-ops-reliability`, `fix-session-lifecycle`, `fix-session-followups`; archived under `openspec/changes/archive/`). Remaining audit findings are tracked in the new `docs/BUG_BACKLOG.md`.

### ⚠️ Breaking (deploy config)
- **Production settings fail closed.** `DEBUG` now defaults to **off** when unset (was on). With it off, the backend refuses to start on an empty or wildcard `ALLOWED_HOSTS`, or on the built-in dev `SECRET_KEY`.
  - Any `.env.docker` with `ALLOWED_HOSTS=*` must list real hosts, e.g. `ALLOWED_HOSTS=localhost,<host-lan-ip>`. Keep `localhost`: the compose healthcheck calls it.
  - `npm run dev` (`start.py`) and pytest (`backend/pytest_dev_env.py`) turn `DEBUG` on themselves. For hand-run `manage.py` commands, set `DEBUG=True` in `backend/.env`.

### Security
- **TMDB API key leak:** TMDB-auth endpoints echoed upstream exception text, which included the request URL with `?api_key=`. They now return a generic 502. Server logs redact the key (`userdata/logging.py` `RedactingFormatter`). `redirect_to` is URL-encoded instead of interpolated raw.
- **Stored XSS via avatar upload:** the stored extension came from the client filename, so a PNG/HTML polyglot named `x.html` was served as `text/html` from the app's own origin. The extension now comes from the decoded image format (JPEG/PNG/WebP only). Migration `0018` renames or removes legacy avatars with unsafe extensions.
- **Account takeover:** changing the account email now requires the current password, is rejected when another account already uses that email (case-insensitive), and notifies the old address. Previously a stolen access token → email change → password reset was a full takeover.
- **Sessions revoked on password change/reset:** both now revoke every outstanding refresh token for the account. A profile password change returns a fresh token pair so the current session stays signed in.
- **Server-side logout:** new `POST /api/auth/logout/` blacklists the session's refresh token. The client calls it best-effort on logout.
- **Password reset links** now expire after 1 hour, matching what the email says (Django's default was 3 days).
- **Rate-limit bypass:**
  - Client identity uses a configured trusted-proxy count (`TRUSTED_PROXY_COUNT`; compose sets 1 for nginx), so a spoofed `X-Forwarded-For` no longer mints a fresh bucket.
  - Counters live in a shared `DatabaseCache` instead of per-worker LocMem, which had tripled every limit. The cache is sized to 50k entries; the default 300 culled live counters.

### Fixed
- **Forced logout ~2 hours into every session:** the client never stored the rotated refresh token, so the second refresh always sent a blacklisted one. Rotated tokens are now persisted.
- **Concurrent 401s:**
  - A late 401 for a request sent with an already-replaced access token is replayed with the current token instead of triggering a second refresh.
  - Two tabs refreshing at once no longer log each other out: refreshes are serialized with `navigator.locks`, and a tab that loses the race waits up to 1.5s for the other tab's rotation to reach it.
  - A refresh that completes after logout no longer signs the user back in.
- **Previous user's data leaking in a shared tab:** logout left the previous account's data in the tab for the next user. One teardown (`clearSession()`) now clears tokens, cached user, all `sessionStorage` caches and recent searches, and keeps theme/sidebar prefs. Recommendations/Search unmount saves go through `saveSessionCache()`, so they can't write data back after logout.
- **Duplicate writes on 500:** the automatic retry-on-500 re-sent POSTs (e.g. duplicate lists). It now applies to `GET`/`HEAD`/`OPTIONS` only.
- **Docker backend marked unhealthy after ~50 minutes:** the health endpoint was subject to the anonymous throttle (300/day) while compose polls it every 10s. It is now unthrottled.
- **Docker entrypoint could hang before starting gunicorn:** its `compute_recommendations` warm-up had no timeout. Now capped at 30s, like `start.py`.
- **Recommendation refresh storm:**
  - Clearing a 500-item watched history started 500 concurrent refresh threads. Refreshes are now coalesced per user (one running + at most one follow-up), deferred until the transaction commits, and skipped during account deletion.
  - A DB error while loading the user no longer leaves recommendations stuck on "pending" until restart.
- **Slow password change/reset:** revoke-all touches only live, not-yet-blacklisted tokens in two queries. It used to run 2 queries per token ever issued.
- **TMDB proxy could hold a gunicorn worker ~100s** (20s timeout × 5 attempts). The worst case is now ~22s: `timeout=(3.05, 6)`, `Retry(total=2, connect=2, read=1)`. A test enforces it against the now-explicit `gunicorn --timeout 30`.
- `useLibraryFilters` Jest test "filters by type" had been failing since 0.15.8 (no `getType` passed, so the filter was a deliberate no-op), which kept the CI Jest job red.

### Changed
- `djangorestframework-simplejwt>=5.5.0` (records rotated tokens as outstanding, needed for revoke-all) and `pytest>=8.4` (needed by `pytest.ini`'s `-p pytest_dev_env`).
- The TMDB host is configurable via `TMDB_API_HOST` and defaults to `api.tmdb.org` (official alternate host; fewer TLS resets on some networks).
- New `.gitattributes` forces LF for `*.sh`, so `docker-entrypoint.sh` runs when the image is built from a Windows checkout.

### Added
- 6 new OpenSpec capability specs in `openspec/specs/`: `auth-session`, `account-security`, `avatar-upload`, `api-hardening`, `service-health`, `recommendation-refresh`.
- `docs/BUG_BACKLOG.md`: the remaining audit findings, grouped into planned changes.
- Tests: Django pytest now 92 (new: account security, session revocation, settings fail-closed, throttle identity, health, TMDB auth, refresh coalescing). Jest now 52 (new: API client session handling, logout teardown). README test counts, which were stale, are corrected.

## [0.15.8] - 2026-08-26

### Changed
- Extracted the search `Input`/sort `Select`/type-filter `Select`/"Clear filters" `Button` chrome duplicated across all 6 list/browse pages (`WatchlistPage`, `WatchedPage`, `ListDetailPage`, `ListsPage`, `FollowingPage`, `RecommendationsPage`) into a new shared `FilterBar.tsx` component — presentational only, no change to any page's filtering behavior.
- Widened `useLibraryFilters.ts` with optional `getTitle`/`getType` accessor params (dropped its `T extends LibraryItem` generic constraint) and `MediaGrid.tsx` with an optional `colSpan` override — both default to prior behavior, so `WatchlistPage`/`WatchedPage` needed no changes. `ListsPage.tsx` and `FollowingPage.tsx` now run through `useLibraryFilters` instead of hand-rolled `search`/`sortKey` state + sessionStorage effects; `ListDetailPage.tsx` now renders through `MediaGrid` (`colSpan={{ md: 4 }}`, preserving its existing 6-cards-per-tablet-row density) instead of its own `Row`/`Col`. `RecommendationsPage.tsx` stays off both — grouped-sections shape and no sort control, a structural mismatch documented in CLAUDE.md rather than left as an open migration candidate.

### Fixed
- `tmdb_proxy_views.py`'s `tmdb_proxy` view narrowed its bare `except Exception:` to `except (requests.RequestException, ValueError):`, matching the project's stated exception-handling convention and the two failure modes the try block can actually raise (TMDB connection failure, non-JSON response) — a genuinely unexpected exception now surfaces as a 500 instead of a misleading 502. Added `test_tmdb_proxy.py` confirming the clean-502 behavior is unchanged.

## [0.15.7] - 2026-08-26

### Fixed
- Four remaining call sites (`Movie.tsx`, `TVShowCard.tsx`, `RecommendationsPage.tsx`'s `RecCard`, `SearchPage.tsx`'s Movies/TV tabs) were still falling back to a `placehold.co` SVG `<img>` for missing posters instead of the documented `PosterPlaceholder` component — swapped all four to match convention. `HomePage.tsx`'s recently-watched strip also switches its no-poster fallback to `PosterPlaceholder`, and its poster URL now uses a new `POSTER_THUMB_URL` (`w185`) constant instead of an inline hardcoded TMDB URL.
- Failed login no longer clears the username field — only the password is cleared and refocused, so a typo doesn't force retyping both. Error messaging now distinguishes bad credentials (400/401 → "Invalid username or password.") from an unreachable backend (anything else → "Can't reach the server. Check your connection and try again."), previously both cases showed the same message.

### Changed
- `HeroBanner.tsx` now imports `BACKDROP_URL` from `src/constants/ui.ts` instead of redeclaring it locally; `FilterPanel.tsx`'s genre-tag selected border now uses the shared `RATING_GOLD` constant instead of a hardcoded `#f5c518`.
- `LoginPage.tsx`: username/password inputs disable while a login request is in flight, username autofocuses on mount, and the submitted username is trimmed before the request.
- `Movies.tsx`'s results `<main>` gained `aria-label="Movie results"`.

### Added
- 2 new Playwright cases in `e2e/auth.spec.ts` covering the above: username-retained-after-failed-login, and the unreachable-server message path. TS Playwright suite is now 27 tests (was 25).

## [0.15.6] - 2026-08-03

### Fixed
- Entire e2e test suite (TS `@playwright/test` + Python pytest-playwright, ~180 tests) was broken by 0.15.4's Express removal and 0.15.5's notification bell, discovered while scoping new tests for this release: (1) test mocks still targeted `**/api/django/...`, a URL shape that stopped existing once the `/django` path segment was dropped; (2) `NotificationBell`/`useNotifications` now polls a new endpoint on every authenticated page (rendered globally in `Sidebar`/`BottomNav`), which no test mocked, so it fell through to a real 401 and the refresh-interceptor redirected to `/login`, failing almost every authenticated test; (3) separately, 3 TS spec files (`auth.spec.ts`, `movies.spec.ts`, `watchlist.spec.ts`) had a latent, pre-existing bug of their own — exact-match route patterns (`**/api/watchlist/"` etc.) with no trailing `**`, so `fetchAllPages()`'s always-appended `?page=1` never matched. Fixed all three; `mock_base_django_routes` (Python) and each TS file's `beforeEach` now mock `/api/notifications/new-releases/` too.
- `backend/start.py`'s best-effort `compute_recommendations` step (pre-startup cache warm) had no timeout, so a slow/hung TMDB call could block `runserver` from ever starting — `npm run dev`/`npm start` would silently never finish booting Django. Now capped at 30s with a clean skip-and-continue on timeout.
- `tmdb_proxy` (`backend/userdata/tmdb_proxy_views.py`) echoed raw exception text to the caller in its error response — since the view is `AllowAny`, any internet caller could see internal error detail. Now logs the real exception server-side and returns a generic message.

### Security
- Added per-endpoint rate limiting: `TmdbProxyThrottle` (120/min) on the open `AllowAny` TMDB passthrough, `NotificationsThrottle` (30/min) on the followed-people new-releases endpoint, and `UserRateThrottle` (5000/day default) added system-wide — previously only `AnonRateThrottle` existed, so authenticated users were completely unthrottled.
- Narrowed all 22 bare `except Exception:` blocks across the Django backend to specific exception types (`requests.RequestException`, `KeyError`/`TypeError`/`ValueError`, `django.db.Error`, `TMDBProfile.DoesNotExist`), except 4 sites where a genuinely heterogeneous operation mix (TMDB I/O + numpy/sklearn + DB writes in a background/batch context) makes a broad catch the deliberately-correct choice — each of those 4 now has a comment explaining why.

### Added
- `GET /api/health/` — plain `{"status": "ok"}`, no DB/TMDB calls. `docker-compose.yml`'s backend healthcheck switched from a raw TCP socket probe to hitting this endpoint over HTTP.
- `CONTRIBUTING.md` — dev setup pointer, commit-message convention, testing checklist.
- One representative test added per area with no prior coverage: 4 Django pytest cases (`test_notifications.py`), 7 Jest cases (`useLibraryFilters.test.ts`), 1 Playwright case (next-episode season-rollover, `test_detail.py`).

### Changed
- `NotificationBell.tsx`'s dropdown rows are now keyboard-accessible (`role="button"`, `tabIndex`, Enter/Space) — previously an unlabeled `<div onClick>`.
- `useNotifications.ts` surfaces a visible "couldn't check for updates" state after a failed poll instead of failing silently forever, and defensively falls back on a malformed/unexpected response shape instead of crashing `NotificationBell`'s render.
- README: Feature Overview matrix gained a Social row (previously didn't mention notifications at all); Deployment's DEBUG/SECRET_KEY guidance promoted from a sentence to a `> **Warning:**` callout; API Overview table gained the TMDB-proxy and notifications endpoints (33 → 36 documented endpoints).

## [0.15.5] - 2026-08-03

### Added
- In-app notifications for new releases from followed people: new `NotificationCheckpoint` model + `GET /api/notifications/new-releases/` (last-30-days releases from followed people's TMDB credits, unread count computed against the checkpoint's `last_seen_at`) and `POST /api/notifications/mark-seen/`. `NotificationBell.tsx` (bell icon + unread badge + dropdown) wired inline into `Sidebar.tsx`'s existing footer row (no added vertical space — respects the sidebar's documented space budget) and into `BottomNav.tsx`; `useNotifications.ts` polls every 3 minutes while authenticated. Extracted the threaded TMDB `combined_credits` fetch out of `followed_people_recommendations` into a shared `_fetch_followed_people_credits()` helper so the new endpoint reuses it instead of duplicating the thread-pool code.
- Auto-next-episode workflow: `TVShowDetails.tsx`'s episode-progress bookmark gained a "Next Episode →" button that auto-increments season/episode (handling season rollover, hiding at the series finale) instead of requiring the manual +/- stepper edit for the common case. No backend change — reuses the existing `episode-progress/<show_id>/` bookmark endpoint.
- Pagination on `/api/lists/` — matches every other paginated endpoint now (`DefaultPagination` backend, `fetchAllPages` frontend).

### Changed
- De-duplicated `WatchlistPage.tsx`/`WatchedPage.tsx`'s near-identical search/sort/type-filter state, sessionStorage persistence, and poster-grid markup into a shared `useLibraryFilters.ts` hook and `MediaGrid.tsx` component. Each page keeps its own page-specific bits (Watchlist's watched-status filter, Watched's URL-based pagination) layered on top.
- `SearchPage.tsx`'s `usePaginatedSearch` no longer reimplements the page/loadMore/hasMore state machine — it's now a thin adapter over the shared `usePaginatedFetch.ts` (same hook Home/Anime/People already used), which gained an opt-in `restoredState` param so a caller holding its own cache (Search's sessionStorage query cache) can seed items/hasMore directly instead of the hook's default refetch-by-page-count restore path.

### Fixed
- The `usePaginatedSearch` → `usePaginatedFetch` merge above initially introduced an infinite refetch loop: `fetchPage`'s `useCallback` depended on the `fetcher` argument, which is a fresh inline closure on every render of `MoviesTab`/`TVTab`/`PeopleTab` — any render retriggered a "new" `fetchPage` identity, refetching page 1 forever. Fixed by reading `fetcher` through a ref instead of a dependency (`fetchPage`'s deps are back to just `[query, adult]`, matching the pre-merge effect's own dependency list).
- Found via the same verification pass: `usePaginatedFetch.ts` itself had a latent React 18 StrictMode (dev-only) bug affecting all four consumers (Home/Anime/People's refetch-by-page-count restore, and now Search's cache restore) — StrictMode's intentional dev-mode effect double-invoke replays the mount effect with the *same* `fetchPage` reference, but `isRestoringRef.current` had already been flipped to `false` by the first pass's `finally` block, so the replay silently fell through to a fresh page-1 fetch and clobbered a correctly-restored multi-page/scroll state. Guarded by tracking the last-consumed `fetchPage` reference and skipping the replay entirely when it's identical (a real dependency-triggered rerun only ever happens when `fetchPage` actually changes — an identical reference can only mean StrictMode's replay). Dev-only; never affected production builds, but was reproducible under the app's own documented `npm run dev` + Playwright verification method.

## [0.15.4] - 2026-08-03

### Changed
- Removed the Express proxy (`server.js`, `Dockerfile.proxy`) entirely — its two real jobs (hiding the TMDB API key, forwarding `/api/django/*`) now live directly in Django. New `backend/userdata/tmdb_proxy_views.py` (`tmdb_proxy`, mounted at `api/tmdb/<path:tmdb_path>`) is a public (`AllowAny`) passthrough reusing `tmdb_client.py`'s `TMDB_BASE`; `src/api/tmdb.ts` and `src/api/userApi.ts` now point at Django (`:8000`) directly instead of the old `:3001` proxy, and `userApi.ts` drops the `/django` path segment Express used to strip. `nginx.conf` now proxies `/api/` straight to `backend:8000`; `docker-compose.yml` drops the `proxy` service (`frontend` now depends on `backend`); `Dockerfile.frontend`'s `REACT_APP_API_BASE_URL` build arg updated to match. `package.json` drops `express`/`cors`/`csv-writer`/`dotenv`/`body-parser` (all unused once `server.js` is gone) and the `dev`/`start` scripts' `concurrently` calls go from 3 processes to 2.
- The dead `/api/mark-watched` CSV-writer endpoint (`server.js`, superseded by the Postgres-backed watched feature since 0.10.0, zero callers anywhere in `src/`) is gone along with the file — no replacement needed.
- `SkeletonCard.tsx` cards now fade/slide in staggered instead of appearing all at once, and its poster placeholder uses a real `2/3` aspect ratio instead of a fixed 220px block. Extracted the byte-identical loading-skeleton block duplicated across `MovieDetailPage.tsx`/`TVDetailPage.tsx` into a shared `DetailPageSkeleton.tsx` (also fades in); `HeroBanner.tsx`'s and `EpisodeGuide.tsx`'s loading skeletons got the same fade/stagger treatment for consistency.
- Added `predev`/`prestart` npm scripts (`kill-port 3000 8000`) so a stale process left on those ports from a previous run no longer silently blocks the next `npm run dev`.

### Fixed
- LAN access broke as a side effect of the Express removal above: Express always talked to Django via `localhost:8000` internally, so Django's `ALLOWED_HOSTS` check never saw a request's real Host header; with the browser now hitting Django directly, a LAN device (e.g. `<host-lan-ip>:8000`) got a `DisallowedHost` 400 on login. `backend/cinedb/settings.py` now appends `"*"` to `ALLOWED_HOSTS` under `DEBUG`, mirroring the wildcard `CORS_ALLOW_ALL_ORIGINS` already gets in dev.
- The new `tmdb_proxy` view saw sporadic 502s under normal use — a movie/TV detail page fires ~6 concurrent proxy requests, and a bare per-call `requests.get()` (fresh TLS handshake each time, no pooling) occasionally hit a transient connection reset under that burst, unlike the old Express/axios proxy which kept a persistent connection pool. Now uses a shared module-level `requests.Session()` with an `HTTPAdapter`/`Retry` (2 retries, 0.3s backoff) mounted on it, and the timeout raised from 10s to 20s.

## [0.15.3] - 2026-07-14

### Changed
- Dropped `UserAttributeSimilarityValidator` from `AUTH_PASSWORD_VALIDATORS` (`backend/cinedb/settings.py`) — users can now register/reset to a password that resembles their username or email. `MinimumLengthValidator`, `CommonPasswordValidator`, and `NumericPasswordValidator` still apply. `RegisterSerializer.validate()` (`backend/userdata/serializers.py`) simplified back to a field-level `validate_password` hook now that no validator in the active set needs a `user=` instance to compare against.

### Fixed
- `LoginPage.tsx`'s catch block showed "Invalid username or password" for every login failure, including a 429 from `LoginThrottle` (10 attempts/min per IP) — so a user testing several credential combos in quick succession would see every subsequent attempt reported as wrong, even a correct one, once throttled. Now checks the response status and shows a distinct "Too many login attempts" message for 429.

## [0.15.2] - 2026-07-14

### Changed
- README overhauled for portfolio readiness (external review, cross-checked against the repo before acting — the review's ".env.example missing" and "link Swagger" suggestions were already-false/not-applicable and skipped): added a Table of Contents, a `## Highlights` section with real repo-derived numbers (33 API endpoints, 234 tests), a `## Feature Overview` quick-matrix ahead of the detailed feature list, per-theme screenshot captions, a Mermaid request-flow diagram in Architecture Overview, and a `## Deployment` blurb. The ~55-bullet "Key design decisions" list moved out of `README.md` into a new `docs/ARCHITECTURE.md`, linked from the Architecture Overview section instead of inlined.

## [0.15.1] - 2026-07-14

### Fixed
- README's Stats screenshot showed the app's empty state ("Start watching movies and TV shows...") because the throwaway demo account used to capture it had no watch history — regenerated after seeding 6 well-known titles via the `/watched/` API first, so the dashboard, genre charts, and Home page's "Recently Watched" strip all show real data.
- README's Calendar screenshot occasionally showed blank/skeleton poster cards: the capture script's image-load wait only checked `<img>` completeness, but `SkeletonCard`'s antd `Skeleton`/`Skeleton.Image` placeholders don't render real `<img>` tags at all while `CalendarPage`'s own data fetch is still in flight, so the wait passed before any poster existed to load. Also hit the live "next 7 days" TMDB fetch occasionally coming back empty under the capture script's request burst even moments after the same account got a full list — now retries a few times before accepting an empty result.

## [0.15.0] - 2026-07-14

### Added
- README's `## Screenshots` section replaced its `*Coming soon*` placeholder table with 9 real captures under `docs/screenshots/`: Home/Movie Detail/Stats/Calendar in both dark and light theme, plus one phone-width shot showing `BottomNav`.

## [0.14.0] - 2026-07-13

### Changed
- `LoginPage.tsx`'s invalid-credentials error moved from a `Tooltip` pinned open over the Sign In button to an antd `message.error` toast via `App.useApp()`, matching `RegisterPage.tsx`'s existing error pattern — the two auth pages had drifted onto different conventions for the same kind of feedback.

### Fixed
- E2E CI job (`e2e-python`) could hang for GitHub Actions' full 6h default job timeout instead of failing cleanly: pytest-timeout's default `signal` method can't interrupt a hung Playwright call blocked in a background thread (its own asyncio subprocess reaper), so a stuck test just sat there forever once the alarm fired. `e2e/python/pytest.ini` now sets `timeout_method = thread` (Playwright's own recommendation), and `.github/workflows/ci.yml` caps the job at `timeout-minutes: 15` as a backstop.
- Widespread E2E test bug: most `page.route()` overrides for `/api/django/(watchlist|watched|ratings|lists)/` across the suite used an exact path with no trailing wildcard, so they never matched — `fetchAllPages()` (`src/utils/fetchAllPages.ts`) always appends `?page=1`, even to the first request. Tests asserting an empty list passed by accident; tests asserting real content silently got the fixture's empty-list fallback instead. Added the missing `**` across `test_detail.py`, `test_lists.py`, `test_watchlist.py`, `test_profile.py`, `test_watched.py`, and `test_ratings.py`.
- Several tests stacked two `page.route()` calls on the same pattern to model different requests (e.g. GET the list vs. POST to create) — Playwright checks routes last-registered-first, so the second call silently shadowed the first for *every* request on that path, including the initial GET, which then got a single object back where the app expected an array. This stalled the page past the test timeout and, combined with the `thread`-mode fix above, was killing the whole run rather than just the one test. Fixed in `test_detail.py` (watchlist/watched toggles) and `test_ratings.py` (rating-save) by branching on `r.request.method` inside one handler instead, matching `test_lists.py`'s existing pattern.
- `test_movie_detail_watched_toggle` (`test_detail.py`) asserted an instant success toast after clicking "Mark as watched," but that action opens `MarkWatchedModal` first — only unmarking is a direct instant toggle. Test now waits for the modal and clicks "Mark Watched" before asserting the toast.
- `test_clear_all_network_error_shows_error_toast` (`test_watched.py`) mocked its 500 response with a `"detail"` field, which `getApiError()` (`src/utils/apiError.ts`) prefers over the component's own fallback message — so the test was asserting text that could never actually appear. Mock body no longer includes `detail`, so the fallback path the test is meant to exercise actually runs.
- `test_remove_cancelled_keeps_item` (`test_watchlist.py`) could hang indefinitely: a leftover `Tooltip` ("Remove", from the icon button underneath) stayed visually overlapping the Popconfirm's Cancel button, and Playwright's synthetic click doesn't fire the hover-exit that would normally dismiss it — so the click retried against an intercepted target forever. `force=True` on that click, since the target itself is unambiguous.
- `test_tv_detail_episode_guide_shows_pilot` (`test_detail.py`) asserted "Pilot" was visible immediately on page load, but the episode guide is collapsed by default (documented behavior, `features.txt`) — antd doesn't render a collapsed panel's children at all, so the episode list never mounted until expanded. Test now expands the panel first.

## [0.13.0] - 2026-07-11

### Added
- Light mode is now a fully custom "warm paper" theme instead of stock antd gray — matches the level of design care dark mode ("cinema-dark") already had. `antdTheme.ts`'s `lightThemeConfig` gained the full token set dark mode already defined (`colorText`, `colorTextSecondary`, `colorBorder`, `colorBorderSecondary`, `colorBgElevated`) plus matching `Table`/`Drawer` component overrides, previously entirely absent so those surfaces fell back to raw antd defaults. `App.css` gained a light-mode equivalent of dark mode's `.app-content` radial-gradient background (warm gold-tinted instead of navy/purple), and the glass-panel/scrollbar colors (`.glass-sidebar`, `.glass-overlay-card`, `.app-bottom-nav`, `::-webkit-scrollbar`) were retinted from stock gray to match. Palette chosen from a 2-option visual mockup shown to the user before implementation.

### Fixed
- Custom scrollbar (`App.css`) was hardcoded dark-navy with no light-mode override, so it stayed dark-themed even on a white page — the one objective bug found while designing the light theme above. Now theme-scoped like every other glass/surface color.
- The "No Image" poster fallback (`NO_IMAGE`, an inline SVG data-URI) always rendered its text in generic `sans-serif`, never Poppins — SVGs embedded via `<img src="data:...">` can't see the page's `@font-face`, so this could never be fixed by just changing the font-family string inside the SVG. Replaced with a real DOM component (`PosterPlaceholder.tsx`) at all 11 call sites across 9 files, which inherits Poppins for free like every other piece of text in the app. `NO_IMAGE` removed from `constants/ui.ts` as dead code once nothing referenced it.

## [0.12.0] - 2026-07-11

### Fixed
- `GET /api/stats/` 500'd on every call — `stats_views.py` filtered `WatchlistEntry.objects.filter(watched=False)`, but that column was removed in `0015_remove_watchlistentry_watched.py` (0.10.0) and `stats_views.py` was never updated to match. Now derives the "unwatched" count from the already-fetched `WatchedEntry` list instead of a dead column.
- `POST /auth/token/refresh/` 500'd (unhandled `User.DoesNotExist`) instead of cleanly 401ing when a stored refresh token's user no longer exists in the DB — reproduces reliably in this dev environment given how many throwaway test accounts churn through it, and looks like "the app is just broken" from the browser (an uncaught 500 error overlay, not a redirect to `/login`) since it defeats the frontend's own refresh-failure handling before that handling ever gets a clean error to act on. Root cause: `rest_framework_simplejwt`'s stock `TokenRefreshSerializer.validate()` does a bare `User.objects.get(...)` with no exception handling. Added `SafeTokenRefreshSerializer`/`SafeTokenRefreshView` (`backend/userdata/auth_views.py`) wrapping that lookup and converting it to `InvalidToken` (401); wired in at `urls.py` in place of the stock view. Audited the rest of the installed `rest_framework_simplejwt` package for the same bare-`.get()` shape — the other three call sites were already exception-guarded, this was the only gap.
- `InfoTooltip.tsx`'s info icon was invisible in dark mode — hardcoded `color: "rgba(0,0,0,0.45)"` (near-black) instead of a theme-aware token. Swapped for antd's `theme.useToken().colorTextSecondary`, per the existing "no hardcoded hex, prefer `theme.useToken()`" convention this component had drifted from. Affects every page using `InfoTooltip` (it's the one shared component for this), not just wherever it was first noticed.
- Sidebar showed its own vertical scrollbar only on `/movies`, `/tv`, and `/anime` — `.app-sidebar` is intentionally `height: 100vh; overflow-y: auto` as a safety valve, but those three routes render one extra element (`Sidebar.tsx`'s filter-toggle button, shown only when `isBrowsePage`) that was just enough to push total sidebar content past a standard 1366×768 viewport. Trimmed logo/search padding, divider margins, and footer gap in `Sidebar.tsx` (~36px reclaimed) — verified via `scrollHeight`/`clientHeight` measurement at 1366×768 (now 0px overflow, was 36px) and 1366×700 (down to 64px overflow from 104px; still relies on the intentional scroll fallback at unusually short viewport heights).
- Fire-and-forget mutation calls across `ListsPage.tsx`, `AddToListModal.tsx`, `WatchlistPage.tsx`, `SearchPage.tsx`, `MovieDetails.tsx`, `TVShowDetails.tsx`, `Movie.tsx`, `TVShowCard.tsx`, and `RecommendationsPage.tsx` — toggling watchlist/watched, creating/deleting a list, and adding/removing a list item all called their async context method without `await`/`try`/`catch`, so a success toast fired unconditionally even if the API call actually failed, leaving local UI state silently out of sync with the server. All now `await` the call inside a `try`/`catch`, only toasting success on success and surfacing `getApiError(...)` on failure — matching the pattern `WatchlistPage.tsx`'s rating-save flow already used correctly.
- `formatDateDMY()` (`src/utils/formatDate.ts`) rendered dates a day early for any timezone behind UTC — `new Date("YYYY-MM-DD")` parses as UTC midnight, then `.getDate()`/`.getMonth()` read it back in local time. `CalendarPage.tsx` had already worked around the same root problem locally (appending `T12:00:00`) but the shared util itself was never patched, so every other caller (`MovieDetails.tsx`, `TVShowDetails.tsx`, `WatchedPage.tsx`, `PersonPage.tsx`, `ListsPage.tsx`, `EpisodeGuide.tsx`) still had the bug. Now parses the `YYYY-MM-DD` segment directly instead of going through `Date` at all.
- `password_reset_confirm` (`backend/userdata/auth_views.py`) had no throttle, falling back to the generous global `anon: 300/day` rate instead of the same `password_reset: 5/hour` scope already applied to `password_reset_request` — inconsistent given it's the credential-verification half of the same flow.

### Removed
- Dead `UserListItem.watched` column, end to end: never settable (no PATCH endpoint for a single list item existed), never rendered anywhere in `ListDetailPage.tsx`, always `False`. Removed from the model (migration `0016_remove_userlistitem_watched.py`), serializer, and the two frontend spots (`useLists.ts`, `UserListItemDTO`) that carried it through unused.
- Four confirmed-dead frontend components with zero imports anywhere in `src`, each fully superseded by a shared component from an earlier refactor: `Pagination.tsx` (pages use antd's `Pagination` directly), `StreamingBadges.tsx` (→ `WatchProviders.tsx`), `Tags.tsx` (→ inline genre `CheckableTag` logic in `FilterPanel.tsx`), `Overlay.tsx` (→ inline trailer sections in the detail pages). Also removed the now-dead `.overlay-content` CSS rules from `App.css`.

### Security
- Added JWT refresh-token blacklisting: `rest_framework_simplejwt.token_blacklist` was in the dependency but not wired in — `ROTATE_REFRESH_TOKENS` was already `True` but with no `BLACKLIST_AFTER_ROTATION`, so a rotated-out refresh token stayed valid for its full remaining 7-day lifetime instead of being invalidated. Added the app to `INSTALLED_APPS`, set `BLACKLIST_AFTER_ROTATION: True`, migrated.

## [0.11.0] - 2026-07-10

### Added
- Desktop sidebar manual collapse: footer toggle button (`Sidebar.tsx`) folds the full 220px sidebar to the same 64px icon-only rail tablet already uses (768-991px). State persists via `useLocalStorage("cinedb_sidebar_collapsed", false)`, same convention as `cinedb_theme`. Collapsed-state CSS rules live in `App.css`'s existing `@media (min-width: 992px)` block, reusing the tablet rail's child selectors rather than duplicating them. Toggle button itself is hidden below 992px since tablet/phone already have their own fixed sidebar/bottom-nav layout.

### Changed
- `WatchlistPage.tsx` no longer destructures the unused `watchedList` from context (leftover from the 0.10.0 watched-state decoupling — `isWatched(id, type)` alone is sufficient).

## [0.10.0] - 2026-07-10

### Changed
- Watchlist page's "watched" status no longer lives on its own `WatchlistEntry.watched` DB column — it's now derived live from the shared Watched list (`isWatched(id, type)` via `WatchedContext`), same source every other page already reads from. Marking watched from `WatchlistPage.tsx` now opens `MarkWatchedModal` (auto-fetches runtime/platform) instead of an instant local toggle, matching the convention used everywhere else (`SearchPage.tsx`, `Movie.tsx`, `TVShowCard.tsx`); unmarking stays instant. Removed `WatchlistEntry.watched` (migration `0015_remove_watchlistentry_watched.py`), `WatchlistEntrySerializer`'s `watched` field, and `markWatched`/`useWatchlist.ts`'s corresponding endpoint call, context method, and type entries — all now dead code since the derived value replaces them everywhere.
- Watchlist page's eye icon now colors green when watched (matching `SearchPage.tsx`/`Movie.tsx`/`TVShowCard.tsx`'s existing convention) instead of only swapping icon shape with no color change.
- Removed the separate cyan "Watched" `Tag` from Watchlist page cards — the green eye icon is now the only (and sufficient) watched indicator, avoiding a redundant second signal.

### Fixed
- Watchlist page cards showed the correct watched state but stayed visually stale relative to marking something watched from a different page (e.g. Search) — the root cause was two independent, unsynced "watched" booleans (`WatchlistEntry.watched` vs the separate `WatchedEntry` table); see "Changed" above for the fix.
- Watchlist cards of different content lengths (long review text, missing rating, etc.) rendered at different heights despite sharing a grid row — `LibraryItemCard.tsx`'s outer `motion.div` wrapper had no height set, so the inner `Card`'s existing `height: 100%` had nothing to resolve against; the antd `Col` itself was already stretched to match its tallest row sibling (default flex behavior), but the visible card box just sat at its own natural content height inside that stretched space. Added `height: "100%"` to the wrapper — fixes it for `WatchlistPage.tsx`, `WatchedPage.tsx`, and `ListsPage.tsx`/`ListDetailPage.tsx` alike, since they all share this component.
- `backend/userdata/auth_views.py`'s avatar-upload error response exceeded ruff's 120-char line limit, failing `ruff check backend/` in CI's backend job on every single run (deterministic, not flaky) — wrapped across multiple lines.

## [0.9.0] - 2026-07-10

### Added
- Recommendations sections on Movie/TV detail pages now run through the same `filterByGenreOverlap` genre-overlap filter already used by "Similar" — keeps only recommendations sharing ≥half the opened title's genres, falling back to the unfiltered TMDB list if that would empty the section. `MovieDetails.tsx`'s `RecommendationItem` type gained `genre_ids`; `TVShowDetails.tsx` normalizes the raw `{results: [...]}` shape TMDB's `append_to_response=recommendations` actually returns for `/tv/{id}` (previously accessed via an inline cast with no filtering).
- Nav "flash tooltip": clicking a Sidebar or BottomNav icon now force-shows its tooltip label for ~1.4s (`useFlashTooltip.ts`), confirming which page you navigated to — most useful on the icon-only tablet sidebar rail and phone bottom nav, where no text label is otherwise visible.

### Changed
- Cast grid on Movie/TV detail pages now centers (`justify-content: center`) instead of left-aligning when the row doesn't fill.
- Backdrop images in the Images section now open a full-size lightbox on click (`Image`'s `preview.src` pointed at `BACKDROP_URL`) instead of only showing the thumbnail-cropped version.

### Fixed
- `GET /api/watched/` (and any other paginated list endpoint once a user has more than `page_size` rows) 500'd with `django.core.exceptions.DisallowedHost` — DRF's default `PageNumberPagination.get_paginated_response()` builds an absolute `next`/`previous` URL via `request.build_absolute_uri()`, which validates the request's Host header against `ALLOWED_HOSTS` (only bare `localhost` and its loopback address are implicitly allowed under `DEBUG=True`; a LAN IP or any other host 500s). Only fired for endpoints where a user has enough rows to need a `next` page — small lists (watchlist, followed-people) never hit it. `DefaultPagination` (`backend/userdata/pagination.py`) now overrides `get_next_link`/`get_previous_link` to return plain page numbers instead of absolute URLs; the frontend's `fetchAllPages.ts` only ever checked `next` for truthiness, so this is a drop-in fix with no frontend changes.
- Sidebar drifted upward while scrolling instead of staying pinned — `src/index.css` set `overflow-x: hidden` on `html, body, #root` with no explicit `overflow-y`, and per the CSS overflow spec that silently promotes `overflow-y` to `auto` too, turning `#root` into an unintended scroll container sitting between `.app-sidebar` and the real viewport scroller. `position: sticky` sticks to the *nearest* scrolling ancestor, so it locked onto `#root` (whose `scrollTop` never actually moves) instead of `<html>`, and the sidebar just rode along with normal page scroll. Fixed by scoping `overflow-x: hidden` to `html` only.
- Recent-searches dropdown visibly jumped up/down mid-scroll — antd's `Dropdown` mounts its popup in `document.body` by default and repositions it via scroll-linked recalculation built for a trigger that scrolls with the page; once the sidebar (and the search input inside it) became genuinely sticky (previous fix), that recalculation briefly miscomputed on each scroll tick before self-correcting. `SearchBox.tsx`'s `Dropdown` now sets `getPopupContainer` to mount the popup inside the sidebar's own search wrapper (`Sidebar.tsx`, given `position: relative`) instead of `document.body`, so it never needs scroll-based repositioning at all.

## [0.6.0] - 2026-07-09

### Added
- Per-list detail page (`/lists/:id`, new `ListDetailPage.tsx`) replacing the old expand-below-grid pattern on `ListsPage.tsx` — list-level actions (rename, Export CSV, Clear All, scoped CSV import, Delete) consolidated in one header, plus its own search/sort/type filter bar for the item grid. `ListsPage.tsx` itself gained a search+sort bar and a poster "theme image" per card (first item's poster, `NO_IMAGE` fallback when empty).
- List rename: new `PATCH /api/lists/<id>/` endpoint (`lists_views.py`), `updateList()` in `useLists.ts`/`ListsContextType` — previously only create/delete existed.
- `AddToListModal.tsx` — shared "Add to List" modal (search, inline create-new-list, `List`+`Tag` row styling) used by both `MovieDetails.tsx` and `TVShowDetails.tsx`, replacing two duplicated bare-checkbox modals; the button no longer disappears when the user has zero lists (previously a dead end).
- `MarkWatchedModal.tsx` — shared confirm-step modal shown when marking a title watched (movie/TV detail pages and every browse/search/recommendation card's watched-toggle icon, replacing an instant one-click toggle). Auto-fetches runtime and that title's streaming platforms via TMDB (`fetchMovieDetails`/`fetchTVDetails` + `fetchMovieProviders`/`fetchTVWatchProviders`) using just `mediaId`/`mediaType` — runtime is read-only (auto-only, not user-entered), platform is a dropdown of real providers plus a free-text "Other". Un-marking stays an instant toggle, no modal.
- `WatchedEntry` gained `runtime_minutes` and `platform` fields (migration `0013_watchedentry_platform_watchedentry_runtime_minutes.py`), captured via the modal above.
- Stats page: "Hours Watched", "Reviews Written", "My Lists", and "Watchlist Backlog" KPI tiles; "Rating by Genre" chart (avg rating per genre, min. 3 rated titles); "Platform Breakdown" chart (from the new `platform` field).
- Release Calendar: title search, sticky per-date headers, "Jump to Today" button.
- Following page: search + sort (name A–Z/Z–A) bar; new "Recommended From People You Follow" section wired to the previously-unused `fetchFollowedPeopleRecommendations()` endpoint.

### Changed
- Release Calendar reverted to a 7-day lookahead (previously 60 days) — the 60-day window silently truncated to the first ~week of dense release volume anyway, since `fetchAllPages` caps at 3 pages (~60 items) per media type sorted date-ascending.
- Release Calendar poster grid: fixed 6-per-row above mobile widths (2 on `xs`, 3 on `sm`), consistent spacing between date header and card grid.
- `PersonCard.tsx`'s `person` prop relaxed from full `TMDBPersonSummary` to the minimal shape it actually reads (`id`/`name`/`profile_path`/optional `known_for_department`), enabling reuse from `FollowingPage.tsx` without synthesizing fake TMDB fields.
- `RecommendationsPage.tsx`'s `SectionRow` exported for reuse by `FollowingPage.tsx`.
- `FollowingPage.tsx` and `ListsPage.tsx` no longer redefine local color/image constants — both now import `RATING_GOLD`/`IMG_URL`/`NO_IMAGE` from `constants/ui.ts`.

### Fixed
- Duplicate items appearing (and firing a React key-collision warning) on the Release Calendar — TMDB's paginated discover results could list the same title on two adjacent pages under concurrent fetch; entries are now deduped by `type-id` before grouping.
- `WatchedEntrySerializer`'s `platform` field passed a redundant `source="platform"`, which Django REST Framework rejects with a 500 (`AssertionError`) on every "mark watched" request — removed.
- 4 grid/card-level "mark as watched" toggles (`Movie.tsx`, `TVShowCard.tsx`, `RecommendationsPage.tsx`'s `RecCard`, `SearchPage.tsx`'s Movie/TV tabs) were still instant-toggling directly against the watched API, bypassing `MarkWatchedModal` entirely — runtime/platform were silently never captured from these 4 spots even though the detail-page flow worked, so "Hours Watched" undercounted anything marked watched from a browse grid. All now route through the modal.
- `AddToListModal`'s per-row checkbox had a redundant `stopPropagation` that would have silently prevented the actual add/remove toggle from ever firing on checkbox clicks (caught in review before shipping, not a live regression).

## [0.5.0] - 2026-07-08

### Added
- People page: search input (`Input.Search`), wired to the shared `searchTerm` context — previously the only way to search people was via the global search bar's `/search?tab=people` redirect.
- Watched page: media-type (Movie/TV) filter, matching the one Watchlist already had; search/sort/type now persist in `sessionStorage` (previously reset on every navigation away and back) and a "Clear filters" reset button appears once any filter diverges from default.
- Watchlist page: "Clear filters" reset button (search/sort/type/watched-status), same conditional-render pattern now shared with Watched.
- For You page: search + media-type filter bar (same `sessionStorage`-persisted pattern as Watchlist/Watched), applied per-section so empty sections after filtering are hidden rather than showing a bare divider; each recommendation card gained inline "mark watched" (eye) and "add to watchlist" (book) toggle icons, mirroring `Movie.tsx`'s card actions — previously the only way to act on a recommendation was opening its detail page.

### Changed
- Consolidated the two independent, unsynced "Include Adult Content" toggles (one in `SearchBox.tsx` driving global search calls, one duplicated inside `FilterPanel.tsx`'s local filter state driving discover calls) into a single switch inside `FilterPanel.tsx` bound to the shared `includeAdult` context value. `SearchBox.tsx` no longer renders its own toggle.
- Watched page's per-card action icon changed from a trash/delete icon to an eye icon ("Mark unwatched") — the underlying action (`removeFromWatched`) was already an unmark-watched operation since the watched list carries no separate watched flag, but the trash icon read as a destructive delete.

## [0.4.0] - 2026-07-08

### Added
- TV Detail Reviews section (previously movie-only) via a new `fetchTVReviews` endpoint call and shared `ReviewsSection` component (2-column card layout), reused by both `MovieDetails.tsx` and `TVShowDetails.tsx`.
- Watchlist page: media-type (Movie/TV) and watched-status (Watched/Unwatched) filters, persisted in `sessionStorage` alongside search/sort. Wired up the previously-dead `markWatched` API (existed in `useWatchlist.ts` but was never called from any UI) with an in-card toggle so the watched-status filter has real data to act on.
- `LibraryItemCard.tsx` — shared poster/`Card.Meta`/icon-action card, replacing three near-duplicate implementations across `WatchlistPage.tsx`, `WatchedPage.tsx`, and `ListsPage.tsx`.
- `PersonCard.tsx` — shared browse card for the People listing and search results, adding a Follow/Unfollow button directly on the card (previously only available from the person's own detail page).

### Changed
- Recommendations/Similar card limit raised from 10 to 20 (`MediaCardGrid.tsx` default), applied across Movie/TV detail pages and Person credit tabs.
- Person page: container/spacing aligned with the Movie/TV detail convention (`.detail-container`), birthday/deathday now render via `formatDateDMY`, info panel gained Known For, Deathday, IMDb, and Website fields, and the Movies/TV credit tabs now reuse `MediaCardGrid` (uncapped) instead of a duplicate `CreditCard` component. The redundant "All Credits" tab was dropped. The Photos tab now uses `Image.PreviewGroup` for a lightbox, matching Movie/TV's Images section.
- Cast section on Movie/TV detail pages now wraps to a grid instead of horizontal-scrolling (`.cast-scroll-container` in `App.css`).
- TV detail section order standardized to match Movie detail (Recommendations before Similar, Reviews added at the end). Episode Guide is open by default, but the episode list for the selected season now sits behind its own collapse toggle so a large first season doesn't dump 20+ rows onto the page immediately.
- Removed the "My Stats" summary card from the top of the Watchlist page.

### Removed
- `src/components/watchlist/WatchlistStats.tsx` (superseded by the above removal; was only used on the Watchlist page).

## [0.3.0] - 2026-07-07

### Fixed
- TV Detail page brought to parity with Movie Detail: added a Trailers section (`videos` now requested via `append_to_response` on `fetchTVDetails`), added the TMDB Rating info tooltip, and switched First/Last Air Date, Next Episode, and Episode Guide air dates from raw ISO strings to `formatDateDMY`.
- TV Detail backdrop gallery now sources images from `IMG_URL` (w500) instead of a page-local original-quality URL, matching Movie Detail's convention.

### Changed
- Extracted `WatchProviders`, `SectionHeader`, and `MediaCardGrid` (new `src/components/`) — previously near-identical code duplicated in both `MovieDetails.tsx` and `TVShowDetails.tsx`. The streaming-provider deep-link map moved to `src/constants/providers.ts`.
- Centralized shared UI constants (`BACKDROP_URL`, `NO_IMAGE`, `RATING_GOLD`, `WATCHED_GREEN`) in `src/constants/ui.ts`, replacing hardcoded hex colors and placeholder image URLs scattered across `MovieDetails.tsx`, `TVShowDetails.tsx`, and `EpisodeGuide.tsx`.
- Poster and content-width layout moved to CSS classes (`.detail-poster-img`, `.detail-container` in `src/App.css`), replacing duplicated inline style objects across `MovieDetailPage`, `TVDetailPage`, `MovieDetails`, and `TVShowDetails`.

## [0.2.0] - 2026-07-07

### Added
- Info tooltips (`InfoCircleOutlined` + antd `Tooltip`, via new `src/components/InfoTooltip.tsx`) next to non-obvious labels/stats across Stats, Calendar, Lists, Watched, Recommendations, and Movie/TV Detail pages.
- Unified typography scale: `src/constants/typography.ts` (`FONT_SIZE.caption/body/emphasis/display`) replacing ~110 ad-hoc inline `fontSize` values across 28 files. Heading tokens pinned in `src/theme/antdTheme.ts`.
- `src/utils/formatDate.ts` (`formatDateDMY`) — dates now render as `dd-mm-yyyy` everywhere (Watched, Lists, Movie/TV Detail release date), independent of viewer locale.

### Fixed
- Release Calendar "Upcoming releases" label said "next 7 days" but actually fetched a 60-day window — label corrected to match behavior.
- Stats page activity-heatmap hover tooltip rendered far from the cursor — caused by `position: fixed` losing the viewport as its containing block under the page's `motion.div` transform. Tooltip now portals to `document.body` and tracks the live pointer position.

## [0.1.0] - 2026-03-26

Initial tracked baseline: React + TypeScript frontend, Django + PostgreSQL backend, JWT auth, TMDB-powered discovery, watchlist/watched/ratings/lists, recommendations, stats dashboard, release calendar.

# CINE DB

CINE DB is a full-stack movie and TV tracking app: a React + TypeScript frontend backed by a Django REST API and PostgreSQL, with TMDB as the content source. It covers the full loop a real product needs — JWT auth, a personalized recommendation engine, a stats dashboard, CSV import/export, and a Dockerized production deployment — not just a UI over a public API.

[![CI](https://github.com/SanjayJoshi116/movie-app-v2/actions/workflows/ci.yml/badge.svg)](https://github.com/SanjayJoshi116/movie-app-v2/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Contents

- [Highlights](#highlights)
- [Demo](#demo)
- [Screenshots](#screenshots)
- [Feature Overview](#feature-overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture Overview](#architecture-overview)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Docker Setup](#docker-setup)
- [Deployment](#deployment)
- [Testing](#testing)
- [API Overview](#api-overview)
- [Roadmap](#roadmap)
- [Contributors](#contributors)
- [License](#license)

---

## Highlights

- **70 REST API endpoints** across health check, TMDB proxy, auth, watchlist/watched, ratings, lists, stats, episode progress, follows (people and studios), recommendations, notifications, and TMDB OAuth (`## API Overview` below)
- **JWT auth** with silent refresh + rotation/blacklisting (coordinated across browser tabs), server-side logout, all other sessions revoked on password change/reset, email-based password reset
- **Personalized recommendations** — K-means clustering (scikit-learn) over rating-weighted genre vectors, pre-computed and cached per user
- **Dockerized, 3-service production stack** — nginx + React build, Django/Gunicorn (worker count set per deploy), PostgreSQL, with `manage.py doctor` to check a deploy's TMDB key, mail, keys and schema on demand (`## Docker Setup`)
- **Responsive, 3-tier layout** — full sidebar (desktop), collapsible icon rail (tablet), bottom nav (phone) — no JS width checks, CSS-only breakpoints
- **Four automated test suites**: Jest, Django pytest, Playwright (TS, ×2 viewports) and pytest-playwright, plus `tsc`, `eslint`, `ruff`, a `makemigrations --check` and a Docker image build with an nginx header check. All of it runs in CI on every push (`## Testing`)

---

## Demo

No live deployment yet — see [Quick Start](#quick-start) to run locally.

---

## Screenshots

### Desktop — Dark

Browse, movie detail, stats dashboard, and release calendar in the default cinema-dark theme.

| Home | Movie Detail | Stats Dashboard | Release Calendar |
|------|-------------|-----------------|-----------------|
| ![Home (dark)](docs/screenshots/home-dark.png) | ![Movie Detail (dark)](docs/screenshots/detail-dark.png) | ![Stats Dashboard (dark)](docs/screenshots/stats-dark.png) | ![Release Calendar (dark)](docs/screenshots/calendar-dark.png) |

### Desktop — Light

The same four pages in the custom warm-paper light theme.

| Home | Movie Detail | Stats Dashboard | Release Calendar |
|------|-------------|-----------------|-----------------|
| ![Home (light)](docs/screenshots/home-light.png) | ![Movie Detail (light)](docs/screenshots/detail-light.png) | ![Stats Dashboard (light)](docs/screenshots/stats-light.png) | ![Release Calendar (light)](docs/screenshots/calendar-light.png) |

### Mobile

<img src="docs/screenshots/home-mobile.png" alt="Home (mobile, dark)" width="280" />

Phone widths (`<768px`) swap the sidebar for a bottom tab bar (`BottomNav`).

---

## Feature Overview

| Area | Summary |
|------|---------|
| Discovery | Browse/search movies, TV, anime, and people; advanced filters, genre tags, infinite scroll |
| Detail Pages | Cast, videos, reviews, recommendations, watch providers, episode guide + progress tracker |
| Library | Watchlist, Watched, ratings/reviews, custom lists, CSV import/export, Stats dashboard, Release Calendar |
| Social | Follow people (everything, acting only, or directing & writing), personalized/followed-people recommendations, in-app notification bell for new releases from people you follow and new episodes of shows you track, "Not interested" per title |
| Auth | JWT login/register, email password reset, profile photo upload |
| UI/UX | Dark/light/system themes, toasts, skeleton loaders, responsive 3-tier layout, Framer Motion transitions |

## Features

### Discovery
- **Browse & Search** — Discover, Now Playing, Top Rated, Upcoming, and Popular categories for movies, TV shows, and anime; dedicated Search page with live results across movies, TV, and people (the term and tab live in the URL, `/search?q=…&tab=…`, so reload, a shared link or a sign-in round trip shows the same results); the People page also has its own search box, kept in its own URL (`/people?q=…`) and never shared with the global search; the Movies/TV/Anime grids have no search mode
- **Hero Banner** — Trending title of the week as a full-width backdrop with title, overview, rating, and direct link
- **Recent Searches** — Search history dropdown (last 5 queries)
- **Paste a Link** — A TMDB link to a movie, show, season, person or collection pasted into the search opens its page; an IMDb link or bare id (`tt0137523`) is looked up on TMDB and opens the match, an episode's at its season; Letterboxd and JustWatch links hold no id, so the title in them is searched. No other site is contacted, and links aren't kept in recent searches. `/` moves to the search box from anywhere on a page
- **Advanced Filters** — Filter by year range, TMDB rating, language, runtime, and sort order; year and release-date sort correctly use `first_air_date` for TV and `primary_release_date` for movies. Drawer edits, "Include Adult Content" included, are a draft: closing without Apply discards them, and reopening shows what's applied. Every drawer field is labelled for screen readers, and category buttons are disabled while a filter decides the results. The Rating, Release Date and Title sorts carry a minimum vote count (`src/constants/discover.ts`), and Newest stops at today, so they never lead with one-vote 10.0 titles or placeholders dated years ahead
- **Genre Tags** — Pick genres in the filter drawer, by mouse or keyboard; they apply with the other filters on Apply, in one request
- **Infinite Scroll** — Home, TV, and Anime pages load more as you scroll (capped at TMDB's 500-page limit); a failed next page shows "Couldn't load more" with Retry and stops auto-loading until you retry
- **Year and Your Score on Cards** — Every browse and search poster card shows the release year under its title, so same-named titles are told apart, and "You 8" when you've rated it (read by screen readers as "Your rating: 8"); cards in a row keep the same height, and nothing extra is requested
- **Recently Watched Strip** — Quick-access thumbnails at the top of Movies and TV pages, filtered by media type

### Detail Pages
- **Movie & TV Detail** — Full info: cast, videos, images, reviews, recommendations, similar titles, watch providers, streaming availability (for your region, set in Edit Profile and defaulting to the device's; when TMDB lists nothing there it shows US availability and says so); both pages share the same section order and layout, each showing up to 20 recommendation/similar cards filtered to titles sharing at least half the opened title's genres (falls back to the unfiltered list rather than showing nothing); cast displays in a centered wrapping grid (no horizontal scroll); backdrop images open a full-size lightbox on click
- **Reviews** — TMDB reviews on both Movie and TV detail pages, rendered as a 2-column card grid. When you've rated the title, the section opens with a **Your take** card: your score, your review (shortened, with "more"), the day you rated it and Edit (or "Add a review" when you wrote none), shown even if TMDB has no reviews
- **Same Actions on Movie and TV Pages** — Both detail pages share one header (`DetailHeader`): watchlist, watched, Rate (with your score once rated), Add to List and Didn't finish, in the same order with the same dialogs; a movie's "Part of …" collection link follows them. Saving or removing a rating says the same thing everywhere ("Rated Dune 8/10", "Removed your rating of Dune")
- **Add to List** — Shared modal (`AddToListModal.tsx`) with search-existing-lists and inline create-new-list, opened from the detail page or any browse/search/recommendation card — never a dead end even with zero lists yet
- **Mark as Watched** — Opens a confirm modal (`MarkWatchedModal.tsx`) instead of an instant toggle; it stays put while saving and keeps what you entered if the save fails; auto-fetches the title's runtime and streaming platforms from TMDB so you just pick (or type "Other") rather than typing anything — feeds the Stats page's Hours Watched and Platform Breakdown. A "Date watched" choice (Today, Yesterday or a picked day, no future dates) logs a film seen last week, or years ago, on its real day in the heatmap, monthly activity and the Watched order. Un-marking stays a one-click toggle, except for a title with rewatches, which asks first.
- **Rewatches** — "Log a rewatch" on a watched title's page or Watched card records another viewing with its own date, runtime and platform (up to 20,000). The title shows "Watched 3×" with every viewing's day, each rewatch removable on its own; the first watch and everything built on it stay as they were. Stats' activity and hours count every viewing, titles once. Unmarking a rewatched title asks first, since its rewatches go with it and there is no Undo. Kept in backups, and in the Letterboxd export as rows marked Rewatch
- **Episode Guide** — Season/episode breakdown on TV detail pages, with the episode list for the selected season behind its own toggle. A link to `/tv/:id?season=n` (the bell's show news) opens that season, also when the show's page is already open; otherwise, for a show you track (and haven't marked watched), it opens on your current season. It hides the title, still, overview and score of every episode after your progress and of every special; air date and runtime stay visible, "Show details for episode N" reveals one episode, and a "Hide spoilers" switch turns the shield off on this device. While your progress reloads (a restored backup, a change in another tab) it keeps hiding by your last known position
- **Episode Progress Tracker** — Track your current season and episode per show, with +/- controls bounded by the show's actual season and episode counts; edit or delete progress at any time. Reaching the final episode of a show that has ended (or been canceled) offers to mark it watched, through the usual Mark as Watched dialog, once the watched history has loaded; "Not now" hides the offer for that visit. A failed load shows Retry instead of "not tracked" (so a save can't overwrite real progress), and a double click on Next or Save sends one write
- **Up Next** — `/up-next`, from Home's Continue watching: every show you track and haven't finished, as Behind (how many episodes have aired since yours), On the latest episode (when the next one airs, or that the show has ended) or Stalled (behind, untouched for 90 days); shows TMDB's details can't place are under Other shows. Episodes are named by number only. At most 20 new shows are checked per request; the rest wait under "Not checked yet" with a Check again button. Details up to 7 days old are used when TMDB can't be reached, and the page reloads when progress changes in another tab
- **Person Pages** — Actor/crew bios with Movies/TV/Photos tabs (full, uncapped filmography with role/character per credit), "Seen" on every credit you've watched, and how many of their released films you've seen (acted in, and directed); info panel includes Known For, Birthday/Deathday, Place of Birth, IMDb, and Website links (a homepage becomes a link only for an `http`/`https` address, since TMDB data is community-edited); a malformed id such as `/person/abc` shows the not-found page without fetching anything; failed credit requests show an error with Retry (credits only), never "No credits"
- **Follow Actors & Directors** — Follow any person from their detail page or browse/search card; their acting and crew work both count (talk-show and news appearances don't). Manage followed people at `/following`, including a search/sort bar and a "Recommended From People You Follow" section ("New from {name}": their last two years and upcoming work, newest first); a failed load shows an error with Retry instead of "not following anyone". A new follow shows first, and notifications refresh right after a follow or unfollow. Each follow has a scope, set on its Following card or the person page: everything, acting only, or directing & writing (directing, writing and creator credits); items say the person's role ("as Tyler Durden", "Director"). Rating a title 9 or more on its detail page offers to follow its director or creators (directing & writing) and its lead (acting), only people not followed yet. Up to 1,000 followed people
- **Follow Suggestions** — The Following page suggests people who appear in the cast of at least 3 titles you've watched ("In 14 titles you've watched"), up to 20, most titles first, leaving out people you follow or hid. Follow uses the acting scope; "Not interested" hides a person for good (with Undo), and a "Hidden people" list beside the hidden titles restores them, up to 1,000. Read from titles the app already saved, so it makes no TMDB calls; hidden people are part of the backup and of Clear my library
- **Follow Studios** — Follow a production company from its company page (Follow / Following); the Following page lists followed studios (newest first, each linking to its page) with Unfollow. The bell lists what a followed studio produced in the last 30 days and the next couple ("From A24"), leaving out watched and hidden titles and titles already listed for a person you follow. Up to 200 studios; they are part of the backup and of Clear my library
- **Notification Bell** — New releases from people you follow (last 30 days and the next few), and for shows you track and haven't marked watched, "S3E4 is out" when an episode past your progress aired in the last 30 days and "Season 4 starts <date>" when a new season is dated (the 5 starting soonest); episodes are named by number only, never by title. Unread until you next open the bell, which marks only what it showed. It refreshes a few seconds after you follow someone, move on an episode, or add or remove a watched or watchlist title. "Not interested" on any item, or on a "New from" card, hides that title from the bell and "New from" for good (with Undo); the Following page lists hidden titles to unmute, up to 1,000. A tab in the background doesn't poll; it checks once when you come back if a poll fell due It also tells when a movie on your watchlist is out to watch at home in your region (the US date, marked, when TMDB has none for yours; not for films that were already out when you added them) and when a watchlist show starts a season

### Library
- **Watchlist & Watched** — Save and track movies/TV shows; tied to your account. Both paginate (12–96 per page, page and size in the URL), and removing the last items on the last page moves back a page instead of leaving it blank
- **Notes on Watchlist and List Titles** — A short note (up to 200 characters) on any watchlist or list entry: "Sam recommended this", "watch with Dad". It shows as one line on the card (the whole note for screen readers), is edited from the card's "Edit note" button, and the page's search matches it too. Duplicate and Merge carry notes (a title already in the target keeps its own), Undo of a watchlist removal restores it, a note saved for a title removed meanwhile says so instead of saving, and the Watchlist, list and backup CSVs carry a `note` column (older files import unchanged; a restore never changes an existing entry's note)
- **Pinned Watchlist Titles** — Pin up to 50 watchlist titles; pinned titles that match the current search and filters show in a Pinned band above the grid, newest pin first. Pins survive the Watchlist CSV and the backup
- **Select Mode** — Watched, Watchlist and list pages have Select: a checkbox per card, shift-click for a range, select all on the page. Add the selection to a list, mark it watched from the Watchlist (one dialog, runtimes looked up at a steady pace), or remove it (confirmed with the count)
- **Didn't Finish Shelf** — Mark a started-and-abandoned title "Didn't finish" from its movie or TV page. Shelf titles have their own page (`/watched/didnt-finish`, linked from Watched), never count as watched, and are never recommended. Marking a title watched takes it off the shelf
- **Open Tabs Stay in Step** — A change in one tab (marking watched, rating, a list edit, a follow, reading the bell, an import or a library clear) shows in your other open tabs within a moment, without reloading: they refresh that part in the background and keep the page on screen meanwhile. A tab in the background catches up once you return to it. Only the same account's tabs listen.
- **Stored Titles Stay Current** — Opening a movie or TV page updates the title, poster and score stored with your library rows for it when they're out of date (a title added before release gets its poster and score), without ever erasing a stored poster
- **Watchlist & Watched Filters** — Watchlist filters by media type (Movie/TV) and watched status; Watched filters by media type. Both persist search/sort/filter state in `sessionStorage` across navigation and offer a one-click "Clear filters" reset once any filter is active. The Watchlist also filters by length (up to 45 or 100 minutes or 2 hours; a show by one episode), genre and "On my services", for unwatched titles, however long the watchlist: it says how many titles couldn't be checked instead of hiding them silently, leaves out titles TMDB no longer has, and looks up a title added in another tab. "Surprise me" opens one of the unwatched titles shown
- **Search, Sort & Export** — Both Watchlist and Watched pages support title search (accents and case ignored, as in every in-app filter: "amelie" finds "Amélie"), multiple sort options (newest, title, rating), and one-click CSV export (the Watched page's Export menu also writes a Letterboxd import file: watched and rated movies with their diary date, rating rounded to whole 1–10, and review, written without the spreadsheet formula guard so Letterboxd stores each review exactly as written). Every exported CSV is spreadsheet-safe: a cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'` so Excel/Sheets show it as text, and the app's own importers remove it again, so backups round-trip exactly
- **Ratings & Reviews** — Rate anything 1–10 and write personal notes; remove a rating from the same dialog. A failed save keeps the dialog open with what you typed, and the dialog can't be closed while a save is in flight. Editing only the review doesn't re-send the score to TMDB. **Rate your watched titles** (`/watched/rate`, linked from Watched and Recommendations when titles are unrated) goes through every watched title without a rating, newest first, one tap (or key) per score; skip, undo, and a failed save puts the title back
- **Home** — `/home`, where `/` and sign-in land: Continue watching (shows in progress with their episode), To rate, New from people you follow, From your watchlist (pins first), For You and On this day (titles watched on today's date in earlier years), each hidden when empty and retried on its own; a new account gets ways to start. The sidebar wordmark and the phone More drawer open it
- **Ratings page** — `/watched/ratings` (linked from Watched as "Ratings (n)") lists every rating, watched or not: your score, TMDB's score when the library knows it, the date rated and the start of the review; search covers titles and review text, with type filter, sorts and pagination; each row edits through the rating dialog or deletes after a confirm
- **User Lists** — Create, rename, and delete named lists; add or remove any movie or show; create and edit dialogs submit once even on a double-click; list cards open from the keyboard; each list has its own page (`/lists/:id`) with a search/sort/type-filter bar for its items, scoped CSV import, and export as CSV. The lists grid itself has a search/sort bar and each card shows a poster "theme image" (its first item's poster). A list can be duplicated or merged into another list; Watched and Watchlist save what the current search, filter and sort show as a new list; a movie in a TMDB collection links to its collection page (`/collection/:id`: the films in release order with seen and upcoming marks, "N of M seen", Add unseen to watchlist in one write, and Save collection as list). A list can be **ranked**: each title gets a place number, with Move up, Move down and "Move to position…" buttons that work from the keyboard and on touch; adds join at the end, removals close the gap, and the ranking survives Duplicate, Merge, the list's CSV and the backup
- **Studios and keywords**: movie and TV pages list their production companies and keywords as links; `/company/:id` and `/keyword/:id` show every matching movie or TV show (Movies/TV switch, sort, infinite scroll, Back restores the page), and the loaded results can be saved as a list.
- **Library Limits** — Up to 20,000 watched titles, 20,000 rewatches, 20,000 watchlist titles, 20,000 ratings, 200 lists, 2,000 titles per list, 1,000 followed people, 200 followed studios, 50 streaming services, 20,000 shows with episode progress, 20,000 titles on the Didn't finish shelf, 50 pinned watchlist titles, 1,000 titles hidden from notifications and 1,000 people hidden from follow suggestions. Adding past a limit says so; an import fills up to it and reports the rest; anything stored before the limits stays. A title imported without a name shows as "Untitled (#id)"
- **CSV Import** — Bulk-import a watched history from any CSV with a TMDB ID column (optional `type`/`media_type` column); the Watched page's own export (watched time and zone, runtime, platform, poster) imports back without losing any of them, and makes no TMDB lookups for rows that already carry a poster and a score; an oversized poster value is dropped for that row only; a title over 500 characters is shortened without splitting an emoji, and length limits count characters as the server does; a file that can't be read says so; watched list refreshes immediately after import
- **Full Backup & Restore** — "Export All Data (ZIP)" in the profile modal writes watchlist, watched (with runtime/platform), rewatches, ratings with reviews, every list (names, descriptions, empty lists), followed people (with their scope), followed studios, streaming services, episode progress, the Didn't finish shelf, watchlist pins, watchlist and list notes, titles hidden from notifications and people hidden from follow suggestions, plus a `manifest.json` (format v3). Before restoring, the dialog compares the backup with your library: per section it lists what the backup has and your library lacks (each title with a checkbox, all picked by default, All/None per section), counts what you added since, and shows ratings, reviews and episode positions that changed (shown only: a restore never replaces what you have). Only the picked titles are restored, and looked up for posters; if the library can't be read, Retry or restore the whole backup. Importing restores original timestamps, skips anything you already have, and reports added/skipped/failed per section, plus rows without a TMDB id and rows not added because a collection is full (a list it couldn't create counts as failed, even an empty one). Lists that share a name stay separate. Older v1/v2 backups still import. A bad value in one backup row (poster, runtime, platform, zone, rating, time, oversized review) is dropped for that row only instead of failing its batch. Poster lookups during any import are paced under the TMDB proxy's rate limit, made once per title, skipped for rows the file already covers, and shown with progress; the result says how many titles ended up without a poster
- **My Services** — Pick the streaming services you have (Edit Profile → Data & TMDB, beside the region). They come first and marked in Where to Watch, first in Mark as Watched's platform list, and "On my services" in the browse filters shows only titles on one of them in your region. A service your region doesn't have stays in the list, marked
- **Repair Library** — Edit Profile's Data & TMDB tab offers, only when needed, to look up every missing poster at once (paced, with progress and a report of what TMDB has none for; it stops by itself when TMDB is down) and to store this device's time zone on imported watches that have none, so their days stay put when you travel.
- **Signed-in devices** — Edit Profile's Devices tab lists where the account is signed in (browser and system, sign-in and last-active dates, this device marked) and signs out one device or all others. A signed-out device stops at its next token refresh, within an hour.
- **Danger Zone safety net** — Edit Profile's Danger Zone offers "Download a backup first" (the same backup and the same refuse-if-incomplete rule as Export All), then "Clear my library": one password-confirmed step that removes the watched history with its rewatches, watchlist, ratings, lists, followed people and studios, streaming services, episode progress, the Didn't finish shelf, titles hidden from notifications and people hidden from follow suggestions together (all or nothing) and keeps the account, profile, photo and TMDB connection. Import All from Backup into the emptied library gives an exact restore. Ratings already sent to TMDB stay there.
- **Stats Dashboard** — Visual overview of your watch history at `/stats`: total counts, movie vs TV split (pie chart), personal rating distribution (bar chart), monthly activity + activity heatmap (side by side), top genres, rating-by-genre, language, and decade breakdowns (bar charts), platform breakdown (bar chart, from what you picked when marking things watched), hours watched (titles without a runtime get TMDB's in the background, and the card says how many aren't counted yet), reviews written, lists count, and watchlist backlog size. Genre charts merge TMDB's movie and TV genres into one family (Action and Adventure count with TV's "Action & Adventure"). **Hot takes** compares your ratings with TMDB's score (from 5 watched and rated titles): your average offset ("you rate 1.4 above TMDB"), a contrarian score, and your biggest guilty pleasures and not-for-you titles. After a big import, while title details still wait for tomorrow's TMDB fetch budget, Stats says how many (and For You says it's built from part of the library for now).
- **Welcome page** — A new account lands on `/welcome` after registering: this week's trending movies and shows as a poster grid, where tapping one opens the rating dialog. The ratings give For You something to start from without marking anything watched; continue to For You once a title is rated above 4, or skip to Movies. For You's empty state links back to it
- **Recommendations** — Personalized suggestions based on your watch history, plus "Because you watched X" sections and recommendations from people you follow (`/recommendations`); search and media-type filter narrow the sections, and each card has inline mark-watched / add-to-watchlist icons so you don't have to open the detail page first. Results are pre-computed at backend startup and served instantly from DB cache. On a cold cache (first-ever request, large watch history) the page polls the API every few seconds and shows a "crunching your watch history" state until results land. The "updating" state is right whichever server process answers, and a refresh during a TMDB outage keeps your previous recommendations instead of emptying them. Genres are matched per media type (a movie genre is never sent to TV discover), a rating change refreshes recommendations, titles you rated 4 or below never seed "Because you watched", titles you rated above 4 without marking them watched count too ("Because you rated X"), and a group still computing after polling shows Retry. A section keeps up to 36 titles and shows 12 at a time; "Show others" moves to the next ones. Each card has "Don't recommend" (with Undo) to keep a title out of For You for good; a collapsed "Hidden from For You" list at the bottom shows them again. Your two newest watchlist titles get their own "Because X is on your watchlist" rows, and titles already on the watchlist never take a slot (they leave the page as soon as you add them). Hidden gems are picked in your own top genre, an "Under 100 minutes" row offers short movies in it, and once 20 watched titles have a known year and language, up to two blind-spot rows point to a decade and a widely produced language you haven't watched yet. After a big import, while title details wait for tomorrow's TMDB fetch budget, the page says it's built from part of the library for now
- **Release Calendar** — The most popular releases of the next 7 days (every day of the window, not only the first), grouped by date under sticky headers, title search, "Jump to Today", one-click iCal export of what's shown (`.ics`, standards-compliant: `DTSTAMP`, escaped titles, folded long lines) for Google Calendar / Apple Calendar (`/calendar`); a failed load shows an error with Retry, and changing the filter mid-request never shows the old results. A "From people you follow" switch adds the window's dated releases from people you follow (within each follow's scope, marked with who it's from), read from what the bell already saved; it says when some people's releases aren't loaded yet, and a failure there keeps the popular releases. A "From your watchlist" switch adds cinema and digital releases and next episodes (by number only) of your unwatched watchlist titles; every title of a long watchlist is reached, looked up in parts, with how many are left and a way to check more

### Auth
- **Login / Register** — JWT-based auth; tokens stored in `localStorage`. Sign in, Create account, Forgot and Reset password share one stage: a gold projector beam onto the form card, the CINE DB wordmark and a tagline, readable in both themes; it adapts to the screen height, and on Android the keyboard shrinks the page so sign-in stays above it. Signed-in users opening `/login`, `/register` or `/forgot-password` are sent straight on (no form flash); unknown URLs show a "Page not found" page instead of silently redirecting. An email address belongs to one account, even when two sign-ups or email changes race
- **Tabs Follow the Signed-In Account** — Signing out in one tab signs out the others; signing in as a different account in another tab reloads this one, and a request is never sent with another account's token in between. Only a rejected token refresh ends the session: a busy (429) or failing (5xx/network) server keeps you signed in. Token refresh and logout have their own rate limit, so many users behind one NAT don't share one bucket
- **Password Reset** — Email-based: enter your account email, receive a reset link, set a new password via the link
- **Password Policy** — Minimum length, no common or all-numeric passwords, and nothing too similar to the username, email or name
- **Username and Email Changes Need the Password** — Both are part of signing in, so changing either asks for the current password, and the address on file is told
- **Password Change Signs Out Other Devices** — Tokens are bound to the current password. Changing it (or completing a reset) ends every other session at once, including its already-issued access token and any refresh that was in flight. The device that made the change stays signed in
- **Profile Photo** — Upload/remove a JPEG/PNG/WebP avatar (5MB max) from the Edit Profile modal; replaces the initials avatar in the sidebar/bottom nav everywhere. Each upload gets a new URL, so a new photo shows at once; a replaced, removed or deleted-account photo is no longer served, and a failed replace keeps the current one
- **TMDB Connection** — Disconnecting TMDB, or deleting your account while connected, also revokes the session on TMDB's side (best-effort; a TMDB outage never blocks either). When TMDB stops accepting the connection (revoked or expired on TMDB's side), Edit Profile shows "Needs reconnecting" with Reconnect TMDB, instead of "Connected", and rating syncs pause until you reconnect. **Send my ratings to TMDB** sends the app ratings TMDB is missing or holds with a different score (as stored when sent, at a steady pace, resuming where it stopped); it never deletes or changes a TMDB rating the app doesn't have
- **Import from TMDB** — With TMDB connected, bring that account's ratings and watchlist into the library (Edit Profile, or offered once right after connecting): it shows what it found first, only adds (existing ratings and watchlist entries stay), never marks rated titles watched, and sends nothing back to TMDB
- **Import from IMDb** — Bring an IMDb ratings or watchlist export in (Edit Profile, or the empty Watched, Watchlist and Stats pages). It shows how many titles will come in and what is left out (episodes, games, podcasts) before anything is looked up, matches each title by its IMDb id at a steady pace with progress, adds them in batches as it goes, and can be stopped and continued without losing what came in. Rated titles can also be marked watched on the day they were rated (off by default). Titles TMDB doesn't have are listed with their IMDb link. Only adds; existing ratings, watches and watchlist entries stay
- **Email Verification** — A new or changed email address is mailed a confirmation link; the link's page confirms it with one button, signed in or not. Edit Profile shows Verified / Unverified and can send the link again. Soft: nothing is blocked for an unverified address
- **"This Wasn't Me" Link** — The notice mailed when an account's email or username changes carries a link that takes the account back: it restores the notified address, replaces the password, signs every device out and mails a link to set a new password. Works once, for 7 days
- **Lockout Help** — A sign-in refused for too many attempts shows how long to wait in a notice that counts down, with a password-reset link when the wait is long; the account's address gets one mail when the limit is reached
- **Registration Modes** — `REGISTRATION=closed` stops new sign-ups on a private instance (the sign-in page hides Register); accounts are then made with `manage.py create_account`, or invited by mail with `--invite` so the user picks their own password

### UI & UX
- **Skeleton Loaders** — Content placeholders while data loads
- **Keyboard & Screen-Reader Friendly** — Every poster card that opens a page is a real link: Tab to it, Enter to open, Ctrl/middle-click for a new tab, with a visible focus outline in both themes; sidebar and bottom-nav entries are links too; icon-only buttons are labelled, and card buttons name their title ("Remove from watchlist: Dune"). Each page has its own tab title ("Watchlist · CINE DB", a movie page uses the movie's name), announced to screen readers after navigation (once the new page has loaded, never the previous page's title). Password fields tell password managers which is current and which is new. Secondary and muted text meets WCAG AA (4.5:1) in both themes. In poster grids the arrow keys move card to card (Home/End to the first and last), `w` adds or removes a focused browse card from the watchlist and `m` marks it watched (never unmarks), through the card's own buttons; `?` lists the keys. An axe scan (WCAG 2.1 A/AA) checks every page in both themes and the main dialogs; its baseline (`e2e/axe-baseline.ts`) is empty since backlog item 76 was fixed, so any violation fails CI
- **Reduced Motion** — With the OS "reduce motion" setting on, page transitions, card hover effects, the Stats count-up, the Stats charts and the title marquee don't animate, and page changes and the Calendar's Jump to Today scroll instantly
- **Fast Pages** — Each movie/TV detail page loads in one TMDB request (`append_to_response`), identical requests in flight are shared, the Django proxy caches TMDB answers (10 min–24 h by kind), library lists load 500 rows per request, images are sized for display (`w342` grid posters, `w1280` backdrops), and trailers load the YouTube player only when you press play
- **TMDB Outages** — When TMDB can't be reached, the server answers with the last copy it fetched (details and genres up to 7 days old, browse lists up to a day; searches only while fresh), and the app shows one notice above the page: "Showing saved data, which may be out of date", or, when nothing was saved, that some pages can't load until TMDB is back. After repeated failures across several requests the server stops asking TMDB for 30 seconds instead of making every request wait out a timeout. Movie and TV detail answers carry only the images and credits the page shows, so they're much smaller
- **Honest Load & Error States** — Every page shows loading, an error with in-place Retry, the empty state, or content — a failed request is never shown as "nothing here". An empty Watched, Watchlist, Lists or Stats page offers its fastest ways to start (browse, import a CSV, restore a backup, rate a few titles, Import from IMDb, and Import from TMDB once the account is connected), with the import dialogs opening in place. Detail pages degrade per section and show "not found" for unknown ids, and the tab title names the state shown ("Movie not found", "Failed to load movie details", "Page Not Found"). With the Watchlist's Watched/Unwatched filter on, it waits for the watched history (skeleton, or the error with Retry), never showing a grid built on missing data. A request that gets no answer (a phone leaving Wi-Fi, a stalled connection) ends after 45 seconds (3 minutes for imports, bulk removals, photo uploads, clearing the library and deleting the account) with "Can't reach the server", so a spinner or a held dialog never waits forever and the action can be tried again
- **Back Stays in the App** — A detail or person page's Back button goes back in history only when there's an in-app page to return to; opened in a new tab or from another site, it goes to Movies, TV Shows or People. Browser Back to People restores its loaded pages and scroll
- **Confirm Buttons Stay Tappable** — On library cards, an icon's tooltip hides while its confirmation is open, so the confirm button is never covered (on touch screens too)
- **Toast Notifications** — Feedback on watchlist, watched, list, follow, and rating actions, shown only after the server confirms; a double-click sends one request and shows one toast. A removal that doesn't ask first (unmarking watched, the watchlist button on cards and detail pages) offers Undo for 6 seconds, which puts the entry back with its original date and details
- **Dark / Light / System** — Cinema-dark (`#0d0f1a`) and light themes, or System (the default on a new device), which follows the device's light/dark setting live; chosen from the sidebar or the phone More drawer, saved per device, and painted from the first frame by `public/theme-boot.js`. Primary buttons carry dark text on gold and links are gold (dark) or brass (light), both set as theme tokens. Gold icons and marks (the phone bar's active entry, rated and score stars, heading icons, a selected genre) take one `--accent` variable, gold in dark and brass in light, as do ticked boxes, switches and picked stars, so none is gold on cream
- **Info Tooltips** — `(i)` tooltips next to non-obvious labels/stats (Stats, Calendar, Lists, Watched, Recommendations, Movie/TV Detail)
- **Password Strength Meter** — Live strength bar under the New Password field when changing your password
- **Unified Typography Scale** — Poppins font throughout; a small `FONT_SIZE` scale (caption/body/emphasis/display) replaces ad-hoc inline sizes
- **Consistent Date Format** — All dates render `dd-mm-yyyy`, independent of the viewer's browser/OS locale
- **Local Dates Across Devices** — "Today" (Calendar, notifications, the Stats heatmap) follows the device's time zone. Each watch is logged with its time zone, so it stays on the same day on every device. The Watched page adds a zone label (e.g. `07-10-2026 · GMT+5:30`) when a watch was logged in a different time zone
- **Animated UI** — Page transitions and card hover effects via Framer Motion (off under reduced motion); long card titles end in an ellipsis with the full title as a tooltip
- **Responsive Layout** — Full sidebar on desktop (≥992px), icon-only collapsed rail on tablet (768–991px), fixed bottom nav with overflow drawer on phones (<768px); the sidebar stays pinned in place while scrolling. On phones, browse pages add a Filters button to the bottom nav. The notification popup stays fully on-screen at every size
- **Manual Sidebar Collapse** — Desktop-only toggle button (fold/unfold icon in the sidebar footer) collapses the 220px sidebar to the same 64px icon rail tablet uses; preference persists in `localStorage` (`cinedb_sidebar_collapsed`)
- **Flash Tooltip** — Clicking a Sidebar or BottomNav icon force-shows its tooltip label for ~1.4s, confirming the destination on layouts where no text label is visible (tablet icon rail, phone bottom nav)
- **App Icon** — Installs and shows in the browser tab with its own gold "C" icon (generated from `public/icon.svg`), with separate maskable icons so Android's round and shaped icons are filled and the mark isn't cut off
- **Installable App** — Install it from the browser (Chrome's "Install app" or "Add to Home screen"); holding its icon offers Search, Watchlist and Rate. On Android the installed app appears in the share menu: share a title from the IMDb or TMDB app and its page opens here, share one from Letterboxd or JustWatch and it is searched, share plain text and it is searched as typed (signed out, it opens after signing in). Needs HTTPS (the `docker-compose.tls.yml` setup); an instance on plain HTTP can't be installed this way. Sharing into it works only on Android: Safari on iOS has no share target

---

## Tech Stack

**Frontend**
- [React 18](https://react.dev/) + [Create React App](https://create-react-app.dev/)
- [TypeScript 5](https://www.typescriptlang.org/) — strict mode
- [React Router 7](https://reactrouter.com/) (`react-router`, as a component router)
- [Ant Design 5](https://ant.design/) + [@ant-design/icons](https://ant.design/components/icon/)
- [Framer Motion](https://www.framer.com/motion/)
- [Recharts](https://recharts.org/) — stats dashboard charts
- [Axios](https://axios-http.com/)

**Backend**
- [Django 5.2 LTS](https://www.djangoproject.com/) + [Django REST Framework](https://www.django-rest-framework.org/)
- [djangorestframework-simplejwt](https://django-rest-framework-simplejwt.readthedocs.io/) — JWT auth
- [scikit-learn](https://scikit-learn.org/) — K-means clustering for recommendations
- [PostgreSQL](https://www.postgresql.org/) + [psycopg2](https://www.psycopg.org/)
- [Ruff](https://docs.astral.sh/ruff/) — Python lint/format, config in `pyproject.toml`

**APIs**
- [TMDB API](https://developer.themoviedb.org/)

---

## Architecture Overview

```mermaid
flowchart LR
    Browser -->|React app| Django["Django REST API"]
    Django -->|"/api/tmdb/*"| TMDB["TMDB API"]
    Django --> Postgres[("PostgreSQL")]
```

All frontend requests — both TMDB lookups and app data (watchlist, watched, ratings, lists, stats, auth) — go to Django. A generic passthrough view proxies `/api/tmdb/*` to the real TMDB API; everything else is served directly from PostgreSQL. This keeps the TMDB API key server-side only; the browser never sees it.

```
backend/
├── cinedb/
│   ├── settings.py              # Django settings (PostgreSQL, JWT, CORS, email, throttle rates);
│   │                            #   fails closed: DEBUG off by default, refuses wildcard/empty ALLOWED_HOSTS,
│   │                            #   missing EMAIL_BACKEND or FRONTEND_URL
│   └── urls.py                  # Root URL config — mounts /api/ and /media/ (no Django admin)
├── userdata/
│   ├── models.py                # WatchlistEntry, WatchedEntry (incl. runtime_minutes, platform),
│   │                            #   RatingEntry, UserList, UserListItem, EpisodeProgress,
│   │                            #   FollowedPerson, UserRecommendationCache (pre-computed rec cache per user),
│   │                            #   TMDBProfile (TMDB OAuth session), Profile (avatar ImageField),
│   │                            #   LoginFailure (per-username failed-password count), AbandonedEntry, MutedTitle,
│   │                            #   DismissedRecommendation, HiddenSuggestion; WatchlistEntry and UserListItem carry a note
│   ├── serializers.py           # DRF serializers (camelCase field aliases, FiniteFloatField, MediaIdentityMixin,
│   │                            #   restated length/range bounds, small input serializers for ad-hoc endpoints)
│   ├── bulk_import.py           # bulk_import(): shared create-only, all-or-nothing bulk endpoint helper;
│   │                            #   answers {added, skipped, ignored, overLimit}, which add up to the entries sent
│   ├── library_limits.py        # Per-user caps (20k watched/watchlist/ratings, 200 lists, 2k items/list,
│   │                            #   1k follows, 20k episode-progress shows)
│   │                            #   checked under a per-user advisory lock
│   ├── pagination.py            # DefaultPagination (PageNumberPagination, page_size=100)
│   │                            #   applied to watchlist/watched/ratings/followed-people lists;
│   │                            #   next/previous are plain page numbers, not absolute URLs
│   ├── auth_views.py            # register, login, profile, avatar upload/delete, password reset + throttle classes,
│   │                            #   SafeTokenRefreshView (guards against a since-deleted token owner),
│   │                            #   revoke-all-sessions on password change/reset
│   ├── health_views.py          # /api/health/ liveness check (never throttled)
│   ├── tmdb_proxy_views.py      # /api/tmdb/* passthrough; retry/timeout budget kept under gunicorn's timeout;
│   │                            #   200s cached in their own `tmdb` cache alias (TTL by path, X-Cache header);
│   │                            #   plain paths only, own deadline pool, TMDB 401/403 → 502, 429 keeps Retry-After;
│   │                            #   detail answers trimmed; saved copy (STALE) on a failed refetch; circuit breaker
│   ├── logging.py               # redact() + RedactingFormatter: strips the TMDB API key and session
│   │                            #   credentials from log output and startup command output
│   ├── watchlist_views.py       # watchlist CRUD (paginated list) + bulk import + bulk remove + pins (PATCH)
│   ├── watched_views.py         # watched CRUD (paginated list) + bulk import + bulk remove
│   ├── abandoned_views.py       # Didn't finish shelf CRUD + bulk import; shelf_lock() vs watched adds
│   ├── bulk_remove.py           # Shared bulk-remove helper (≤500 titles per request, one statement)
│   ├── library_views.py         # POST /api/library/snapshot/ and snapshot/bulk/ (≤50 titles): stored title/poster/score refresh, every collection
│   ├── ratings_views.py         # ratings CRUD (paginated list) + bulk import + TMDB mirror
│   ├── lists_views.py           # user lists + list items CRUD (incl. PATCH rename and `ranked`, item note PATCH, ranked moves) + items bulk remove
│   ├── tmdb_views.py            # TMDB OAuth (request token, session, disconnect), library import, rating push
│   ├── stats_views.py           # stats aggregation + genre cache (cold lookup time-boxed, fallback cached briefly)
│   ├── social_views.py          # episode progress + followed people (paginated list, scope PATCH) + recs
│   │                            #   (time-budgeted); credits cleaned at fetch with roles, own FOLLOWED_POOL,
│   │                            #   late results cached next call; followed-people/upcoming (cache only)
│   ├── notifications_views.py   # New-release + show-news poll (one shared deadline), mark-seen, muted titles
│   ├── dismissed_views.py       # Titles hidden from For You: list, add, remove, bulk restore
│   ├── suggestion_views.py      # Follow suggestions (cast of watched titles, cache rows only; counts saved per user) + hidden people CRUD/bulk
│   ├── rewatch_views.py         # Later viewings of watched titles: list, log, remove, bulk restore; removed with the watch
│   ├── show_news.py             # Tracked shows' status/last/next episode and season sizes, show_status cache, ≤20 fetches per request
│   ├── up_next_views.py         # Up Next: each in-progress show as behind, stalled, on the latest episode, unplaced or not checked
│   ├── deadline_fetch.py        # DeadlineFetcher: per-id TMDB fetches under a deadline, late results kept, a 404 saved as settled,
│   │                            #   failures logged by type only; show facts also keep a 7-day fallback copy, its services shared with the value;
│   │                            #   fetch_groups(): several sources in one loop; read_cached(): several sources' caches, one read each
│   ├── company_news.py          # Followed studios' releases (two discover calls), company_news cache, ≤10 per poll
│   ├── title_facts.py           # Watchlist movies' release days, runtime, genres and services per region, title_facts cache; digital_release()
│   ├── watchlist_facts.py       # Watchlist titles to look up (pinned, then newest) and their movie and show facts together
│   ├── watchlist_facts_views.py # watchlist/upcoming (calendar) and watchlist/facts (page filters): 500-title pages
│   │                            #   (offset, next), ≤20 fetches, 10 s
│   ├── company_views.py         # Followed studios: list, follow, unfollow, bulk restore
│   ├── services_views.py        # The user's streaming services: list, add, remove, bulk restore
│   ├── urls.py                  # /api/ endpoint routing
│   ├── recommendations.py       # K-means genre clustering + followed-people recommendations;
│   │                            #   _compute_for_you / _compute_personalized are standalone fns
│   │                            #   called by views (cache hit) and management command (pre-compute)
│   ├── management/
│   │   ├── accounts.py                     # Account creation under registration's rules, shared by
│   │   │                                   #   create_account and seed_demo (password prompt / stdin)
│   │   └── commands/
│   │       ├── compute_recommendations.py  # Management command: pre-computes rec cache for all users;
│   │       │                               #   run at startup by both paths; skips users backing off
│   │       │                               #   after a TMDB failure, claims each stale user's row
│   │       │                               #   (claim_stale_refresh) so no poll computes it twice
│   │       ├── doctor.py                   # On-demand live checks: TMDB key, mail login, session decrypt counts,
│   │       │                               #   cache tables, migrations; redacted, read-only, exit 1 on a failure
│   │       ├── prune_media_cache.py        # Deletes TMDBMediaCache rows past CACHE_TTL_DAYS that no watched
│   │       │                               #   entry uses (startup step, both paths)
│   │       ├── seed_demo.py                # Creates an account with a two-year demo library from
│   │       │                               #   demo_library.json through the bulk views (no TMDB call)
│   │       └── rotate_tmdb_sessions.py     # Re-encrypts stored TMDB sessions under the first TMDB_SESSION_KEYS key
│   │                                       #   (rows locked, so a concurrent connect/disconnect is kept)
│   ├── demo_library.json        # Bundled real TMDB titles, people and shows for seed_demo (generated once)
│   ├── secret_fields.py         # EncryptedSessionField: TMDB session_id encrypted at rest (Fernet/MultiFernet)
│   ├── genre_families.py        # Maps TMDB movie/TV genre ids into shared families (recs + Stats);
│   │                            #   discover calls convert back to each type's own ids
│   ├── tmdb_client.py           # Server-side TMDB API client: the one pooled, retrying session every TMDB call uses
│   └── tests/                   # pytest suite (see ## Testing)
├── docker-entrypoint.sh         # Prod container entrypoint: migrate → createcachetable → gunicorn
│                                #   (threaded: WEB_WORKERS (default 3) × 8 threads), with flushexpiredtokens and
│                                #   prune_media_cache (each capped at 60s) → compute_recommendations
│                                #   (capped at 30s) running in the background beside it
├── warmup.py                  # Time-boxed best-effort startup steps (token flush, media-cache prune, recommendations warm-up) used by start.py, which starts runserver first and runs them beside it
├── pytest_dev_env.py            # pytest plugin (-p in pytest.ini): defaults DEBUG=True before settings load
└── manage.py

src/
├── api/
│   ├── tmdb.ts                  # TMDB API calls — typed, proxied through Django;
│   │                            #   filtersToTMDBParams() accepts mediaType to correctly
│   │                            #   map year/sort params for movies vs TV
│   └── userApi.ts               # Axios instance with Bearer token + auto 401 refresh;
│                                #   exports fetchStats, episode-progress helpers,
│                                #   followed-people helpers, requestPasswordReset,
│                                #   confirmPasswordReset
├── components/
│   ├── AuthStage.tsx            # Account pages' stage: beam, Wordmark (h1), tagline, card; adapts to height and
│   │                            #   sets interactive-widget=resizes-content while mounted (Android keyboard)
│   ├── Wordmark.tsx             # "CINE DB" wordmark (sidebar and account pages); theme-scoped color in App.css
│   ├── layout/
│   │   └── FilterPanel.tsx      # Advanced filter UI (Ant Design Drawer, right-side)
│   ├── ui/
│   │   └── StarRating.tsx       # Ant Design Rate (1–10, the theme's star color: gold dark, brass light; keyboard accessible)
│   ├── watchlist/
│   │   ├── RatingModal.tsx      # Modal + Form for rating + review
│   │   └── TonightFilterControls.tsx # Watchlist's length, genre and "On my services" filters, Surprise me
│   ├── ErrorBoundary.tsx        # Per-route error screen: Go back, Copy details (crashReport), Refresh; root one Refresh only
│   ├── ThemeChoice.tsx          # Dark/Light/System choices; ThemeSegmented for the phone More drawer (sidebar uses a Dropdown)
│   ├── KeyboardHelp.tsx         # "Keyboard shortcuts" dialog opened by ? (grid, card and rate-page keys)
│   ├── UpdateNotice.tsx         # "A new version is available" bar (Reload / Later); checks on return to the tab,
│   │                            #   at most every 10 min (deploy-safe-tabs)
│   ├── Sidebar.tsx              # Desktop (≥992px): 220px left nav, shows username/sign-out when authed;
│   │                            #   collapses to a 64px icon-only rail on tablet (768-991px, CSS-only via App.css)
│   │                            #   or manually via footer toggle on desktop (persisted, .sidebar-collapsed class)
│   ├── BottomNav.tsx            # Phone (<768px): fixed bottom nav + overflow drawer
│   ├── SearchBox.tsx            # Input.Search with recent-search history dropdown; `/` focuses the sidebar's
│   ├── ImdbLookup.tsx           # Search page: looks a pasted IMDb id up on TMDB and opens the match
│   ├── HeroBanner.tsx           # Trending title hero with backdrop and CTA
│   ├── SkeletonCard.tsx         # Skeleton placeholder for media cards
│   ├── LoadError.tsx            # Shared failed-load / not-found state (antd Result) with optional in-place Retry
│   ├── LinkButton.tsx           # antd Button that is a real link (href), plain clicks routed in-app
│   ├── LoadMoreError.tsx        # Inline "Couldn't load more" + Retry under an infinite-scroll grid
│   ├── TrailerEmbed.tsx         # YouTube thumbnail + play button; youtube-nocookie iframe only after activation
│   ├── CardLink.tsx             # Real router <Link> for any card that opens a page (Tab/Enter, new tab,
│   │                            #   focus outline); optional onNavigate for click-time router state
│   ├── PosterPlaceholder.tsx    # Real DOM "No Image" fallback (not an SVG image) so the text
│   │                            #   inherits Poppins; used at every no-poster call site; optional
│   │                            #   children replace the text (Episode Guide's hidden still)
│   ├── SectionHeader.tsx        # Divider + Title section heading, shared by Movie/TV detail pages
│   ├── WatchProviders.tsx       # Streaming/rent provider logos with deep links, shared by Movie/TV detail pages
│   ├── MediaCardGrid.tsx        # Poster-card grid (Recommendations/Similar/credits), shared by Movie/TV detail
│   │                            #   and Person pages; optional section title and per-item subtitle, limit=20 default
│   ├── ReviewsSection.tsx       # 2-column review cards, shared by Movie/TV detail pages; optional yourTake slot first
│   ├── DetailHeader.tsx         # Backdrop, Back, poster, title, action row and the rate/list/mark-watched dialogs,
│   │                            #   shared by Movie/TV detail pages (fed by hooks/useTitleActions)
│   ├── YourTakeCard.tsx         # The user's score, its gap from TMDB's, review and rating day, first in a detail page's Reviews
│   ├── ConfirmIconButton.tsx    # Icon button + Popconfirm; its Tooltip hides while the confirm is open
│   ├── CrossTabSync.tsx         # Mounted once in index.tsx: reloads collections another tab of the same
│   │                            #   account changed, quietly, batched, one at a time, only while visible
│   ├── RateQueuePrompt.tsx      # "N watched titles aren't rated · Rate them" (Watched, Recommendations)
│   ├── HotTakes.tsx             # Stats' Hot takes: rating habit, contrarian score, guilty pleasures / not for you
│   ├── ImportProgress.tsx       # "Looking up posters: n / total" status line for imports
│   ├── LibraryItemCard.tsx      # Poster + Card.Meta + icon-action card, shared by Watchlist/Watched/List-detail pages
│   │                            #   (poster is a CardLink to the `to` path; action buttons stay outside it)
│   ├── PersonCard.tsx           # Browse card for People listing + search results + Following page
│   │                            #   (department tag, Follow button; poster is a CardLink); person prop is a minimal structural
│   │                            #   type (id/name/profile_path/known_for_department?), not full TMDBPersonSummary
│   ├── AddToListModal.tsx       # Shared "Add to List" modal (search lists, inline create), used by
│   │                            #   Movie/TV detail pages instead of two separate bare-checkbox modals
│   ├── MarkWatchedModal.tsx     # Shared "Mark as Watched" confirm modal — auto-fetches runtime + streaming
│   │                            #   platforms from TMDB given just mediaId/mediaType; used by every
│   │                            #   watched-toggle icon app-wide (detail pages, browse/search/rec cards)
│   ├── EpisodeGuide.tsx         # Season/episode list for TV detail pages; episode list for the selected
│   │                            #   season sits behind its own collapse toggle; spoiler shield hides
│   │                            #   episodes past your progress (per-episode reveal, device switch)
│   ├── CSVUploadModal.tsx       # CSV import modal with preview + TMDB poster enrichment
│   ├── TmdbImportModal.tsx      # Import from TMDB: reads the connected account's ratings + watchlist, add-only
│   ├── ImdbImportModal.tsx      # Import from IMDb: file → counts → paced lookups, batch writes, Stop/Continue
│   ├── TmdbImportOffer.tsx      # Opens that import once after a successful TMDB connect (router-state flag)
│   ├── ProfileModal.tsx         # Edit profile, tabbed (Account / Data & TMDB / Devices / Danger Zone): avatar upload,
│   │                            #   change password w/ strength meter, backup + clear library + delete account (password-confirmed), TMDB OAuth connect
│   ├── DevicesTab.tsx           # Edit Profile's Devices tab: live sign-in sessions, sign out one / all others
│   ├── LibraryRepair.tsx        # Edit Profile's repair section: missing posters, watches without a time zone
│   ├── PasswordStrengthMeter.tsx # Live strength bar + label under New Password, used by ProfileModal
│   ├── RegionSelect.tsx         # Region setting (Data & TMDB tab), options from TMDB's watch-provider regions
│   ├── MyServicesPicker.tsx     # My services setting (Data & TMDB tab): the region's services, stores left out
│   ├── Movies.tsx / TVShows.tsx # Browse/Anime grids; both map a memoized per-item MediaCard
│   ├── MediaCard.tsx            # Movie/TV poster card (browse grids + Search tabs), fed by utils/mediaSummary's toMediaSummary; icon-only actions that wrap
│   ├── DidNotFinishButton.tsx   # Detail-page "Didn't finish" action + dialog (optionally leaves the watchlist)
│   ├── SelectionBar.tsx         # Select mode bar: count, select all on page, Done
│   ├── LibrarySelectTools.tsx   # Select-mode actions: Add to list, Mark watched, Remove
│   ├── BulkMarkWatchedDialog.tsx # Marks a selection watched: paced runtime lookups, one bulk write
│   ├── TmdbPushModal.tsx        # Send my ratings to TMDB: diff, progress, resume
│   ├── FollowScopeSelect.tsx    # Follow scope picker (everything / acting / directing & writing)
│   ├── FollowNudge.tsx          # After a 9+ rating: follow the director/creators and the lead
│   ├── MutedTitlesSection.tsx   # Following page: titles hidden from notifications, Unmute each
│   ├── FollowSuggestions.tsx    # Following page: people from your watched titles' casts, Follow / Not interested
│   ├── RewatchControls.tsx      # Detail page: Log a rewatch, "Watched 3×"
│   ├── LogRewatchDialog.tsx     # MarkWatchedModal in its rewatch mode
│   ├── ViewingsDialog.tsx       # Every viewing by day, Remove per rewatch
│   ├── HiddenPeopleSection.tsx  # Following page: people hidden from suggestions, Restore each
│   ├── useImportDialogs.tsx     # The CSV, IMDb, TMDB and backup import dialogs for every page that offers them
│   ├── NoteDialog.tsx           # Edit a watchlist or list entry's note (200 characters)
│   ├── lists/MoveToPositionDialog.tsx # Type the place a ranked list's title moves to
│   ├── HiddenRecommendations.tsx # For You: collapsed "Hidden from For You" list, Show again
│   ├── StartEmpty.tsx           # Empty library pages' ways to start (buttons; the first primary, routes as links)
│   ├── ScoreTag.tsx             # TMDB score on its rating color, with the text color that stays readable
│   ├── LinkTags.tsx             # Studios and keywords as link tags on both detail pages
│   ├── CompanyFollowButton.tsx  # Follow / Following on a company page; disabled while follows load or failed
│   ├── FollowedStudiosSection.tsx # Following page: followed studios, linking to their pages, Unfollow
│   ├── home/                    # Home's strips: HomeStrip shell + StripPoster, ContinueWatchingStrip
│   │                            #   (episode progress + cached show details), ForYouStrip (For You's read)
│   ├── MovieDetails.tsx         # Includes add-to-list with checkbox toggle (add + remove)
│   └── TVShowDetails.tsx        # Includes episode progress tracker; add-to-list with toggle
├── context/
│   ├── AppContext.tsx            # Composes UIContext + WatchlistContext + WatchedContext + RatingsContext
│   ├── UIContext.tsx             # theme preference (Dark/Light/System) + resolved theme, search, adult toggle, region
│   │                             #   (applied genres live in App.tsx)
│   ├── WatchlistContext.tsx      # Wraps useWatchlist()
│   ├── WatchedContext.tsx        # Wraps useWatched()
│   ├── RatingsContext.tsx        # Wraps useRatings()
│   ├── AuthContext.tsx           # login, register, logout — persists user in localStorage
│   ├── ListsContext.tsx          # User lists state
│   ├── AbandonedContext.tsx      # Wraps useAbandoned() (Didn't finish shelf)
│   ├── RewatchesContext.ts      # useRewatches(): later viewings, loaded on first use
│   ├── RewatchesProvider.tsx    # Their writes; drops a title's rewatches when it leaves the watched list
│   ├── FollowedPeopleContext.tsx # App-wide followed-people state; fetches lazily on first consumer
│   ├── FollowedCompaniesContext.tsx # App-wide followed-studios state (follow-studios); lazy like followed people
│   ├── MyServicesContext.tsx    # The user's streaming services (my-services); lazy, one request per change, in one queue
│   ├── MutedTitlesContext.tsx   # Titles hidden from notifications; list fetched lazily, mute/unmute refresh the bell
│   ├── useAppContext.ts          # Back-compat shim merging the 4 split contexts into the original shape
│   └── useListsContext.ts
├── hooks/
│   ├── useWatchlist.ts          # Async CRUD → /api/watchlist/ (walks pagination via fetchAllPages)
│   ├── useLibraryPagination.ts  # ?page/?pageSize pagination for Watched, Watchlist and Ratings
│   ├── useLibraryCollection.ts  # Shared load core for watched/watchlist/ratings/Didn't finish (session, reloads, hasLoaded)
│   ├── useWatched.ts            # Async CRUD → /api/watched/; includes reload() for bulk-import sync
│   ├── useRatings.ts            # Async CRUD → /api/ratings/
│   ├── useRateTitle.ts          # save/remove for every RatingModal caller: one toast wording, errors rethrown
│   ├── useTitleActions.ts       # A detail page's title actions: watchlist/watched/rate/list, dialogs, follow nudge
│   ├── useAbandoned.ts          # Async CRUD → /api/abandoned/; drops rows the watched history holds
│   ├── useSelection.ts          # useSelectMode(): select mode, shift ranges, cleared on page/filter change
│   ├── useLibrarySnapshotRefresh.ts # Detail page → refreshSnapshot() when a stored copy is stale
│   ├── useLists.ts              # Async CRUD → /api/lists/ (items carry _itemId for DELETE)
│   ├── useEpisodeProgress.ts    # Fetch/update/delete episode progress → /api/episode-progress/; useEpisodeProgressChanged()
│   ├── useFollowedPeople.ts     # Reader for FollowedPeopleProvider (follow/unfollow → /api/followed-people/)
│   ├── useFollowedCompanies.ts  # Reader for FollowedCompaniesProvider (follow/unfollow → /api/followed-companies/)
│   ├── useMyServices.ts         # Reader for MyServicesProvider
│   ├── useWatchlistReleases.ts  # The calendar's releases from every page of the watchlist, with "check more"
│   ├── useWatchlistFacts.ts     # Watchlist facts, page by page until nothing new comes; a title new to the list is looked up
│   ├── useTonightFilters.ts     # The Watchlist's length, genre and On my services filters
│   ├── useRegionProviders.ts    # Every service TMDB lists for a region, movies and TV merged
│   ├── useBrowseFilters.ts      # The browse grids' applied filters as discover params, "On my services" included
│   ├── useTmdbConnected.ts      # One TMDB status read for an empty page's import offer; false until known
│   ├── useNotifications.ts      # NotificationsProvider (single poller, visible tabs only) + reader hook
│   ├── useMuteTitle.ts          # "Not interested" / unmute with their toasts (Undo)
│   ├── useHidePerson.ts         # The same for a suggested person: hide/restore with their toasts
│   ├── useSessionState.ts       # State kept in sessionStorage: text, switch, choice
│   ├── useUndoableRemoval.ts    # unwatch/unlist: the instant removals, with Undo
│   ├── useRewatchLoss.ts        # Asks before an unmark that takes rewatches with it
│   ├── useDismissedRecommendations.ts # For You's dismissals: lazy list, dismiss/undismiss, clear/restore events
│   ├── useHiddenSuggestions.ts  # People hidden from follow suggestions: hide/restore, cross-tab reload
│   ├── useInfiniteScroll.ts     # IntersectionObserver for infinite scroll + scroll restoration
│   ├── usePaginatedFetch.ts     # Shared fetch-page-1/loadMore/restore-on-back-nav logic for
│   │                            #   Home/Anime/People/Search; error + retry(), drops stale-query responses;
│   │                            #   a Back-restore fetches 4 pages at a time and Retry restores them again
│   ├── useToast.ts              # Memoized App.useApp() toast wrapper; identical messages collapse
│   ├── useLocalStorage.ts       # Generic localStorage hook
│   ├── useRegion.ts             # The device's region setting (UIContext), for TMDB region data
│   ├── useValidId.ts            # `:id` route param as a TMDB id (positive int ≤ INT32_MAX) or null;
│   │                            #   detail/person pages show not-found instead of building a proxy path
│   ├── useRecentSearches.ts     # Last 5 searches (shared by the Sidebar and BottomNav search boxes)
│   ├── useActionIconColor.ts    # Idle watched/watchlist icon color: gold (dark) / theme text color (light)
│   ├── useScrollBehavior.ts     # Programmatic scroll behavior: instant under reduced motion, else smooth
│   ├── useGridKeys.ts           # Poster-grid keys: arrows by card position, Home/End, w/m via the card's data-card-action buttons
│   ├── useLatestOnly.ts         # Applies only the latest of overlapping async reads (import dialogs' file picks)
│   ├── useLinkAction.ts         # One press of a mailed link's button (verify email, undo change): 400 = invalid link
│   └── useFlashTooltip.ts       # Force-shows a nav icon's tooltip for ~1.4s after click,
│                                #   used by Sidebar.tsx and BottomNav.tsx
├── pages/
│   ├── HomePage.tsx             # /movies and /tv — HeroBanner, recently watched strip, infinite scroll
│   ├── SearchPage.tsx           # /search — live results across movies, TV, and people
│   ├── AnimePage.tsx            # /anime — filtered TV browse (keyword 210024)
│   ├── MovieDetailPage.tsx      # /movie/:id
│   ├── TVDetailPage.tsx         # /tv/:id
│   ├── UpNextPage.tsx           # /up-next — shows in progress: behind, on the latest episode, stalled, other, not checked yet
│   ├── PersonPage.tsx           # /person/:id — bio, filmography, follow button
│   ├── PeoplePage.tsx           # /people — popular people browse with infinite scroll + own search box
│   ├── WatchlistPage.tsx        # /watchlist — search, sort, type/watched filters, export CSV (protected)
│   ├── PersonalHomePage.tsx     # /home — where / and sign-in land: strips of what the app knows about you (protected)
│   ├── WatchedPage.tsx          # /watched — search, sort, type filter, Export menu: CSV or Letterboxd (protected)
│   ├── RatingsPage.tsx          # /watched/ratings — every rating, searchable by title or review, edit/delete (protected)
│   ├── CollectionPage.tsx       # /collection/:id — a franchise in release order, seen marks, add unseen to watchlist
│   ├── DiscoverByPage.tsx       # /company/:id and /keyword/:id — discover grid, Movies/TV + sort in the address
│   ├── DidNotFinishPage.tsx     # /watched/didnt-finish — the Didn't finish shelf (protected)
│   ├── RateQueuePage.tsx        # /watched/rate — rate unrated watched titles one tap at a time (protected)
│   ├── WelcomePage.tsx          # /welcome — after sign-up, rate popular titles you've seen to seed For You (protected)
│   ├── ListsPage.tsx            # /lists — create/delete lists, search/sort, poster theme image per card (protected)
│   ├── ListDetailPage.tsx       # /lists/:id — rename, item search/sort/type filter, scoped CSV import,
│   │                            #   export CSV, clear, delete (protected)
│   ├── StatsPage.tsx            # /stats — watch history charts (protected)
│   ├── FollowingPage.tsx        # /following — manage followed people (protected)
│   ├── CalendarPage.tsx         # /calendar — 60-day release lookahead + iCal export (protected)
│   ├── RecommendationsPage.tsx  # /recommendations — personalized + followed-people recs, search/type filter,
│   │                            #   watch/watchlist toggle icons per card (protected)
│   ├── LoginPage.tsx            # /login
│   ├── RegisterPage.tsx         # /register
│   ├── ForgotPasswordPage.tsx   # /forgot-password — email-based reset link request
│   ├── ResetPasswordPage.tsx    # /reset-password/:uid/:token — set new password from link
│   ├── VerifyEmailPage.tsx      # /verify-email/:token — confirm an email address with one button (signed in or out)
│   ├── UndoChangePage.tsx       # /undo-change/:token — "this wasn't me": secure the account from a change notice
│   ├── TMDBCallbackPage.tsx     # /tmdb-callback — completes TMDB OAuth session exchange
│   └── NotFoundPage.tsx         # Any unknown path — "Page not found" + link to Movies (URL kept)
├── utils/
│   ├── letterboxdExport.ts      # Letterboxd import CSV from watched + rated movies (letterboxd-export)
│   ├── rewatchesByTitle.ts      # Rewatches grouped per title
│   ├── compareRank.ts           # Sort by rank, unranked last
│   ├── entryGone.ts             # EntryGoneError: a note write for a watchlist/list entry removed meanwhile
│   ├── export.ts                # downloadCSV / downloadJSON helpers; CSV cells neutralized against formulas;
│   │                            #   templateRows() for the CSV import templates
│   ├── crashReport.ts           # Crash screen's report: version, route pattern (no address values), cleaned error, time
│   ├── lazyPage.ts              # React.lazy for route pages: a missing chunk after a deploy reloads the tab once
│   ├── appVersion.ts            # Running vs served /static/js/ script set (the new-version check)
│   ├── documentTheme.ts         # applyDocumentTheme(): body/html class, color-scheme, theme-color (before render + on change);
│   │                            #   readStoredThemePreference/resolveTheme (System follows prefers-color-scheme)
│   ├── backup.ts                # Backup ZIP v3 build/parse (manifest, ratings, lists, follows, episode progress); v1/v2-compatible import
│   ├── accountParts.ts          # readAccountParts(): the collections no context holds, for the backup and a restore's comparison
│   ├── backupDiff.ts            # Backup vs library before a restore: account read, diff, picked subset, list pairing
│   ├── csvParse.ts              # RFC 4180 CSV parser (quoted newlines, BOM, delimiter detection),
│   │                            #   strips export.ts's formula-neutralizing `'`; per-column parsers (strict
│   │                            #   parseId, real-moment times) shared by every importer incl. backups
│   ├── crossTabSync.ts          # collectionsForWrite (write path → collection names) and the BroadcastChannel
│   │                            #   announce (names + account id only, coalesced 500 ms, sent on pagehide)
│   ├── goBack.ts                # Detail/person Back: `from`, else history only if an in-app entry, else section
│   ├── pacedLookup.ts           # Paced TMDB lookups (90/min, 4 in flight, waits out 429 Retry-After)
│   ├── importPosters.ts         # Import poster/score lookups through pacedLookup: once per title, file values win, reports misses
│   ├── importSummary.ts         # notAddedParts(), resultLine(): import result text for rows without an id, past a library limit or failed
│   ├── importRunner.ts          # runImport(): paced lookups in batches of 200, each written before the next; stop, continue, session guard
│   ├── imdbCsv.ts               # IMDb export reader: columns by name, kind guess, left-out counts, duplicate ids once
│   ├── imdbImport.ts            # imdbTargets(): which collections an IMDb import writes (watched only on request, noon UTC)
│   ├── safeUrl.ts               # safeHttpUrl(): third-party URL → link target only if http(s)
│   ├── ics.ts                   # Calendar .ics builder (DTSTAMP, text escaping, 75-octet folding)
│   ├── tmdbPages.ts             # Caps TMDB total_pages at its 500-page limit
│   ├── inflight.ts              # createInflight(): per-item dedupe of in-flight mutations; other actions
│   │                            #   queue behind, runExclusive() for clears, group() per list; repeats
│   │                            #   never join across a clear/write queued after them
│   ├── guardedReload.ts         # Library reload rerun if a write settled while it was in flight;
│   │                            #   only the newest of overlapping reloads applies, older ones settle with it
│   ├── personLabel.ts           # Followed person's name, "Person <id>" when blank
│   ├── mediaLabel.ts            # Stored library title, "Untitled (#<id>)" when blank; the library hooks' single adds send it
│   ├── upNext.ts                # Up Next's groups and each show's status in words
│   ├── tonightFilters.ts        # Judges a title by length, genre and services: pass, fail or not known
│   ├── releaseWindow.ts         # The Release Calendar's window in device days
│   ├── tmdbId.ts                # parseTmdbId()/isTmdbId(): a whole number from 1 to INT32_MAX
│   ├── titleLink.ts             # parseTitleLink(): TMDB/IMDb/Letterboxd/JustWatch links
│   ├── findAnswer.ts            # findDestination() and pickFindResult(): what TMDB's /find answered for an IMDb id
│   ├── queryParams.ts           # parseIntParam()/pickKey(): address values with safe fallbacks
│   ├── foldText.ts              # foldText()/matchesQuery(): accent- and case-insensitive text filters
│   ├── keyTargets.ts            # isForeignTarget()/hasCommandModifier(): page keys skip fields, dialogs, menus, drawers
│   ├── onThisDay.ts             # Home's "On this day": earlier years' watches on today's date, by logged day
│   ├── detailLinks.ts           # A detail answer's studios and keywords, checked and capped
│   ├── companyLabel.ts          # Studio name for display, "Studio <id>" when blank
│   ├── notificationItem.ts      # A bell item's line, source ("New from <person>" / "From <studio>") and link
│   ├── watchlistPins.ts         # Pinned titles first (newest pin first): Watchlist's Pinned band and Home
│   ├── userScore.ts             # A 0.5–10 score as shown (halves with one decimal); its gap from TMDB's in words
│   ├── region.ts                # deviceRegion(), toRegion(), regionName(), pickRegion(): region data with a labelled US fallback
│   ├── myServices.ts            # savedNone(): services loaded and none saved (outside the hook, which tests mock whole)
│   ├── initials.ts              # getInitials(): fallback avatar text (sidebar, bottom nav, profile)
│   ├── settled.ts               # settledData()/isNotFound() helpers for Promise.allSettled pages
│   ├── postLoginPath.ts         # Where to go after sign-in (state.from path+query+hash, else /movies);
│   │                            #   shared by LoginPage and App's signed-in auth-page redirect
│   ├── apiError.ts              # getApiError(error) — normalizes axios/DRF errors to a string
│   ├── fetchAllPages.ts         # Walks a DRF-paginated endpoint's pages and concatenates results
│   │                            #   (optional pageSize, up to 500; falls back to a plain array response)
│   ├── appended.ts              # resultsOf/arrayOr/objectOr shape guards for append_to_response parts
│   ├── mediaSummary.ts          # toMediaSummary(item, type): TMDB movie/TV list item → MediaCard props (title vs name,
│   │                            #   year via yearOf(): the date text's year, never a Date)
│   ├── filterByGenreOverlap.ts  # Keeps items sharing >=half a source title's genres (malformed items
│   │                            #   dropped, missing genre lists tolerated); falls back
│   │                            #   to the unfiltered list if that would empty the result — used by
│   │                            #   Movie/TV detail pages' Recommendations and Similar sections
│   ├── watchRuntime.ts          # prefillRuntime(): Mark as Watched runtime (movie runtime, TV episodes × runtime)
│   ├── watchDate.ts             # watchedAtFor(): Mark as Watched's date choice → noon local of the day, or now
│   ├── spoilerShield.ts         # isEpisodeHidden(): which episodes the Episode Guide hides
│   ├── finishShow.ts            # isFinalEpisode(): progress at the last aired episode of an ended show
│   ├── followNudge.ts           # nudgeCandidates(): director/creators and lead from the loaded credits
│   ├── pageVisibility.ts        # isPageVisible(): the notifications poll pauses in hidden tabs
│   ├── personCredits.ts         # Person credits newest first; mergeCrew() = one card per title, jobs joined; seenCount()
│   ├── listImport.ts            # orderForImport(): undated rows reversed so a list keeps file order
│   ├── plural.ts                # plural(): a count with its noun ("1,234 titles")
│   ├── ratingQueue.ts           # buildRatingQueue()/countUnrated(): watched titles without a rating, newest first
│   ├── listTools.ts             # saveTitlesAsList(), listToolSummary(): duplicate, merge, save as list
│   ├── bulkMarkWatched.ts       # lookupRuntimes(): paced runtime lookups for a marked-watched selection
│   ├── restoreEntry.ts          # Puts one removed watch or watchlist entry back through its bulk endpoint
│   ├── removeMany.ts            # removeManyAction(): a bulk remove joins only the same selection
│   ├── librarySnapshot.ts       # snapshotUpdate(): stale stored title/poster/score (SCORE_STEP 0.1)
│   ├── tmdbRatingPusher.ts      # ratingsToPush() diff + pushRatings() loop (2 per request, 429 waited out)
│   ├── titleKey.ts              # titleKey(id, type): "movie-550"-style key, shared by the library hooks and pages
│   └── passwordStrength.ts      # getPasswordStrength() — dependency-free heuristic (length/case/digit/symbol),
│                                #   used by PasswordStrengthMeter.tsx
├── constants/
│   ├── ui.ts                    # pageVariants (Framer Motion), IMG_URL, POSTER_URL (w342), BACKDROP_URL (w1280),
│   │                            #   RATING_GOLD, WATCHED_GREEN, IN_WATCHLIST_BLUE, ON_GOLD_TEXT,
│   │                            #   AVATAR_INITIALS_TEXT — shared across pages
│   ├── genres.ts                # Static TMDB genre list for filter UI
│   ├── limits.ts                # INT32_MAX (the server's integer bound: imported ids, route ids)
│   ├── app.ts                   # APP_VERSION (REACT_APP_VERSION from package.json at build time, else "dev")
│   ├── network.ts               # REQUEST_TIMEOUT_MS (45 s, every client's default) and LONG_REQUEST_TIMEOUT_MS
│   │                            #   (180 s: bulk chunks/removes, avatar, clear library, delete account)
│   ├── providers.ts             # PROVIDER_SEARCH_URLS — TMDB provider_id → deep-link URL builder
│   ├── taste.ts                 # LIKED_ABOVE / isLiked() — a rating above 4 seeds recommendations (mirrors the backend)
│   ├── followScopes.ts          # FollowScope values and labels (mirrors FollowedPerson.scope)
│   └── media.ts                 # resolveAvatarUrl() — resolves a user's relative avatar_url against
│                                #   REACT_APP_MEDIA_BASE_URL (empty = same-origin; dev goes through CRA's proxy)
├── theme/
│   └── antdTheme.ts             # Ant Design ConfigProvider tokens: dark / light
└── types/
    ├── domain.ts                # MediaType, WatchlistEntry, RatingEntry, UserList…
    ├── tmdb.ts                  # All TMDB API response shapes
    ├── context.ts               # AppContextType, ListsContextType
    └── index.ts                 # Barrel re-export
```

**Key design decisions:** the sections above cover structure; the reasoning behind specific choices — auth token handling, pagination quirks, responsive-breakpoint implementation, the recommendation engine's caching strategy, and dozens more — lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) rather than inline here, to keep this file scannable.

---

## Quick Start

### Prerequisites

- Node.js 22 LTS (`.nvmrc`; `package.json` `engines`, same as CI and the Docker image)
- Python 3.12 (Anaconda recommended)
- PostgreSQL
- A free [TMDB API key](https://developer.themoviedb.org/docs/getting-started)

### Installation

1. Install frontend dependencies:

```bash
npm install
```

2. Install backend dependencies:

```bash
pip install -r backend/requirements.txt -c backend/constraints.txt
```

Backend versions are pinned: `requirements.txt` lists the direct dependencies, and the generated `constraints.txt` pins every transitive one. Docker and CI install with the same pair.
To update one, edit its pin in `requirements.txt` (or `requirements-test.txt`), regenerate `constraints.txt` with the command in its header, then run `pytest backend/`.

3. Set up environment variables — see [Environment Variables](#environment-variables) below. Point `DJANGO_PYTHON` in the root `.env` at the Python you installed the backend requirements into (`npm run dev` falls back to `python` on the `PATH` without it):

```bash
DJANGO_PYTHON=/path/to/envs/cinedb/python
```

4. Run Django migrations:

```bash
python backend/manage.py migrate
```

5. (Optional) Pre-compute recommendation cache:

```bash
python backend/manage.py compute_recommendations
```

> This runs automatically at backend startup, beside the already-running server. Run manually to warm the cache before first use.

6. Start the React dev server and Django together:

```bash
npm run dev
```

The React app runs at `http://localhost:3000`. The Django API runs at `http://localhost:8000`, and the app reaches it same-origin: CRA's dev `proxy` (`package.json`) forwards `/api` and `/media` to Django on port 8000 (over IPv4, see `package.json`), so there are no CORS preflights. Restart `npm run dev` after changing `proxy`.

> **Note:** Both must be running for the app to work fully. `npm run dev` starts them together using `concurrently` (and first runs `kill-port 3000 8000` to clear anything left over from a previous run).

### Available Scripts

| Command                     | Description                                           |
| --------------------------- | ----------------------------------------------------- |
| `npm run dev`                | Start React and Django together (recommended, same as `npm start`) |
| `npm start`                 | Same as `npm run dev`                                 |
| `npm run django`            | Start Django API server only (`scripts/run-django.js`, interpreter from `DJANGO_PYTHON`) |
| `npm run build`             | Production build                                      |
| `npm test`                  | Run Jest unit tests                                   |
| `npx playwright test`       | Run E2E tests (starts React dev server automatically) |
| `npx prettier --check src/` | Check formatting (config in `.prettierrc`)            |
| `npx prettier --write src/` | Auto-format all source files                          |
| `ruff check backend/`       | Lint Python backend (config in `pyproject.toml`)      |
| `pytest backend/`           | Run Django backend unit tests (needs `backend/requirements-test.txt`) |

---

## Environment Variables

### `.env` — Frontend (CRA dev server, project root)

Local development only. `DJANGO_PYTHON` names the Python that `npm run dev`/`npm start`/`npm run django` run Django with (a shell variable of the same name wins; unset means `python` on the `PATH`). `HOST` and `DANGEROUSLY_DISABLE_HOST_CHECK` are only for LAN access (see `### LAN Access` below). CRA reads the file but exposes only `REACT_APP_*` names to the bundle; nothing server-side lives here. See `.env.example`.

### `backend/.env` — Django

```
# With DEBUG off: 50+ characters, 5+ distinct, no django-insecure- prefix
# (python -c "import secrets; print(secrets.token_urlsafe(50))")
SECRET_KEY=your-django-secret-key
TMDB_API_KEY=your_tmdb_api_key_here
DB_NAME=cinedb
DB_USER=postgres
DB_PASSWORD=your_db_password
DB_HOST=localhost
DB_PORT=5432

# Email password reset. Optional in development (unset = console backend);
# required when DEBUG is off, or the backend refuses to start.
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=you@gmail.com
EMAIL_HOST_PASSWORD=your_app_password
DEFAULT_FROM_EMAIL=noreply@cinedb.app

# Base of password-reset links. Required when DEBUG is off (absolute http(s)
# URL, or the backend refuses to start); DEBUG defaults it to the dev server.
FRONTEND_URL=http://localhost:3000

# DEBUG defaults to OFF when unset. `npm run dev` and pytest turn it on
# themselves; only set this for hand-run manage.py commands in local dev.
# DEBUG=True

# Required when DEBUG is off (empty or `*` is refused at startup)
# ALLOWED_HOSTS=yourdomain.com
# Reverse proxies in front of Django (rate-limit client identity); 0 = none.
# `npm run dev` defaults it to 1 (CRA's proxy), docker-compose.yml to 1 (nginx)
# TRUSTED_PROXY_COUNT=0
# Only with DEBUG off, and only for a frontend on another origin (unset = none)
# CORS_ALLOWED_ORIGINS=https://app.example.com
# Who may create an account: open (default) or closed (any other value stops startup)
# REGISTRATION=closed
```

---

## Docker Setup

All three services (frontend, backend, database) run together via Docker Compose.

1. Create `.env.db` from the template and set the database password. It's the only file the `db` container reads, and the backend reads the same password from it:

```bash
cp .env.db.example .env.db   # then fill in POSTGRES_PASSWORD=...
```

2. Create `.env.docker` in the project root (no password here: it lives only in `.env.db`):

```
DB_NAME=cinedb
DB_USER=postgres
DB_HOST=db
DB_PORT=5432
TMDB_API_KEY=your_tmdb_api_key
SECRET_KEY=your-long-random-django-secret-key
JWT_SIGNING_KEY=your-long-random-jwt-signing-key
DEBUG=False
ALLOWED_HOSTS=localhost,<host-lan-ip>
FRONTEND_URL=http://localhost
TMDB_SESSION_KEYS=your-fernet-key
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=you@gmail.com
EMAIL_HOST_PASSWORD=your_app_password
DEFAULT_FROM_EMAIL=CINE DB <you@gmail.com>
```

Generate the `TMDB_SESSION_KEYS` value once and keep a copy apart from the database backups (it encrypts users' TMDB sessions; without it they must reconnect TMDB):

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

3. Build and start all services (no extra flags; compose reads both files itself):

```bash
docker compose up --build
```

The app will be available at `http://localhost`. If `.env.db` is missing, compose refuses to start and names the file.

4. Check that the configuration actually works (startup only checks that each setting is present and well-formed):

```bash
docker compose exec backend python manage.py doctor
```

It prints one line per check: TMDB accepts the API key, the mail backend opens a connection (and logs in, for SMTP; no mail is sent), every stored TMDB session decrypts with `TMDB_SESSION_KEYS` (counts only), the database cache tables exist, and no migration is unapplied. It exits with status 1 when a check failed, names only the error type (never a key or password) and changes nothing. A console or in-memory mail backend is a warning: reset links are never delivered.

### Worker count on small hosts

The backend runs 3 gunicorn worker processes (8 threads each) by default. Each worker loads Django, numpy and scikit-learn on its own, roughly 170 MB, so the three-worker floor is over 500 MB before any request. On a host serving one or two people, set `WEB_WORKERS` in the shell or the root `.env` (not `.env.docker`) and restart the backend:

```bash
WEB_WORKERS=1 docker compose up -d backend
```

It accepts a whole number from 1 to 8; anything else stops the container at startup with a message naming `WEB_WORKERS`. Threads per worker and the request timeout stay fixed, so every endpoint's time budget is unchanged. With one worker, a crashed worker drops requests for the moment gunicorn takes to restart it.

### Closing registration and creating accounts

Registration is open to anyone who can reach the server by default. On an instance exposed to the internet, set `REGISTRATION=closed` in `.env.docker` and restart the backend container (`docker compose up -d backend`): the register endpoint then answers `403`, the sign-in page stops offering "Register" and `/register` says registration is closed. The frontend reads the mode at run time (`GET /api/auth/config/`), so no image rebuild is needed. Unset it and restart to reopen; existing accounts keep working either way.

Create accounts from the server, in either mode, under the same username, email and password rules as registration. Create your own before closing registration if you haven't registered yet:

```bash
docker compose exec backend python manage.py create_account alice --email alice@example.com
# prompts for the password twice; for scripts, pipe it in instead:
printf '%s\n' "$PASSWORD" | docker compose exec -T backend python manage.py create_account alice --password-stdin
```

The password is never a command argument, so it stays out of shell history and process lists.

To let someone choose their own password instead, invite them by mail (needs a working mail backend, as password reset does):

```bash
docker compose exec backend python manage.py create_account alice --email alice@example.com --invite
```

The account gets a random password nobody sees, and the address is mailed a link to set one (the password-reset link, valid for `PASSWORD_RESET_TIMEOUT`; after that, "Forgot password?" with the same address sends a new one). If the mail can't be sent, the account still exists and the command says so. Setting the password from the link also marks the address verified.

### Upgrading an existing deployment

**Breaking: `TMDB_SESSION_KEYS` is required (`encrypt-tmdb-session`):** with `DEBUG` off the backend refuses to start without it. Add it to `.env.docker` (generator above) *before* upgrading; the upgrade's migration then encrypts the TMDB sessions already stored, and connected users stay connected. Rolling back: `docker compose exec backend python manage.py migrate userdata 0030` decrypts them again before you start the older image.

**After every upgrade or key change**, run `docker compose exec backend python manage.py doctor` (see Docker Setup step 4). A wrong TMDB key, SMTP password or a dropped session key boots cleanly and only fails later, when someone uses that feature.

**Rotating the TMDB session key:** put the new key first and keep the old one (`TMDB_SESSION_KEYS=new,old`), restart, run `docker compose exec backend python manage.py rotate_tmdb_sessions`, then remove the old key and restart. A session whose key is gone reads as "not connected" and the user reconnects. `doctor` reports how many stored sessions the configured keys can't read, so run it before dropping the old key.

**`FRONTEND_URL` is required (0.26.0):** with `DEBUG` off the backend refuses to start unless `.env.docker` sets `FRONTEND_URL` to the app's absolute `http(s)` address (the base of password-reset links). The template above already has it.

**Database password moved to `.env.db`** (one-time, before the next `docker compose up`):

1. `cp .env.db.example .env.db` and set `POSTGRES_PASSWORD` to the value currently in `.env.docker`. Keep the same value: the existing `pgdata` volume was initialized with it.
2. Delete both `POSTGRES_PASSWORD` and `DB_PASSWORD` from `.env.docker`.

After that, `docker compose up` is unchanged. The `db` container no longer receives the app's other secrets (Django and JWT keys, TMDB key, mail password).

**Non-root backend:**

The backend container now runs as an unprivileged `app` user (uid 10001) and no longer bind-mounts `backend/userdata/migrations` from the host. Before the first `docker compose up --build` after upgrading:

1. Run `git status backend/userdata/migrations`. Any untracked migration there (e.g. one generated inside an old container) is no longer seen by the backend: commit it so it's baked into the image, or drop it.
2. After the rebuild, hand the existing `media_data` volume (created by the old root container) to the new user, once:

   ```bash
   docker compose run --rm --user root backend chown -R app:app /app/media
   docker compose restart backend
   ```

   Without this, existing avatars still display but new uploads fail with a 500 (`PermissionError`). Fresh deployments don't need it.

### LAN Access (same network, different device)

When running via **Docker Desktop** on Windows or Mac, Docker properly forwards ports to the host machine's network interface. Other devices on the same network can access the app using the host machine's LAN IP:

```
http://<host-lan-ip>        # port 80
http://<host-lan-ip>:3000   # port 3000
```

Find the host LAN IP:
- **Windows:** `ipconfig` → look for **IPv4 Address** under Wi-Fi or Ethernet
- **Mac/Linux:** `ifconfig` or `ip addr` → look for the `inet` address of your Wi-Fi or Ethernet interface

> **Note:** nginx forwards the browser's `Host` header to Django, so every name or IP you browse to must be listed in `ALLOWED_HOSTS` (e.g. `ALLOWED_HOSTS=localhost,<host-lan-ip>`). Keep `localhost` in the list — the backend healthcheck calls `localhost:8000`. A wildcard `ALLOWED_HOSTS=*` is refused at startup when `DEBUG` is off.
>
> **Breaking change:** earlier versions documented `ALLOWED_HOSTS=*` here. An existing `.env.docker` with that value will stop the backend from starting with an `ImproperlyConfigured` error naming `ALLOWED_HOSTS` — replace it with your real hosts.

**Service layout:**

| Service    | Image                  | Port            |
| ---------- | ---------------------- | --------------- |
| `frontend` | nginx + React build    | 80 (public)     |
| `backend`  | Python/Django          | 8000 (internal) |
| `db`       | postgres:15.19-alpine  | 5432 (internal) |

Nginx proxies `/api/*` straight to the `backend` service (which itself proxies TMDB requests, keeping the API key server-side, and serves Django API calls directly) and `/media/*` to `backend` for uploaded avatars. It looks the backend's address up while running (Docker's DNS), so recreating only the backend container needs no frontend restart. The backend reports healthy as soon as gunicorn answers, which happens right after migrations; the backend healthcheck allows up to 5 minutes for a long migration before counting failures. PostgreSQL data persists in the `pgdata` Docker volume; uploaded avatars persist in the `media_data` volume.

---

## Deployment

The Docker Compose setup above is a complete production stack (nginx + React build, Django/Gunicorn, PostgreSQL) — no separate deploy config needed. Any Docker-capable host works: a platform that builds from `docker-compose.yml` directly (Render, Railway, Fly.io), or a plain VPS running `docker compose up --build -d` behind a domain/TLS terminator of your choice.

> **Note:** `backend/cinedb/settings.py` fails closed: `DEBUG` is off unless set (`true`, `1`, `yes` or `on`), and with it off the backend refuses to start on a weak `SECRET_KEY` (under 50 characters, under 5 distinct, or the built-in `django-insecure-` default; same for a set `JWT_SIGNING_KEY`), no `TMDB_API_KEY`, an empty/wildcard `ALLOWED_HOSTS`, or no `EMAIL_BACKEND`. Boolean settings take `true`/`false` (also `1`/`0`, `yes`/`no`, `on`/`off`); any other value stops startup. Set a real `SECRET_KEY` (`python -c "import secrets; print(secrets.token_urlsafe(50))"`; changing it later signs everyone out unless `JWT_SIGNING_KEY` is set) and your domain in `ALLOWED_HOSTS` in `.env.docker` (see [Environment Variables](#environment-variables)). `docker-compose.yml` defaults `TRUSTED_PROXY_COUNT` to 1 for the bundled nginx. If you put another proxy/TLS terminator in front, raise it to match: `TRUSTED_PROXY_COUNT=2 docker compose up -d`, or set it in the root `.env` (compose reads that file for `${...}` values).

> **HTTPS and security headers:** nginx sends a Content-Security-Policy on every response, and sends `Strict-Transport-Security` only when the request carries `X-Forwarded-Proto: https`. Make sure your TLS terminator sets that header (most do by default); a plain-HTTP LAN deployment never gets HSTS. If you add a new external origin to the app (an image host, an embed, a font), add it to the CSP in `nginx.conf` too, or browsers will block it.

### Deploying

1. **Settings.** On the server, in the checkout, run `python3 scripts/setup.py`. It asks for the public host name, whether to serve HTTPS, the TMDB API key, the mail settings (SMTP, or the backend log) and whether registration is open, then writes `.env.docker`, `.env.db` and `SITE_HOST` in the root `.env`. It generates `SECRET_KEY`, the TMDB session encryption key and the database password, never shows them, writes what you typed single-quoted (so Compose keeps `$` and `#` as typed; a value with a `'` is refused), writes owner-only files, and refuses to overwrite an existing `.env.docker` or `.env.db` (move them away to start over). Without Python on the host: `docker run --rm -it -v "$PWD:/work" -w /work python:3.12-slim python scripts/setup.py`.
2. **Start, plain HTTP** (a LAN, or behind your own TLS terminator): `docker compose up -d --build`. nginx answers on ports 80 and 3000. A terminator of your own must set `X-Forwarded-Proto` and add one to `TRUSTED_PROXY_COUNT` (root `.env`).
3. **Start, HTTPS with the bundled Caddy front:** `docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build`. Needs Docker Compose 2.24 or later (`docker compose version`; the file uses `!reset`), the host name resolving to this server, and ports 80 and 443 open (Caddy gets and renews the certificate itself, and redirects HTTP to HTTPS). nginx then publishes no port, the backend counts two proxies, and `TRUST_FORWARDED_PROTO` is on, so Django sees HTTPS requests as secure and nginx sends HSTS.

### Instance backups

The `backup` service (same pinned PostgreSQL image as the database, given only `.env.db`) dumps the whole database (`pg_dump -Fc`) and archives the uploaded photos every `BACKUP_INTERVAL_HOURS` (default 24, 1 to 168), keeping the newest `BACKUP_KEEP` (default 7, 1 to 365) in the `backups` volume as `/backups/<UTC timestamp>/{db.dump,media.tar.gz}`. Set either in the shell or the root `.env`. A backup is written as `<timestamp>.partial` and renamed only when complete, and older ones are removed only after a new one completed. A restart of the container (a deploy, a reboot) waits until the newest backup is an interval old, so restarts never take extra backups or push older ones out. A failure logs `[backup] failed: <step>` (`docker compose logs backup`).

- **Back up now:** `docker compose exec backup sh /backup/backup.sh once`
- **List backups:** `docker compose exec backup ls /backups`
- **Restore one** (replaces the database and the photos with the backup's):
  ```
  docker compose stop backend
  docker compose --profile restore run --rm restore <timestamp>
  docker compose start backend
  ```
  The restore empties the database's schema first, so tables from newer migrations go too, and the backend migrates on start if the backup predates the image.
- **Copy backups off the host**, since the volume sits on the same disk as the data: `docker run --rm -v <project>_backups:/b:ro -v "$PWD:/out" alpine tar -czf /out/cinedb-backups.tgz -C /b .` (the volume name is in `docker volume ls`), then move the archive with your tool of choice (rsync, rclone, a backup service).

CI runs a restore drill on every push: seed an account, back up, empty the database, restore, and compare its library counts.

> **Never turn on `TRUST_FORWARDED_PROTO` for a plain deploy**, or with nginx's ports reachable through another override: any client could then claim `https`. The TLS overlay is the only shipped configuration that sets it.

---

## Testing

### Manual checks with a demo account

Pages that show library data (Stats, hot takes, For You, the rate page, the calendar's followed releases, the bell) only show their empty states on a fresh account. Seed one with a realistic library instead:

```bash
DEBUG=True "$DJANGO_PYTHON" backend/manage.py seed_demo demo   # prompts for a password; --password-stdin for scripts
docker compose exec backend python manage.py seed_demo demo   # the same in Docker
```

It creates the account under registration's rules and fills it from bundled data (no TMDB call): about 150 watched titles over the last two years with times, zones, runtimes and platforms, ratings with a few reviews, a watchlist with pins, a Didn't finish shelf, four lists, ten followed people and episode progress on five shows. Dates are relative to today; `--seed N` changes which titles land where. An existing username is refused.

### Unit tests — Jest

Covers core hook and context logic (including load/error states, in-flight dedupe and stale-page discard), the authenticated API client's session handling, bulk-import chunking, and the backup/CSV round-trip. Hooks are tested with mocked `AuthContext` and `userApi`; the API client tests run against an in-memory fake server (rotating refresh tokens) — no backend required.

```
src/hooks/__tests__/
├── useEpisodeProgress.test.ts
├── useLibraryFilters.test.ts
├── useLocalStorage.test.ts
├── useWatchlist.test.ts
├── useAbandoned.test.tsx        # Shelf CRUD; rows the watched history holds dropped from state
├── useSelection.test.ts         # Shift ranges from the anchor, select all on page, reset on change
├── removeMany.test.ts           # Bulk remove: same selection joins, a different one runs on its own
├── useLibrarySnapshotRefresh.test.tsx # Refreshes only stale copies, silent on failure
├── useWatched.test.ts           # Incl. quiet reload: no loading state, a failure keeps the list with no error
├── useRatings.test.ts
├── useRateTitle.test.tsx        # Toast wording, blank title as its label, failures rethrown without onSaved/onRemoved
├── useTitleActions.test.tsx     # Mark watched opens the dialog; unmark is immediate
├── useLists.test.ts
├── libraryOrdering.test.ts      # Loading from first render after sign-in; unmark/remove/add queue behind pending writes
├── useToast.test.tsx            # Memoized, identical messages deduped by key
├── useInfiniteScroll.test.tsx    # A failed page is requested once, not in a loop, until Retry
├── sessionGeneration.test.tsx    # Library/notification responses from a signed-out session are dropped
├── useNotifications.test.tsx     # A poll in flight can't bring back a badge just marked seen; follow change refreshes
├── useSessionState.test.ts       # Text, switch and choice kept; an unknown choice falls back; null removes the key
├── useMuteTitle.test.tsx         # Undo unmutes only in the session that muted
├── useUndoableRemoval.test.tsx   # Undo's messages, session check, dropped pin, failures
├── useDismissedRecommendations.test.ts # A restore keeps this visit's dismissals, a clear empties them
├── useActionIconColor.test.tsx   # Gold in dark mode, the light theme's text color in light
└── usePaginatedFetch.test.tsx    # Incl. StrictMode replay guard (no dev-only double fetch), load-more error,
                                  #   restore at most 4 pages at a time, stops on failure, Retry restores again

src/context/__tests__/
├── AppContext.test.tsx
├── AuthContext.logout.test.tsx   # Logout teardown, recent-search reset, unmount-cache guard
├── AuthContext.sync.test.tsx     # Other tab logs out / signs in as someone else / updates the profile
├── AuthContext.lateResponse.test.tsx # A profile/avatar response landing after sign-out + another sign-in is dropped
├── FollowedPeopleContext.test.tsx # Lazy fetch, state shared across consumers, new follow first, `changes`
├── MutedTitlesContext.test.tsx   # Lazy list, writes after the server answers, one bell refresh, none after sign-out
├── RewatchesProvider.test.tsx   # Lazy load, log, remove, dropped with the watch
├── FollowedCompaniesContext.test.tsx # Lazy load, follow/unfollow after the server answers, button and Studios section
├── MyServicesContext.test.tsx   # Lazy load, queued saves, failed load and save; the On my services filter's states
└── UIContext.test.tsx            # Search, adult content and genres reset on sign-out; theme kept

src/api/__tests__/
├── userApi.test.ts               # Token rotation, 401 bursts/late 401s, cross-tab refresh,
                                  #   logout during refresh, retry-on-500 for safe methods only,
                                  #   X-Timezone header sent (omitted if Intl fails); a 401 after another
                                  #   tab signed out rejects as SessionChangedError, no forced logout
├── bulkImport.test.ts            # 500-entry chunking + per-chunk result aggregation
├── crossTabAnnounce.test.ts      # A successful write announces for the bound account; reads, snapshot, failures
│                                 #   and a signed-out tab announce nothing
├── requestTimeouts.test.ts       # Default 45 s limit on every client, 180 s on bulk/avatar/clear/delete calls;
│                                 #   a timeout reads as CONNECTION_ERROR, no retry, frees its inflight slot
├── tmdb.test.ts                  # Token attached; a 401 retries once without it; never logs out;
│                                 #   identical in-flight GETs shared, failures not kept; only this tab's
│                                 #   account token, an expired token sent once
└── tmdbStatus.test.ts            # X-Cache: STALE marks data saved, 503 tmdb_unavailable unreachable, MISS/BYPASS
                                  #   live; a HIT, a 502 or a network error leaves it

src/utils/__tests__/
├── crashReport.test.ts           # Route values become :name (mailed links included); query strings cut; message capped
├── lazyPage.test.tsx             # Chunk error reloads once (60 s marker), second shows the boundary, other errors rethrow
├── appVersion.test.ts            # Script set from a document; set comparison; empty served set = failed check
├── apiError.test.ts              # Object bodies only; HTML/string bodies → fallback; network → connection message
├── backup.test.ts                # Backup v3 build/parse, v1/v2 compatibility; follows/progress per-row bounds
├── browseFilters.test.ts         # Genres per media type, active-filter detection, scopes, sort vote floors
├── browseReturnState.test.ts     # Browser-Back restore state (router `usr` shape)
├── colors.test.ts                # ratingColor thresholds, avatarColor determinism
├── csvNeutralize.test.ts         # Formula cells prefixed on export, stripped on import; lossless backups
├── csvParse.test.ts              # Quoted fields/newlines, BOM, delimiter detection; Watched export's runtime/platform/poster;
│                                 #   per-row backup bounds, code-point lengths, 5-min future leeway,
│                                 #   impossible dates dropped, strict bounded ids
├── importPosters.test.ts         # Lookups only for uncovered rows, once per title; file values win; missing titles counted once, unanswered ones apart
├── LibraryRepair.test.tsx        # Repair section: what is offered, poster run and report, stop on a TMDB outage, time zone confirmation, silent on sign-out
├── csvBom.test.ts                # Exports start with a UTF-8 BOM and still round-trip
├── downloadBlob.test.ts          # Anchor attached, object URL revoked only after a tick
├── upNext.test.ts                # Status wording, full and short
├── findAnswer.test.ts            # TMDB's /find answers: which page or title an IMDb id is, malformed answers
├── accountParts.test.ts          # Each part under its backup name; every failed part named
├── titleLink.test.ts             # Links from other sites: every host and form, lookalike hosts, ids out of range, plain text
├── manifest.test.ts              # Manifest: required fields, icon files at their declared sizes, shortcut and share paths are real routes
├── queryParams.test.ts           # Malformed/out-of-range page, pageSize and tab values fall back
├── region.test.ts                # Device region from the locale, region names, US fallback flagged
├── navSection.test.ts            # Nav highlight: exact page, a list's sub-page, detail pages under none
├── fetchAllPages.test.ts         # Walks past page 1, sends page_size
├── formatDate.test.ts            # Day in a given zone, zone label only when the offset differs, local ISO day
├── ics.test.ts                   # DTSTAMP, escaped SUMMARY, line folding
├── inflight.test.ts              # Same-key dedupe, independent keys, cleared after rejection; add/clear order
├── guardedReload.test.ts         # Write-settled rerun; newest of overlapping reloads wins, older settle with it
├── crossTabSync.test.ts         # Write path → collections table, an import coalesces to one message,
│                                 #   nothing for an ended session, no-op without BroadcastChannel
├── filterByGenreOverlap.test.ts  # Overlap rule, fallback, items without genre_ids, null items, no source genres
├── listImport.test.ts            # Undated rows reversed, dated rows kept
├── userScore.test.ts             # Score formatting; gap from TMDB's as shown, none without votes
├── personCredits.test.ts         # Newest first, crew merged per title, movie/TV with one id kept apart
├── postLoginPath.test.ts         # Query/hash kept, missing state → /home, auth page as from → /home
├── foldText.test.ts              # Accents and unfoldable letters (ø, ß, ł) ignored; "amelia" doesn't match "Amélie"
├── csvProperties.test.ts         # fast-check (fixed seed): CSV round trip, cutChars, normalizeWatchedAt, parseId
├── letterboxdExport.test.ts      # Letterboxd columns, watch day in its logged zone, rounded score, no BOM, no formula guard, series left out
├── watchDate.test.ts             # Today sends nothing, a picked day is noon local, future days refused
├── onThisDay.test.ts             # Earlier years only, by the watch's logged day; 29 February
├── detailLinks.test.ts           # Studios/keywords checked and capped; movie vs TV keyword shapes
├── companyLabel.test.ts          # Blank studio name → "Studio <id>"
├── followedStudiosBackup.test.ts # followed_studios.csv round trip; an older backup without it still restores
├── servicesBackup.test.ts       # services.csv round trip, bad rows, older backups, comparison
├── providerList.test.ts         # Movie and TV provider lists merged in the region's order
├── goBack.test.ts                # from, in-app history, no history → section fallback
├── pacedLookup.test.ts           # Rate pacing, 429 Retry-After wait, 404 final, bounded retries
├── mediaSummary.test.ts          # TMDB movie title / TV name mapped into one card shape
├── safeUrl.test.ts               # http(s) kept; javascript:/data:/relative rejected
├── tmdbPages.test.tsx            # TMDB's 500-page cap
├── spoilerShield.test.ts         # Episodes after the tracked one and all specials hidden; nothing without progress
├── watchRuntime.test.ts          # Runtime prefill for movies and whole TV series
├── importTemplates.test.ts       # Import templates list only the columns the import reads
├── ratingQueue.test.ts           # Unrated watched titles, newest first; movie/TV ids apart; unknown year
├── listTools.test.ts            # One create + bulk add, undated order, summary counts
├── librarySnapshot.test.ts      # Blank title/poster never erases, 0.1 score step
├── tmdbRatingPusher.test.ts     # Diff, 2 per request, 429 wait, 409 stop and resume
├── watchlistPins.test.ts        # Backup pin times restored, older files unpinned, bad times dropped, pinsDropped reported
├── didNotFinishBackup.test.ts   # didnt_finish.csv in and out; older backups import
├── finishShow.test.ts           # Final episode only for Ended/Canceled shows with known numbers
├── followNudge.test.ts          # Directors (movie) or creators (TV), at most two, plus the lead; bad ids dropped
├── mutedBackup.test.ts          # muted.csv in and out; older backups import
├── hiddenPeopleBackup.test.ts   # hidden_people.csv in and out; older backups import
├── rewatchesBackup.test.ts      # rewatches.csv in and out, exact times, comparison; older backups import
├── dismissedBackup.test.ts      # dismissed.csv in and out; older backups import
├── backupDiff.test.ts           # Missing / added since / changed per section, list pairing, picked subset
├── themeBoot.test.ts             # public/theme-boot.js resolves like documentTheme for every stored value and device;
│                                 #   index.css light first-paint colors match the light config
└── documentTheme.test.ts         # Body class, color-scheme and theme-color follow the theme; preference parsing

src/components/__tests__/
├── CrossTabSync.test.tsx         # Same account reloads named collections once per batch, quietly; other account
│                                 #   and signed-out ignored; hidden tab waits; sign-out drops the batch
├── AuthStage.test.tsx            # Wordmark as h1, tagline, card heading and content
├── Wordmark.test.tsx             # Heading level, optional size, extra class
├── EpisodeGuide.test.tsx         # Spoiler shield: hidden content absent, reveal, switch, waits for progress (first season prefetched), Retry keeps the list, opens on tracked season
├── CardLink.test.tsx             # Real href, onNavigate on plain click, modifier clicks left to the browser
├── detailActions.test.tsx        # Detail pages' watchlist button calls explicit add/remove
├── DetailHeader.test.tsx         # Same actions in the same order for movie and TV; type-only action after them
├── YourTakeCard.test.tsx         # Score, review, rating day; "Add a review" without one
├── yourTakeDetail.test.tsx       # Card on the detail page follows saves and removals; section without TMDB reviews
├── dialogsAxe.test.tsx           # axe-core on the open Rating, Mark Watched, Add to List and import dialogs
├── RateQueuePrompt.test.tsx      # Unrated count and link, singular, hidden when all rated or not loaded
├── HotTakes.test.tsx             # Habit wording and ±0.2 band, score, linked rows, empty lists, below-minimum prompt
│                                 #   (rate-page link only while titles are unrated)
├── resultsLandmark.test.tsx      # Movies/TV grids are a labelled section, not a second <main>
├── CSVUploadModalLookups.test.tsx# Rows with a poster and a score skip the TMDB lookup; the file's values win
├── DidNotFinishButton.test.tsx  # Not offered for watched titles; watchlist kept or dropped; refused add stays open
├── TmdbPushModal.test.tsx       # Sends only missing/different ratings, in-sync, 429 resend, 409 asks to reconnect
├── bulkActions.test.tsx         # Select mode actions on Watched/Watchlist/list pages
├── FollowScopeSelect.test.tsx   # Saves a pick, failed save keeps the scope shown
├── MutedTitlesSection.test.tsx  # Lists hidden titles, unmute by name, failed unmute reported
├── FollowSuggestions.test.tsx   # Counts, empty and failed states, acting-scope follow and its failure, hide with Undo
├── NoteDialog.test.tsx          # Save trimmed, clear, failure keeps the text, removed title, length cap, no write when unchanged
├── ListDetailRanked.test.tsx    # Ranked switch, place numbers, move buttons, Move to position, sort and filter hide them
├── NotificationBellMute.test.tsx # Not interested removes an item once the server answered; Undo
├── MyServicesPicker.test.tsx    # Stores left out, saves and failures, not offered in the region, Retry
├── NotificationBellRole.test.tsx # Role next to the name; show-news items link to the season
├── finishShowOffer.test.tsx     # Offer at the final episode of an ended show (after the watched history loads); Not now; opens Mark as Watched; TBA next episode; season stepper floor
├── followNudge.test.tsx         # 9+ rating offers follows with matching scopes; waits for follow state
├── listTools.test.tsx           # Duplicate, merge (source deleted only when all in), save as list
├── ErrorBoundary.test.tsx        # Go back (from or /home; hidden onto the same page), same-path navigation clears it, Copy details, refused clipboard shows text, root boundary, axe
├── UpdateNotice.test.tsx         # New script set → notice; Later until a different set; no check <10 min or hidden; a loading page chunk isn't a new version
├── ThemeChoice.test.tsx          # Sidebar menu and drawer set the preference; System follows matchMedia; saved Light kept
├── LoadMoreError.test.tsx        # Inline load-more failure + Retry
├── TmdbStatusNotice.test.tsx     # One notice (saved data, or "can't load" when nothing is saved); hides on a live
│                                 #   answer; a closed one stays closed until live → saved
├── TmdbBudgetNote.test.tsx       # "More tomorrow" note only when titles wait and the budget is spent; never promises
│                                 #   more than a day's 1,000 fetches
├── MediaCard.test.tsx            # Poster link, labelled actions, placeholder, add/remove (never toggle) for movie and TV;
│                                 #   year and "You N" line
├── MarkWatchedModal.test.tsx     # Holds while saving, keeps the input on a failed save or a region change
├── RewatchControls.test.tsx     # Logging a rewatch, the viewings list and its days, removal, failed load
├── ProfileModalBusy.test.tsx     # Edit Profile can't close (button, Escape) while a write is in flight
├── MarqueeTitle.test.tsx         # Ellipsis + full-title tooltip, no scroll under reduced motion
├── RouteAnnouncer.test.tsx       # Tab title per page; only the new page's loaded title announced, never the first load;
│                                 #   a repeated title is still announced, even with a title event in the refill gap
├── renderCertifications.test.ts  # A malformed country entry empties only the Certification cell
├── PersonCardFollow.test.tsx     # Follow disabled while follow state loads
├── importSession.test.tsx        # Imports/restores stop after sign-out, can't close mid-run; unreadable file,
│                                 #   Watched columns sent, a list that couldn't be created fails; restore keeps the
│                                 #   looked-up score and looks a title up once across sections; personLabel
├── TrailerEmbed.test.tsx         # No iframe until the thumbnail is activated
└── WatchProviders.test.tsx       # TMDB's provider link used only if http(s); user's region, labelled US fallback

src/__tests__/
└── AppShell.test.tsx             # Auth-page guard however the path is written; per-route error boundary;
                                  #   filter drawer closed after leaving browse pages, on Back, and after sign-out

src/constants/__tests__/
└── providers.test.ts             # Prime Video links open its own search

src/theme/__tests__/
└── themeContrast.test.ts         # Secondary/tertiary text and link tokens >= 4.5:1 on every background,
                                  #   primary-button text >= 4.5:1 on gold at rest/hover/active, both themes;
                                  #   ticked boxes, switches and picked stars >= 3:1
                                  #   (contrast math shared through src/testUtils/contrast.ts;
                                  #   tests render routes through src/testUtils/TestRouter.tsx)

src/components/layout/__tests__/
└── FilterPanel.test.tsx          # Genres of the current type only; adult switch is a draft; labelled fields; genres from the keyboard

src/pages/__tests__/
├── countUp.test.tsx              # Stats numbers final at once under reduced motion
├── StatsMotion.test.tsx          # Stats chart series don't animate under reduced motion
├── StatsRuntime.test.tsx         # Hours Watched says how many titles have no runtime
├── WatchlistPagination.test.tsx  # Page clamp and Watched/Unwatched filter wait for the watched history (load, retry, reload)
├── detailTitles.test.tsx         # Movie/TV/person tab titles: not found, failed, empty body, invalid id, nameless record
├── ListsPage.test.tsx            # Delete confirm never opens the list; grid kept during a reload
├── RecommendationsPage.test.tsx  # Partial group failure → inline Retry; failed watched load → error
├── WelcomePage.test.tsx          # Interleave + dedupe, rate shows the score, failed save, load error + Retry, onward
├── DidNotFinishPage.test.tsx    # Shelf page: load, error, empty, remove
├── WatchlistPins.test.tsx       # Pinned band first (newest pin), type filter applies, pin button, failed pin reported
├── CalendarFollowed.test.tsx    # Followed releases switch: merged, deduped, uncached note, failure keeps the calendar
├── CalendarWatchlist.test.tsx   # Watchlist releases switch: merged and marked, check more, empty note, failure keeps the calendar
├── WatchlistTonight.test.tsx    # Length, genre and service filters, partial and failed facts, Surprise me
├── RateQueuePage.test.tsx        # Queue order, tap saves and moves on, failed save back first, skip, undo (tap order, a save
│                                 #   during an undo kept), keys (held key once, ignored in fields and dialogs), load states
├── PersonPage.test.tsx           # Failed credits → error with Retry (credits only), partial tabs kept; seen marks and counts
├── UpNextPage.test.tsx           # Groups, Check again keeps the list, failure and Retry, empty state
├── SearchPage.links.test.tsx     # Pasted links: each kind, no match, Retry, superseded lookup, recents untouched; the `/` key
├── PeoplePage.test.tsx           # A search with no matches says so
├── authPageErrors.test.tsx       # Register/forgot/reset errors only through getApiError
├── FollowingPage.test.tsx        # Recommendations refetch when the followed set changes at the same size
├── PersonalHomePage.test.tsx     # Each strip's show/hide rule, a failing strip beside working ones, late answers dropped
├── RatingsPage.test.tsx          # Rated-only titles listed, review search, edit/delete, load states
├── CollectionPage.test.tsx       # Release order, upcoming, seen count, add unseen in one write, not-found vs error
├── DiscoverByPage.test.tsx       # Company/keyword params and vote floors, type switch drops stale results, save as list
├── TeachingEmptyStates.test.tsx  # Each empty page's actions; TMDB import only when connected
├── WatchedExport.test.tsx        # Export menu: CSV unchanged, Letterboxd rows
└── WatchedRewatches.test.tsx     # Counts, the unmark confirm, rewatches in the Letterboxd file
```

```bash
npm test
```

### Unit tests — pytest (Django)

Covers auth, sessions and account security (including password-bound tokens, TMDB connect binding and the per-username login limit), log redaction, avatar upload safety, settings fail-closed behavior, throttling, the TMDB proxy and OAuth endpoints, recommendation refresh coalescing and endpoints, notifications, watched-title metadata backfill, data correctness, lists/follows/episode progress/profile CRUD and ownership, input validation (400-never-500), bulk import, pagination, and the pinned Django version. Runs against a real Postgres DB (test DB is created/torn down automatically).

```
backend/userdata/tests/
├── test_auth.py                    # Register password strength, delete-account confirmation, reset-confirm
├── test_account_security.py        # Email change re-auth/uniqueness/notification, reset-link expiry,
│                                   #   reset mail off the request thread, per-username login failure limit,
│                                   #   reset all-or-nothing, a deleted or renamed account's failures cleared,
│                                   #   reset mailed to every active account on the address, sign-in clears the
│                                   #   count and ends earlier reset links
├── test_account_input_2.py         # Rename needs the current password + notice, password similarity on
│                                   #   register/profile/reset, failure limit per exact username
├── test_session_revocation.py      # Logout endpoint, revoke-all on reset/password change, refresh regression
├── test_password_bound_tokens.py   # Refresh racing a password change, stale access tokens, claimless tokens,
│                                   #   profile edit keeps a concurrent reset, password checks never rehash
├── test_logging.py                 # TMDB key, (guest_)session_id and request_token redacted from every logger;
│                                   #   prod 500s logged, 4xx quiet
├── test_avatar.py                  # Upload/delete/replace, extension from decoded format (polyglots served as images),
│                                   #   versioned names, old file deleted on commit, failed replace keeps the old photo,
│                                   #   re-encoded with EXIF stripped and orientation applied
├── test_settings_fail_closed.py    # DEBUG default off, wildcard/empty ALLOWED_HOSTS, implicit EMAIL_BACKEND and
│                                   #   missing/malformed FRONTEND_URL and TMDB_SESSION_KEYS refused, DB password fallback
├── test_tmdb_session_encryption.py # session_id stored as a Fernet token, unreadable → disconnected, key rotation +
│                                   #   rotate_tmdb_sessions, migration 0031 forward/rerun/reverse
├── test_list_indexes.py            # Each library list's order_by has a matching (user, -date, -id) index in Meta
├── test_prune_media_cache.py       # Stale unwatched cache rows deleted, watched/fresh kept
├── test_seed_demo.py               # seed_demo: every collection over two years, no TMDB call, nothing queued on commit, existing username
│                                   #   and weak password refused, failed write rolls back, backfill copies from cache
├── test_doctor.py                  # doctor: all ok → 0; refused key, unreachable TMDB, refused SMTP login,
│                                   #   unreadable sessions, missing cache table, unapplied migration → 1;
│                                   #   console mail warns; no key/password/session printed; no DB writes
├── test_app_config.py              # No Django admin; backend/.env.example lists every variable settings.py reads
├── test_nginx_conf.py              # No add_header in a location, /static/ 404s, index.html no-cache,
│                                   #   immutable /static/ cache (not on 404s), gzip off for /api/ and /media/,
│                                   #   access log redacts reset links and TMDB callback tokens, server_tokens off,
│                                   #   no-referrer on token pages, backend resolved per request, X-Forwarded-Proto
│                                   #   normalized
├── test_production_rendering.py   # Production API is JSON-only (no browsable API), STATIC_ROOT set
├── test_local_dates.py            # X-Timezone parsing/fallback (incl. tzdata directory names), CORS preflight,
│                                  #   watched_tz storage, local stats/notification days
├── test_throttle_identity.py       # Spoofed X-Forwarded-For, shared-cache counters under load
├── test_session_throttle.py        # Refresh/logout on their own token_refresh scope, not anon 300/day
├── test_health.py                  # Health check never throttled
├── test_tmdb_proxy.py              # Clean 502s, retry/timeout budget under gunicorn's timeout, per-user throttle,
│                                   #   response cache (TTL tiers, credential bypass, errors never cached, order-free key),
│                                   #   plain-path allowlist, 401/403 → 502, 429 Retry-After, own pool,
│                                   #   detail trim (cast/crew/images), stale fallback (compressed entries kept by kind:
│                                   #   search fresh-only, lists 1 day, the rest 7 days), circuit breaker (3+ paths,
│                                   #   pause, 503 + Retry-After, one probe; own errors don't count)
├── test_request_timeouts.py       # Frontend request limits (src/constants/network.ts) stay ≥ gunicorn --timeout + 10
│                                   #   and above every endpoint budget; the long limit is longer
├── test_budget_notice.py           # metadataPending/detailsPending + tmdbBudgetSpent, no TMDB call, kept row keeps its count,
│                                   #   frontend DAILY_TITLE_FETCHES matches the backend's
├── test_pagination.py              # Library lists accept page_size up to 500
├── test_stats_hot_takes.py         # Hot takes: minimum, unrated count, offset/contrarian rounding, 1.5 shown gap, limit,
│                                   #   ties, skipped titles
├── test_stats_genres.py            # Stats' cold genre lookup time-boxed under gunicorn's timeout; stale names
│                                   #   served while another thread refreshes
├── test_stats_math.py              # Half-up rounding and buckets, gap-free monthly activity, unscored titles
│                                   #   left out of the TMDB average
├── test_tmdb_auth.py               # TMDB OAuth: no key/error leakage, encoded redirect_to, session revoke,
│                                   #   connect bound to the requesting user (atomic single-use token), reconnect revokes,
│                                   #   an unstored session revoked, malformed session answer a 502
├── test_rec_quality.py             # Taste clusters skip genre-less/disliked titles, split-type genre fallback,
│                                   #   rated titles excluded, 30-day genre recheck + migration, newest compute wins
│                                   #   (first save too)
├── test_rec_refresh_bounds.py      # Failure backoff, 200-title fill cap, per-user daily title budget (atomic),
│                                   #   warm-up order, 4 concurrent refreshes, thread-start failure
├── test_recommendation_refresh.py  # Per-user coalescing, on-commit trigger, slot release on errors,
│                                   #   cache DB access off worker threads, outage guard, cross-process status
├── test_recommendations_api.py     # for-you/personalized: pending → ready, "unavailable" with no row and nothing computing
├── test_rec_sections_b5.py         # Sections reserve only shown titles; malformed TMDB lists skipped; blank seed label
├── test_rated_seeds.py             # Rated-but-unwatched titles seed For You ("Because you rated") and taste clusters;
│                                   #   low ratings seed nothing; watched+rated counted once; one fill cap across both
├── test_taste_discover.py          # Hidden gems, short movies and blind spots ask discover in the user's top genre
├── test_seed_count.py              # seedCount on every recommendation answer; none → empty and no refresh
├── test_watchlist_recs.py          # Watchlist seeds its own sections, never recommended (also when served), no refresh trigger
├── test_dismissed_recs.py          # Don't recommend: API, 5,000 limit, bulk restore, excluded in computes and when served
├── test_rec_rotation.py            # Section tails: head reservation, merges, served without repeats, refill after removal
├── test_notifications.py           # New-release notifications (every followed person, credits cache),
│                                   #   40-person/15s poll budget pinned under gunicorn's timeout, 5 fetches
│                                   #   in flight per poll, late fetches cached by the next poll
├── test_notifications_cache.py     # Person credits in their own cache alias (acting + crew, no talk/news),
│                                   #   polls read recent summaries only, unread = not seen at last mark-seen;
│                                   #   mark-seen keeps earlier seen keys, records what a poll shows plus
│                                   #   in-window titles hidden as watched; watched_keys reads candidates only;
│                                   #   malformed credits dropped, a person's two keys adjacent
├── test_metadata_backfill.py       # One backfill per user, 2 at once per process, 100 titles per call and 5 calls per background run, blank runtimes filled (and left out of a recommendations refresh), 404 settled in the DB
├── test_shared_title_metadata.py   # One TMDB fetch per title: backfill copies fresh cache rows (no grant), its fetch fills the cache, 404 settles, bad years/casts never break a save
├── test_db_constraints.py          # DB check constraints refuse bad rows on every library table; migration 0044 repairs stored rows first
│                                   #   (survives restarts), bounded failure backoff
├── test_data_correctness.py        # No overwrite on TMDB failure, rated_at on re-rate, unique section keys, list order
├── test_lists.py                   # Lists + list items CRUD, ownership
├── test_followed_people.py         # Follow/unfollow, ownership, followed-people recs budget, 404 = no credits,
│                                   #   a movie and TV show sharing an id both kept, "New from" = new and
│                                   #   upcoming work, newest first
├── test_episode_progress.py        # Episode progress CRUD, ownership
├── test_profile.py                 # Profile GET/PATCH, accounts with no email
├── test_email_uniqueness.py        # Email re-checked under an advisory lock; two racing changes, one wins
├── test_genre_families.py          # Movie/TV genre id families and per-type discover params
├── test_recommendation_genres.py   # Family-based counts, no movie genre sent to TV discover, low ratings don't seed
├── test_startup_warmup.py          # Warm-up and token flush can't block startup; Docker runs them beside gunicorn;
│                                   #   start.py and the entrypoint list the same steps; threaded gunicorn, TMDB
│                                   #   pools sized for its threads
├── test_token_flush.py             # flushexpiredtokens drops expired session rows, keeps live ones
├── test_compose_config.py          # db reads only .env.db, backend/.dockerignore excludes env copies,
│                                   #   tests and dev-only files; every FROM/image: (CI's too) pinned by digest;
│                                   #   CI Node/Python equal the images'; healthcheck window; image copies .npmrc
├── test_dependency_versions.py     # Installed Django major.minor and ruff match their pins; pip
│                                   #   playwright equals @playwright/test
├── test_e2e_mock_shapes.py         # Python e2e mock records and the TS DTO types (src/types/domain.ts)
│                                   #   match the serializers and a real /api/stats/
├── test_watchlist.py               # Pagination shape + cross-user isolation
├── test_watched.py                 # Pagination shape + bulk_watched (dedup, batch cap, transaction)
├── test_abandoned.py               # Shelf CRUD, limit, watched add drops the shelf row, watched title refused
├── test_abandoned_recs.py          # Shelf titles never recommended or seeds; shelf writes refresh
├── test_bulk_remove.py             # Bulk removes: 500 cap, ownership, one refresh for Watched
├── test_library_snapshot.py        # Every collection updated, no erase, score step, no refresh; bulk form: posters only, 50 at most
├── test_tmdb_push.py               # Stored score sent, 2 per request, budget pin, lock try, 409 counts
├── test_watchlist_pins.py          # PATCH pinned, 50-pin limit, bulk pinsDropped
├── test_follow_scopes.py           # Scope PATCH/bulk, roles merged per title, scope filters poll, mark-seen, New from
├── test_followed_upcoming.py       # Calendar's followed releases: cache only, range ≤31 days, scope, uncached count
├── test_muted_titles.py            # Mute CRUD, ownership, limit, kept out of poll/mark-seen/New from/calendar
├── test_follow_suggestions.py      # Cast counting, threshold, exclusions, hidden people CRUD, limit, bulk, clear
├── test_item_notes.py              # Note bounds, list item PATCH ownership, restores set notes on new rows only
├── test_ranked_lists.py            # Switch-on numbering, moves and clamping, adds at the end, gaps closed, ownership
├── test_rewatches.py               # Log, refuse unwatched, removal with the watch, limit, bulk restore, stats per viewing, clear
├── test_up_next.py                 # Status and counts from facts, progress and the device's day; limit, deadline, shelf left out
├── test_watchlist_facts.py         # Movie facts and digital-date rules, watchlist bell items, upcoming and facts endpoints
├── test_show_news.py               # Episode and season items, ≤20 fetches, shared deadline, 404 cached, seen keys
├── test_followed_companies.py     # Studio follows API and limit, studio news cache, shared deadline, dedupe, seen keys
├── test_my_services.py            # Streaming services: add and remove, limit, bulk restore, other users' rows
├── test_bulk_import.py             # Bulk watchlist/watched/ratings/list items: create-only, timestamps,
│                                   #   all-or-nothing; list createdAt on create only; counts add up;
│                                   #   account deleted mid-import → 401
├── test_library_limits.py          # Per-collection caps (follows and episode progress too): single adds refused,
│                                   #   updates allowed, racing adds, bulk fills to the cap, rows over it stay readable
├── test_input_bounds.py            # voteAverage 0–10 (Stats ignores stored outliers), episode progress needs
│                                   #   season + episode (no PATCH), list deleted mid-add → 404
├── test_tmdb_deadline.py           # call_with_deadline: result in time, overrun → Timeout, queued call cancelled;
│                                   #   one shared session, non-object bodies and malformed genre lists handled
├── test_input_validation.py        # NaN/length/range/enum/body-shape rejections, immutable PATCH identity,
│                                   #   review (5000) and list description (200) caps
├── test_ratings.py                 # Pagination shape, rating writes, TMDB sync logging without the session id;
│                                   #   per-title rating lock keeps TMDB's score equal to the stored one
└── test_tmdb_live.py               # Live TMDB shape checks (opt-in, see below); its frontend-param drift
                                    #   checks run every time, no network
```

```bash
pip install -r backend/requirements-test.txt -c backend/constraints.txt
pytest backend/
```

**Live TMDB checks (opt-in).** Every other test mocks TMDB, so they can't see a field TMDB dropped or a query that returns junk on real data. `test_tmdb_live.py` asks TMDB itself: every field and `append_to_response` part the app reads, for each feature that reads TMDB (browse grids, Search, Calendar, hero banner, movie and TV detail, episode guide, Mark as Watched, person page, and the backend's recommendations, follows, Stats genres and metadata backfill). Frontend requests go through the app's own `/api/tmdb/` proxy with the frontend's parameters; backend checks call the backend's own TMDB functions. It needs a real `TMDB_API_KEY` in `backend/.env` and an explicit flag, so plain `pytest` and CI never touch the network:

```bash
cd backend
RUN_LIVE_TMDB=1 pytest -m live_tmdb   # about a minute, ~40 TMDB calls
```

Without the flag (or the key) every live check is skipped with the reason. Its drift checks always run: they fail when the detail pages' `append_to_response` lists or the Anime keyword in the frontend source no longer match the file's copies.

### E2E tests — Playwright (2 projects)

Covers auth flows, movie browsing, search, watchlist operations, notifications, failed-write feedback, keyboard/link accessibility and responsive layout behavior. All API calls are mocked via Playwright route interception — no backend required; specs import `test`/`expect` from `e2e/fixtures.ts`, whose strict catch-all fails a test that makes an unmocked API call, and open an antd select through its `openSelect()` (`selectBox()` for its shown value). Runs against both a `chromium` (Desktop Chrome) and `mobile-chrome` (Pixel 5) project. The React dev server starts automatically.

```
e2e/
├── auth.spec.ts           # Tab title; login (incl. 429, trim, autofocus, locked in flight, return URL),
│                           #   register, forgot password, redirect guards
├── movies.spec.ts         # Movie/TV browse, category buttons, search, detail navigation
├── watchlist.spec.ts      # Empty state, add/remove, export CSV, watched list (incl. a two-page history)
├── cross-tab-sync.spec.ts # Two tabs: marked watched in one, the other's Watchlist follows with no reload
├── detail-and-nav.spec.ts # No stray 0, Where to Watch, grid posters as links, Back targets, crew tab,
│                           #   Mark as Watched runtime, Add to List states, region change in Edit Profile
├── stats.spec.ts          # Genre tooltip label, keyboard heatmap, empty genres, gap months plotted, hot takes, donut shares in the legend
├── statsFixtures.ts       # Stats data and page opener shared by the two specs that use it
├── recommendations-dismiss.spec.ts # For You: Don't recommend hides a card, Undo brings it back
├── recommendations-rotate.spec.ts  # For You: Show others rotates a 20-title section and wraps
├── notifications.spec.ts  # Both bells share one poll; unread shown until close marks seen
├── rating-queue.spec.ts   # Rate page from Watched's prompt: tap, key, skip, undo, done; failed save; nav highlight
├── rewatches.spec.ts      # Log a rewatch, both days listed, unmarking asks first
├── write-feedback.spec.ts # Failed clear/follow/rating save leave the UI as it was; unfollow
│                           #   from Following
├── accessibility.spec.ts  # Ctrl/Cmd-click opens a new tab; light-theme focus outline
├── system-theme.spec.ts   # Light device: light first paint, follows the device live; saved Dark kept; sidebar/drawer choice
├── forced-colors.spec.ts  # Contrast theme: stars, selected menu, phone bar's active entry, tab ink bar, switch, segmented, radio, pressed category, card/dialog edges, Stats charts and heatmap
├── app-updates.spec.ts    # Missing page chunk → one reload, then the error state; newer index.html → notice, Reload
├── load-failures.spec.ts  # Following/Calendar/profile TMDB-status failures shown, not empty states
├── a11y-titles.spec.ts    # Page titles + announcer, nav entries as links, card buttons named by title,
│                           #   password autocomplete, reduced motion
├── calendar.spec.ts       # Most popular releases in the window; iCal export follows the title filter
├── search-scope.spec.ts   # Searches stay on their page (People's in ?q=, no grid search mode); list page
│                           #   highlights My Lists
├── double-submit.spec.ts  # Register and list create/edit submit once
├── welcome.spec.ts        # Sign-up lands on /welcome, rate a title, on to For You; failed load Retry + Skip
├── search-url.spec.ts     # Search term and tab survive reload and a sign-in round trip
├── route-ids.spec.ts      # Invalid/traversal ids show not-found and request nothing
├── session-expiry.spec.ts # Rejected refresh → /login, signing in returns to the same page
├── untrusted-links.spec.ts # A javascript: TMDB homepage is never a link
├── browse-restore.spec.ts # Genre reset on media switch, filter drawer draft (one request per Apply), People Back
├── import.spec.ts         # Backup ZIP and CSV import dialogs through their real file inputs
├── library-filters.spec.ts # Per-list search kept, last item on the last page (Watched and Watchlist),
│                           #   Watchlist pages, a missing list is not-found, the Movies/TV type filter
│                           #   on Watchlist, Watched and a list (with search, kept over a reload)
├── follow-scopes.spec.ts  # Change a follow's scope on the Following page
├── follow-nudge.spec.ts   # Rate a movie 9, follow its director from the offer
├── finish-show.spec.ts    # Final episode of an ended show offers Mark as watched; airing shows don't
├── home.spec.ts           # / opens Home with its strips; sidebar wordmark and phone More reach it
├── ratings-page.spec.ts   # Ratings page: list, search by review, edit, delete; fits a phone
├── axe.spec.ts            # axe on every route, both themes (desktop) and dark (phone), against e2e/axe-baseline.ts
├── keyboard-grids.spec.ts # Arrows across the Movies grid, w adds to the watchlist, ? opens the key list (desktop)
├── collection.spec.ts     # Movie → its collection: progress, seen marks, add the unseen parts
├── discover-pages.spec.ts # Studio link, Movies/TV switch, Back restores the grid
├── follow-studios.spec.ts # Follow from a company page, unfollow from Following, "From <studio>" in the bell
├── teaching-empty-states.spec.ts # Watched empty state → CSV import fills the page; actions wrap on a phone
├── watch-date.spec.ts     # A picked day is sent as noon local and shown on Watched; Today sends no time
├── theme-readability.spec.ts # Computed-color checks for Stats, card icons, empty states, placeholders
└── responsive.spec.ts     # Sidebar/bottom-nav per breakpoint (phone/tablet/desktop), auth-card and
                            #   bottom-nav no-overflow at 320px, notification popup on-screen +
                            #   anchored at 7 viewport/page combos, phone Filters button
```

```bash
npx playwright test
```

### E2E tests — pytest-playwright

Broader-coverage E2E suite in Python, one file per feature area. Same approach as the TS suite — `page.route()` mocks every network call, so only the React dev server (`http://localhost:3000`) needs to be running.

```
e2e/python/
├── conftest.py        # Shared fixtures + mock data (users, tokens, movies, TV shows)
├── test_a11y_routing.py # Keyboard card links, person-card Follow, 404 page, signed-in auth-page redirect (9)
├── test_auth.py       # Login, register, password reset, redirect guards (29)
├── test_browse.py     # Movie/TV browse, categories, filters, browser-Back restore (18)
├── test_detail.py     # Movie/TV detail pages, cast, recommendations (25)
├── test_lists.py      # User lists CRUD + CSV export, delete confirm stays on Lists (17)
├── test_local_dates.py # Watched dates in the logged zone + label, X-Timezone sent (London browser) (1)
├── test_profile.py    # Profile edit, password change, TMDB connect and its pending check (18)
├── test_ratings.py    # Rate + review flow (11)
├── test_recommendations.py # For You failed load → in-place Retry (3)
├── test_search.py     # Live search across movies/TV/people, unknown tab (8)
├── test_stats.py      # Stats dashboard charts, error + Retry, unknown tab (22)
├── test_watched.py    # Watched list CRUD, CSV import/export, malformed page params (17)
└── test_watchlist.py  # Watchlist CRUD, sort, export (19)
```

```bash
cd e2e/python
pytest
```

> Requires `pip install -r e2e/python/requirements.txt -c e2e/python/constraints.txt` and `playwright install --with-deps chromium`.

### CI

GitHub Actions runs seven jobs on every push and pull request to `main` that touches more than docs (see `.github/workflows/ci.yml`), all on a pinned `ubuntu-24.04` runner with the exact Node and Python versions of the production images: **frontend** (`tsc` for app + e2e specs, `eslint --max-warnings=0` over `src` and `e2e` (config in `.eslintrc.js`, whose `no-restricted-syntax` rules fail on four known convention breaks: a UTC date slice, `navigate(-1)` outside `goBack`, a TMDB `api.get` outside `sharedGet`, a hex color outside the theme files), Jest (fails if it finds no tests), build, then a bundle-size budget: `scripts/check-bundle-size.js` measures the gzipped entry chunk and all JS + CSS against `bundle-budget.json` and puts both in the run summary, its own tests run with `node --test "scripts/__tests__/*.test.js"`), **backend** (`ruff check`, `makemigrations --check --dry-run`, Django `pytest`, deps installed with `-c constraints.txt`), **e2e-python** (pytest-playwright), **e2e-ts** (`npx playwright test`, both projects, split across 5 runners with `--shard`), **visual** (`e2e/visual.spec.ts`: seven pages in both themes at three widths compared with stored screenshots made on the runner image; a manual run with `update-visual-baselines` regenerates them for download; until baselines are committed the job skips the comparison with a notice), **security** (vulnerability scan, below) and **docker** (builds both images, starts the frontend image and checks its nginx with `.github/scripts/smoke-frontend.sh`: security headers, a revalidated entry page, 404 for a missing chunk, gzip and long-lived cache on a hashed bundle, no referrer on the password-reset and TMDB-callback pages; and runs `manage.py check --deploy` inside the backend image with `DEBUG` off; then starts the real compose stack (Postgres, gunicorn, nginx) from those images with generated secrets and checks it through nginx with `.github/scripts/smoke-stack.sh`: register, sign in, add and read back a watchlist title, the API's security headers and no compression; and an upgrade check: the backend built from the change's starting commit fills a database with `seed_demo`, the new backend migrates it in place, and the demo library's counts must not change). Both e2e jobs run only the CRA dev server, since every API call is mocked, and cache their Playwright browsers. No test is retried: one that fails once fails the run, and its trace is in the uploaded artifact (the TS report, or the Python job's `test-results` traces, uploaded only on failure). A **security** job runs `pip-audit` over the backend's pinned packages and `npm audit --omit=dev` over the frontend's runtime packages, and the docker job scans both images with Trivy (from saved image archives, without the Docker socket); `.github/scripts/vuln_gate.py` lists every finding in the run summary and fails on a high or critical one, or a package pip-audit couldn't check, that `security/allowlist.json` doesn't accept with a reason and a review date at most 90 days out (an entry past its date fails too). The gate runs in `enforce` mode (`VULN_GATE_MODE`; `report` lists every finding and passes). Both images upgrade their OS packages at build time, so Debian and Alpine security fixes don't wait for Docker Hub to rebuild the pinned base tags. A newer push to a pull request cancels that PR's older run. Changes that touch only Markdown, `docs/` or `openspec/` don't start CI. The workflow also runs every Monday at 06:17 UTC and can be started by hand (Actions → CI → Run workflow); those runs add a **live-tmdb** job that runs the live TMDB checks with the `TMDB_API_KEY` repository secret (it passes with a notice when the secret isn't set; no push or pull request run can read it). GitHub pauses a schedule after 60 days without repository activity; re-enable it from the Actions tab.

Everything CI runs is pinned: actions by commit SHA (version in a comment), the workflow token is read-only (`permissions: contents: read`), npm tools (including `wait-on`) through the lockfile, the Python e2e environment through `e2e/python/constraints.txt`, base images and CI's Postgres service by exact version and digest, and Node/Python by the images' exact versions (a test fails when they differ). Bumping any of them is a deliberate edit; see CLAUDE.md for how.

Every job has a `timeout-minutes` cap (e2e 15, the others 20), and `e2e/python/pytest.ini` uses pytest-timeout's `thread` method rather than the default `signal` — a hung Playwright call blocks in a background thread that `signal`-mode can't interrupt, which previously let a single stuck test ride GitHub's 6h default job timeout instead of failing cleanly.

#### Finishing a dependency PR

**Paused since 2026-12-12:** every entry has `open-pull-requests-limit: 0`, so Dependabot opens no version-update PRs (its first run opened 21 at once, each with a full CI run, and main's run queued behind them). To resume, set the limit back on one ecosystem at a time. When enabled, Dependabot (`.github/dependabot.yml`) opens update pull requests every Monday at 04:00 UTC for every pinned version: action SHAs, the Dockerfile and compose base images (tag and digest), npm, and the backend's and Python e2e suite's pip pins. Minor and patch updates of one ecosystem come as one PR, majors one by one. Node majors (stays on 22), Postgres majors (need a dump and restore), and majors of `fast-check`, React 18's family and TypeScript (held by Create React App) are never offered. Nothing merges by itself. When a PR's CI is red, the failing pin test names what else to move; push the fix to the Dependabot branch:

- **`constraints.txt`**: if `pip install -c` fails, regenerate `backend/constraints.txt` (command in its header) or `e2e/python/constraints.txt` (a `pip freeze` in a fresh venv) in the PR.
- **Pairs**: `@playwright/test` with the pip `playwright` pin (then regenerate the e2e constraints), ruff in `requirements-test.txt` and `constraints.txt`, Django's major.minor with its pin test.
- **CI's own values**, which Dependabot can't see: `node-version` and `python-version` in `ci.yml` must equal the Docker base tags, and CI's Postgres service image must equal compose's (`test_compose_config.py`); `runs-on` moves only with a Playwright version that supports the new runner image.

---

## API Overview

| Method          | Endpoint                                    | Description                                        |
| --------------- | ------------------------------------------- | -------------------------------------------------- |
| GET             | `/api/health/`                              | Health check (no DB/TMDB calls)                    |
| GET             | `/api/tmdb/<path>`                          | TMDB API passthrough (key stays server-side)       |
| POST            | `/api/auth/register/`                       | Create account (`403` when `REGISTRATION=closed`)  |
| GET             | `/api/auth/config/`                         | Public config: `{registration: "open" \| "closed"}` (no auth, unthrottled) |
| POST            | `/api/auth/login/`                          | Login (returns access + refresh tokens)            |
| POST            | `/api/auth/token/refresh/`                  | Refresh access token                               |
| POST            | `/api/auth/logout/`                         | Revoke a refresh token (server-side logout)        |
| GET/PATCH       | `/api/auth/profile/`                        | Get or update profile (requires auth)              |
| POST/DELETE     | `/api/auth/avatar/`                         | Upload or remove profile photo (requires auth)     |
| DELETE          | `/api/auth/delete-account/`                 | Permanently delete account and all data            |
| POST            | `/api/auth/clear-library/`                  | Empty the whole library (password in body), keep the account |
| GET             | `/api/auth/sessions/`                       | This account's live sign-in sessions (device, dates, current) |
| DELETE          | `/api/auth/sessions/<id>/`                  | Sign out another session (at its next refresh)               |
| POST            | `/api/auth/sessions/end-others/`            | Sign out every session except this one                       |
| POST            | `/api/auth/password-reset/`                 | Request email password reset link                  |
| POST            | `/api/auth/password-reset/confirm/`         | Confirm reset with uid + token + new password      |
| POST            | `/api/auth/verify-email/send/`              | Mail the confirmation link again (signed in)     |
| POST            | `/api/auth/verify-email/confirm/`           | Confirm an email address with the link's token   |
| POST            | `/api/auth/undo-change/`                    | Secure an account from a change notice's link    |
| GET/POST        | `/api/watchlist/`                           | List or add watchlist entries                      |
| DELETE/PATCH    | `/api/watchlist/<id>/`                      | Remove or update a watchlist entry                 |
| DELETE          | `/api/watchlist/clear/`                     | Remove all watchlist entries                       |
| POST            | `/api/watchlist/bulk/`                      | Bulk-import watchlist entries (backup restore)     |
| GET             | `/api/watchlist/upcoming/`                  | Watchlist titles released in `from`–`to` (≤31 days) in `region` |
| GET             | `/api/watchlist/facts/`                     | Length, genres and services (`region`) of unwatched watchlist titles |
| GET/POST        | `/api/watched/`                             | List or add watched entries (optional past `watchedAt`) |
| DELETE          | `/api/watched/<id>/`                        | Remove a watched entry                             |
| DELETE          | `/api/watched/clear/`                       | Remove all watched entries                         |
| POST            | `/api/watched/bulk/`                        | Bulk-import watched entries (CSV / backup restore) |
| GET/POST        | `/api/rewatches/`                           | List rewatches (optionally one title's) / log one   |
| DELETE          | `/api/rewatches/<id>/`                      | Remove a rewatch                                   |
| POST            | `/api/rewatches/bulk/`                      | Bulk-restore rewatches, create-only (backup)       |
| GET/POST        | `/api/ratings/`                             | List or add/update ratings                         |
| DELETE/PATCH    | `/api/ratings/<id>/`                        | Remove or update a rating                          |
| POST            | `/api/ratings/bulk/`                        | Bulk-import ratings (backup restore)               |
| GET/POST        | `/api/lists/`                               | Create and list user lists                         |
| DELETE/PATCH    | `/api/lists/<id>/`                          | Delete, rename or rank a list                      |
| POST            | `/api/lists/<id>/items/`                    | Add an item to a list                              |
| POST            | `/api/lists/<id>/items/bulk/`               | Bulk-add list items, up to 500 (backup / CSV import) |
| DELETE          | `/api/lists/<id>/items/clear/`              | Remove all items from a list (keeps the list)      |
| DELETE/PATCH    | `/api/lists/<id>/items/<item_id>/`          | Remove an item from a list / set its note          |
| POST            | `/api/lists/<id>/items/<item_id>/move/`     | Move an item of a ranked list to a place           |
| GET             | `/api/stats/`                               | Watch history statistics                           |
| GET             | `/api/episode-progress/`                    | Every show's progress, paginated (backup export)   |
| POST            | `/api/episode-progress/bulk/`               | Bulk-restore episode progress, create-only         |
| GET/POST/PATCH/DELETE | `/api/episode-progress/<show_id>/`    | Get/set/update/delete episode progress             |
| GET/POST        | `/api/followed-people/`                     | List followed people / follow a person             |
| POST            | `/api/followed-people/bulk/`                | Bulk-restore follows, create-only, keeps followed time |
| PATCH/DELETE    | `/api/followed-people/<person_id>/`         | Change a follow's scope / unfollow a person        |
| GET             | `/api/followed-people/upcoming/`            | Followed people's dated releases in `from`–`to` (≤31 days, cache only) |
| GET/POST        | `/api/followed-companies/`                  | List followed studios / follow a studio (≤200)     |
| POST            | `/api/followed-companies/bulk/`             | Bulk-restore followed studios, create-only (backup) |
| DELETE          | `/api/followed-companies/<company_id>/`     | Unfollow a studio                                  |
| GET/POST        | `/api/my-services/`                         | The user's streaming services / add one (≤50)      |
| DELETE          | `/api/my-services/<provider_id>/`           | Remove a streaming service                         |
| POST            | `/api/my-services/bulk/`                    | Bulk-restore streaming services, create-only (backup) |
| GET             | `/api/recommendations/for-you/`             | Trending + genre-based recommendations             |
| GET             | `/api/recommendations/personalized/`        | K-means clustered personalized recommendations     |
| GET             | `/api/recommendations/followed-people/`     | Top-rated credits from followed people             |
| GET             | `/api/up-next/`                             | Shows in progress with their status (`limit`)      |
| GET             | `/api/notifications/new-releases/`          | New releases from followed people + tracked shows' news |
| POST            | `/api/notifications/mark-seen/`             | Mark the shown notifications (`keys`) as read      |
| GET/POST        | `/api/notifications/muted/`                 | List or add titles hidden from notifications       |
| POST            | `/api/notifications/muted/bulk/`            | Bulk-restore muted titles, create-only (backup)    |
| DELETE          | `/api/notifications/muted/<type>/<id>/`     | Unmute a title                                     |
| GET             | `/api/follow-suggestions/`                  | People in the cast of ≥3 watched titles (top 20)   |
| GET/POST        | `/api/follow-suggestions/hidden/`           | List or add people hidden from suggestions (≤1,000) |
| POST            | `/api/follow-suggestions/hidden/bulk/`      | Bulk-restore hidden people, create-only (backup)   |
| DELETE          | `/api/follow-suggestions/hidden/<person_id>/` | Restore a hidden person                          |
| GET             | `/api/tmdb-auth/request-token/`             | Start TMDB OAuth flow                              |
| POST            | `/api/tmdb-auth/create-session/`            | Complete TMDB OAuth, store session                 |
| GET             | `/api/tmdb-auth/status/`                    | Check if TMDB account is connected                 |
| DELETE          | `/api/tmdb-auth/disconnect/`                | Disconnect TMDB account                            |
| GET             | `/api/tmdb-auth/library/`                   | One page of the connected TMDB account's ratings or watchlist (`kind`, `page`) |

---

## Roadmap

**Considering:**
- [ ] PWA / offline support (Service Workers for poster caching)
- [ ] Per-person or per-list iCal export

---

## Contributors

[![Contributors](https://contrib.rocks/image?repo=SanjayJoshi116/movie-app-v2)](https://github.com/SanjayJoshi116/movie-app-v2/graphs/contributors)

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for dev setup and PR guidelines. [`CLAUDE.md`](CLAUDE.md) holds the project's conventions as short rules, and [`CLAUDE_HISTORY.md`](CLAUDE_HISTORY.md) the detail behind each.

---

## License

MIT © 2026 [SanjayJoshi116](https://github.com/SanjayJoshi116)

See [LICENSE](LICENSE) for the full text.

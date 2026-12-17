## Context

`findByImdbId` (0.52.0) asks TMDB `/find/{id}` through the proxy; the answer has the id, title, poster and score. `pacedLookup` runs 90 lookups a minute, shared by all imports in a tab, and waits out a `429`. `bulkImport()` only adds and never sends ratings to TMDB.

Checked against live TMDB on 2026-12-16: one IMDb id can return two things. `tt0137523` gives the movie Fight Club and an unrelated TV show. An episode's id gives `tv_episode_results`; a malformed id gives nothing.

IMDb's help page says ratings export as a CSV but doesn't name the columns. The expected names are `Const`, `Your Rating`, `Date Rated`, `Title`, `Title Type`, `Year`, and for a watchlist `Position` and `Created`. **They are unconfirmed:** a web search didn't settle them, and forum posts say the format has changed before.

**Watchlist confirmed 2026-12-16** against a real export (1,145 titles, UTF-8 without BOM): `Position, Const, Created, Modified, Description, Title, Original Title, URL, Title Type, IMDb Rating, Runtime (mins), Year, Genres, Num Votes, Release Date, Directors, Your Rating, Date Rated`. Dates are `YYYY-MM-DD`. Title types seen: `Movie`, `TV Series`, `TV Mini Series`, `TV Movie`, `Short`, `Video`. A watchlist does carry `Your Rating` and `Date Rated` (filled on 2 rows), which bears out letting the user pick the kind. The parser needed no change.

**Ratings confirmed 2026-12-16** against a real export (1,192 titles, UTF-8 without BOM): `Const, Your Rating, Date Rated, Title, Original Title, URL, Title Type, IMDb Rating, Runtime (mins), Year, Genres, Num Votes, Release Date, Directors`. No `Position` or `Created`, so it is guessed as ratings. Ratings are whole numbers 1–10; `Date Rated` is `YYYY-MM-DD`. Title types add `TV Episode` (skipped) and `TV Special` (looked up as a movie; if TMDB files one as an episode, it lands in "TMDB doesn't have"). No duplicate ids. The parser needed no change.

## Goals / Non-Goals

**Goals:** a library of 2,000 titles comes in correctly, and an interruption costs little.

**Non-Goals:** importing IMDb custom lists as lists; reviews; keeping the two sites in step; a server-side job.

## Decisions

- **Columns are found by name, in any order, and only the IMDb id is required** (plus the rating for a ratings file). The first task is to check the names against a real export; a file without them is refused with a message naming the missing column.
- **The user says what the file is**, ratings or watchlist, preselected from its columns. A watchlist export may also have a rating column, so guessing alone could import the wrong thing.
- **The title type chooses between a movie and a show.** Types with "series" take the TV result, all others the movie. If that list is empty and the other has exactly one result, that one is taken, because the two sites can file specials and mini-series differently. Episodes, video games and podcast entries are skipped before any lookup.
- **Confirm first, then look up and write in batches of 200.** The file alone gives the counts, so the user can confirm before a wait of about 22 minutes for 2,000 titles. Writing as it goes means that a stop, a closed tab or a lost connection keeps what was done. The alternative, writing only at the end as the TMDB import does, would lose the whole wait.
- **Stop and Continue.** Answers are kept while the dialog is open, so Continue goes on from there. Starting again later repeats the lookups but adds nothing twice.
- **A rating isn't a watch.** "Also mark these as watched" is off by default and explains that the day is the rating's day. A day has no time, so it is stored at noon UTC with the zone UTC, and reads as that day everywhere (`entry_day`).
- **Failed isn't unknown.** Titles TMDB never answered for are counted apart from those it doesn't have, and Continue tries them again. Ones it doesn't have are listed by name with their IMDb link.
- **A shared runner**, `importRunner.ts`: lookup in batches, write, totals, stop, session guard. The dialog holds itself and Edit Profile open while it runs, with Stop as the way out.

## Risks / Trade-offs

- [The export's columns differ from what we expect] → checked against a real file before the parser is written; found by name; a clear message otherwise.
- [A long import shares the 120-a-minute proxy budget with browsing] → the pacer takes 90 and is shared by all imports in the tab.
- [Each batch that adds watches or ratings starts a recommendations refresh] → `request_refresh` coalesces them; 200 per batch keeps it to about ten for 2,000 titles.
- [`findDestination` (pasted links) takes the movie when an id gives two results] → a pasted link has no title type; left as it is.

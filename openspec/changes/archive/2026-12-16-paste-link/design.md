## Context

`SearchBox` (sidebar and phone drawer) puts the term in `UIContext`, adds it to recent searches and navigates to `/search?q=…`. `SearchPage` copies `q` into the context in a layout effect and mounts tabs that search on mount. Fetchers go through `sharedGet`; the backend proxy accepts paths of letters, digits, `_` and `-` (so `find/tt0137523` passes) and caches anything that isn't a list for 6 hours. `/find/{id}?external_source=imdb_id` answers with `movie_results`, `tv_results`, `person_results`, `tv_season_results` and `tv_episode_results`; an episode result carries `show_id` and `season_number`. `TVDetailPage` already reads `?season=`.

## Goals / Non-Goals

**Goals:** one parser other features can reuse (import, share target); exact matches only where the link holds an id.

**Non-Goals:** following short links (`boxd.it`) or fetching another site's page, which needs an outbound request the CSP and the privacy stance rule out; Rotten Tomatoes, Wikipedia and the rest; a paste button.

## Decisions

- **`parseTitleLink(text)`** is pure and returns `{ kind: "page", path }`, `{ kind: "imdb", id }`, `{ kind: "search", query, tab }` or null. It takes the first `http(s)` address in the text, or one typed without a scheme when the whole text is that address, and parses it with `URL`. Hosts are compared exactly against a list (with `www.` and `m.`), never with `includes`, so a lookalike host is text. Ids must be 1 to `INT32_MAX`. The path is built from the parsed number and a fixed prefix, never from the link's own text.
- **Resolve on the Search page, not in the box.** A link in `?q=` then works after a reload and from the share target (31) with no second path. `SearchPage` parses `q` before mounting the tabs: `page` renders a `Navigate replace`; `search` replaces `q` and `tab`; `imdb` mounts a small `ImdbLookup` component that owns the request, its loading, not-found and error states.
- **The context never sees the link.** The layout effect skips it, and `SearchBox` clears its own input and skips `addRecent` when the parser recognises the text. Otherwise the link would come back in the box on every page.
- **Which result wins:** an id belongs to one thing, so the first non-empty list in the order movie, show, person, episode, season.
- **Superseded answers** are dropped with a `cancelled` flag: a second link pasted during the lookup must win.
- **`/` follows `?`:** a window listener in `SearchBox`'s sidebar instance, guarded by `hasCommandModifier`, `isForeignTarget`, `defaultPrevented` and `repeat`, with a row under "Anywhere" in `SHORTCUT_GROUPS`. It acts only when its input is actually displayed, so the phone's hidden sidebar never takes focus; the drawer's instance doesn't listen.
- **Slug words:** hyphens to spaces, a trailing 19xx or 20xx removed when words remain. "wonder-woman-1984" then searches "wonder woman", which still lists it, while TMDB's search finds nothing for a title with its year appended.

## Risks / Trade-offs

- [WCAG 2.1.4: a single-character shortcut that works anywhere can be set off by speech input] → the same exposure `?` already has. It only moves focus and changes nothing; a switch for both belongs on the settings page (198).
- [IMDb, Letterboxd or JustWatch change their addresses] → an unrecognised link falls back to a text search, as today.
- [A film really named by its id pattern, `tt` and seven digits] → none is known; the bare form needs the whole text to match.

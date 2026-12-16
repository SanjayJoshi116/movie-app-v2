## Why

People find titles on IMDb or TMDB, or are sent a link to one. Pasting it into search today looks for the address as a title and finds nothing (ideas.md 5). Reading such links is also what a later IMDb import (14) and the installed app's share target (31) need.

## What Changes

- A TMDB link to a movie, show, season, person or collection, searched for, opens that page.
- An IMDb title or name link, or a bare IMDb title id (`tt0137523`), is looked up on TMDB and opens the match. An episode's link opens its show at that season.
- A Letterboxd or JustWatch title link carries no id, so its words are searched instead.
- A link that TMDB has no match for says so; a failed lookup offers Retry.
- The link may have other text around it, as shared links often do.
- Links are not added to recent searches.
- `/` moves to the sidebar's search box from anywhere on a page, and the `?` list of keys names it.

## Capabilities

### New Capabilities

- `title-links`: what the search does with a pasted link from another site.

### Modified Capabilities

- `accessibility`: the key list includes `/`, which focuses the search box.

## Impact

- New `src/utils/titleLink.ts`, a lookup view on the Search page, `SearchBox.tsx`, `KeyboardHelp.tsx`, one new fetcher in `src/api/tmdb.ts` (`/find/{id}`, through the proxy, whose path rule already accepts it).
- A live TMDB check for `/find`. No backend change, no new origin: no other site is contacted.

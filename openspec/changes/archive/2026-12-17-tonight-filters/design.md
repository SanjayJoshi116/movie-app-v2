## Context

The Watchlist page filters in the browser through `useLibraryFilters`, with the watched filter as its `extraFilter`. `watchlist-releases` adds cached facts per title: runtime, genres, the latest episode's length and services per region. The recommendation engine's `TMDBMediaCache` can't serve: it holds only titles someone watched or rated (2 of 22 unwatched watchlist titles in the local dev library, none with a runtime).

## Goals / Non-Goals

**Goals:** narrow a watchlist to what fits this evening, honestly about what isn't known.

**Non-Goals:** a page of its own; saved rules ("smart lists"); the same filters on Watched or lists; sorting by length.

## Decisions

- **`GET /api/watchlist/facts/?region=` answers for the user's own watchlist.** Per title: id, type, minutes, genre ids, and the services of that region only, so 500 titles stay small. It considers the 500 pinned and newest unwatched titles, fetches up to 20 uncached ones within 10 seconds, and reports `unchecked`.
- **Asked only when one of the filters is used**, so opening the Watchlist costs nothing new. While `unchecked` goes down, the page asks again, one request at a time; it stops when a request brings nothing new, when the filters are cleared or on leaving. Results appear as they arrive.
- **An unknown value doesn't pass an active filter, and is counted.** "6 titles couldn't be checked" under the filters, with a button to try again. Letting them through would put a three-hour film under "up to 100 minutes".
- **For a show, the length is one episode's** (the latest one's, since TMDB rarely lists a usual length), shown as approximate. The stored runtime of a show is the whole series and would be useless here.
- **Length choices are fixed:** any, up to 45 minutes, up to 100 minutes, up to 2 hours. A slider invites precision the data doesn't have.
- **Genre choices are those present in the facts loaded so far**, by name. The select asks for the facts when it is opened. Movie and TV genres have different ids and partly different names; equal names are one choice.
- **"On my services" compares the title's own streaming, free and ad-supported services with the user's**, so a store never counts, unlike in discover. No fallback to US services: a title on Hulu isn't on a German user's service.
- **Watched titles have no facts**, so a filter in use leaves them out without counting them as not checked.
- **Surprise me picks from every unwatched title that passes the filters**, not only the current page. It opens the title's page with the usual return state, so Back comes back to the same filters.
- **Choices are kept for the tab session** under the page's key prefix and checked on restore; "Clear filters" resets them.

## Risks / Trade-offs

- [A first use with 300 titles takes about 15 requests] → results appear as they arrive, the facts are shared and kept, and the endpoint's rate is set to allow it.
- [Titles beyond 500 are never judged] → they count as not checked.
- [Finale lengths mislead] → the "about" label.

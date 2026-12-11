## Why

A browse or search card shows only the title and the TMDB score. Remakes and titles that share a name look identical: two "Dune" cards, three "The Office" cards, and nothing on the card tells them apart. A title the user has rated looks no different from one they haven't, though the rating is already loaded (ideas.md F4, idea 70, which absorbed 215).

## What Changes

- Every `MediaCard`, the poster card of the Movies, TV and Anime grids, Search's Movies/TV tabs and the company/keyword pages, gets a meta line under the title with:
  - the release year, from `release_date` for a movie or `first_air_date` for a show, both already in every TMDB list answer;
  - "You 8" when the user has rated the title, from the ratings already loaded.
- A title without a usable date shows no year. An unrated title shows no "You" mark. The line keeps its height when empty, so cards in a row stay the same height.
- No new request. This works the same at every viewport, with no hover.
- Not included: runtime on cards (one request per card) and a hover quick look (long-press fights scrolling on touch). Both were dropped with idea 215.

## Capabilities

### New Capabilities

- `media-cards`: what a browse/search poster card tells the user about a title beyond its poster and name.

### Modified Capabilities

None.

## Impact

- `src/utils/mediaSummary.ts`: `MediaSummary` gains `year: string | null`, filled by `toMediaSummary`. Its callers (Movies, TV, Search, company/keyword pages, Welcome) spread it and need no change. Welcome ignores the field.
- `src/components/MediaCard.tsx`: the meta line, and a read of the ratings context.
- `MediaCard.test.tsx` and the `toMediaSummary` tests.
- No API, backend or dependency change.

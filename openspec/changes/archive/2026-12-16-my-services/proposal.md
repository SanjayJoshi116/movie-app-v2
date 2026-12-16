## Why

The app shows every service a title is on, but not which of them the user has. Finding something to watch tonight means knowing the list by heart and opening titles one by one (ideas.md 9).

## What Changes

- Edit Profile's Data & TMDB tab gets "My services": the streaming services the user has, picked from those TMDB lists for their region. Kept with the account.
- Where to Watch puts the user's services first and marks them, and also lists free and ad-supported services, which are missing today.
- Mark as Watched lists the user's services first under "Watched on".
- The browse filters get "On my services".

## Capabilities

### New Capabilities

- `my-services`: choosing and keeping the list of services.

### Modified Capabilities

- `title-details`: Where to Watch shows free services and the user's own first.
- `mark-watched`: the user's services come first in the platform list.
- `browse-filters`: an "On my services" filter.
- `data-backup`, `library-reset`, `library-limits`: the new collection joins them.

## Impact

- Backend: a `StreamingService` model with a migration, its endpoints (list, add, remove, bulk restore), `library_limits` and the clear.
- Frontend: a lazy provider for the collection, `ProfileModal`, `WatchProviders`, `MarkWatchedModal`, `FilterPanel`, `filtersToTMDBParams`, `hasActiveFilters`, backup (with `AccountSnapshot`), cross-tab sync.
- TMDB: `/watch/providers/movie` and `/tv` for the picker; the filter adds two parameters to the existing discover request.

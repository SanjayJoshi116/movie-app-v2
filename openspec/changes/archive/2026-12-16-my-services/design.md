## Context

The region is a device preference (`cinedb_region`, `useRegion()`), and TMDB's provider ids depend on it: Amazon Prime Video is 9 in the US and 119 in India. `WatchProviders` reads `flatrate`, `rent` and `buy`.

Checked against live TMDB on 2026-12-16:

- `with_watch_providers` with `watch_region` is one discover request, and ids joined by `|` mean "any of them". For subscription and free services it was right every time: all 48 sampled titles for Netflix and Prime (movies and TV, US and India) stream there, and Tubi, Pluto and Apple TV matched 10 of 10 US movies each.
- For stores it isn't. Apple TV Store, Google Play, Fandango, Amazon Video and YouTube return titles they only rent or sell, and adding `with_watch_monetization_types=flatrate|free|ads` doesn't help: none of 10 sampled titles streamed on the chosen store. TMDB appears to check the two conditions separately.
- The provider lists are long (US: 296 for movies, 279 for TV; India: 90 and 67), differ between movies and TV, and don't say which entries are stores.

## Goals / Non-Goals

**Goals:** the choice is useful in three places on the day it ships, with no request per title.

**Non-Goals:** prices; alerts when a title joins a service (TMDB has no date for that); a filter for rentals; a different list per device.

## Decisions

- **Kept with the account, not the device.** A subscription belongs to the person, so it follows them to a new device and into a backup. The region stays a device preference.
- **Ids are stored with their name and logo and matched against whatever region is shown.** A saved service the current region doesn't have stays in the list, is marked as not offered there, and matches nothing. Nothing is translated between regions: guessing that 9 and 119 are the same service would be wrong elsewhere.
- **The picker is a searchable multi-select** of the movie and TV lists merged by id, in TMDB's order for the region, which puts the big services first.
- **Known stores are left out of the picker** (a constant of ids: Apple TV Store, Google Play, Fandango, Amazon Video, YouTube, Microsoft Store), since the filter can't be right for them. TMDB doesn't label the rest, so a smaller regional store can still be picked; the picker's hint says to choose services the user subscribes to or that are free.
- **Each pick is its own request, and the answer is the whole list** (changed 2026-12-16 after the review). The first version replaced the whole list (`PUT`), so a device holding an old list deleted what another device had added. Adds and removes are idempotent, run in one queue, and the returned list (at most 50) also brings the other device's changes. The bulk endpoint for a restore is add-only like every other.
- **"Yours" in Where to Watch means streaming, free or with ads**, never rent or buy: a store isn't a service the user has.
- **Free and ad-supported offers get one "Free" heading.** They mean the same to a user deciding what to pay.
- **The filter waits for the list.** With "On my services" applied, the grid loads after the services have, and shows the load error if they fail. Falling back to unfiltered titles under an active filter would be a wrong answer. A changed list or region reloads the grid.
- **No monetization parameter is sent.** It changed at most 5 of 10,072 results for the services the picker offers, and suggests a guarantee it doesn't give.
- **The provider is lazy**, like the follow providers: it loads on first use.

## Risks / Trade-offs

- [Discover can list a title a regional store only rents] → the hint above, and Where to Watch on the title's page stays exact.
- [Provider ids change or disappear at TMDB] → the saved name and logo keep the entry readable and removable.
- [Another user-owned collection to keep in step] → it follows the existing checklist: clear, backup with comparison, limits, cross-tab sync, Danger Zone text.
- [The profile tab grows] → one row beside the region; the tab row isn't touched.

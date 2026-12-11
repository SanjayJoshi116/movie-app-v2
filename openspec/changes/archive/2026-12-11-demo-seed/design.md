## Context

See proposal.md for why. `create_account` already creates an account under registration's rules (`RegisterSerializer`, the locked email check, password from a prompt or `--password-stdin`). Every library collection has a bulk endpoint built on `bulk_import()` (create-only, all-or-nothing per request, library limits, `after_insert` hooks such as watchlist pin capping and recommendation refresh scheduling). The bulk watched serializer takes title, poster, score, watched time and zone, runtime and platform, but not genres, language or year: those come from the metadata backfill, which since `shared-title-metadata` copies them from a fresh `TMDBMediaCache` row (fresh for `CACHE_TTL_DAYS`, 7) with no TMDB call. The Docker image carries `userdata/` but not tests or `scripts/`.

## Goals / Non-Goals

**Goals:**
- One command, no network, deterministic content, dates relative to today.
- Writes through the real bulk paths, so the seeded rows are exactly what a restore would store.

**Non-Goals:**
- No TMDB connection, avatar, notifications history or recommendation precompute (For You computes on first open, as for any account).
- Not guest mode (29): no automatic cleanup or expiry.
- No `--force` overwrite of an existing account.

## Decisions

- **Data file: `userdata/demo_library.json`, generated once and committed.** About 200 real TMDB titles (movies and TV, several languages and decades) with id, type, title, poster path, score, genre ids, original language, release year, runtime and a few top-cast entries; about 10 people (id, name, profile path) chosen among their directors and leads; 5 shows with a season/episode count. Generated during implementation by a throwaway script against live TMDB (deleted after, per the repo's `verify_*` rule) and then hand-checked; the command only reads it. Alternative: fetch at run time; rejected, the point is a seed that works offline and makes no budget calls.
- **Shapes from a fixed random seed.** `random.Random(seed)` (a `--seed` option, default fixed) picks which titles are watched, rated, on the watchlist, shelf and lists, and spreads watch times over the last 730 days with a weekend and evening bias, zones from a short list, platforms from the app's platform names. Same seed, same library shape; dates move with today.
- **Writes through the bulk views, not the models.** The command builds each collection's request body (the same JSON a backup restore sends) and calls the bulk view functions with DRF's `APIRequestFactory` and `force_authenticate(user)`. Calling a view still runs its throttles; the seed sends about a dozen requests, well under the per-user rate. Order mirrors a restore: watched, didn't finish, ratings, watchlist (with `pinnedAt`), lists (create, then `items/bulk`), follows, episode progress. A non-2xx answer raises, and everything runs in one `transaction.atomic()` together with the account creation, so a failure leaves nothing. Alternative: `Model.objects.bulk_create`; rejected, it would skip serializers, limits and hooks, so the seed could store what the app never would.
- **Shared title details from the file.** After the library, the command upserts a `TMDBMediaCache` row per seeded title through `media_cache.store_details` (genres, language, year, top cast, `not_found` false) unless a fresh row exists. The first Stats visit then copies metadata with no TMDB call.
- **Account creation shared with `create_account`.** Move its serializer + locked email check into a small helper both commands call, so the rules can't drift. Email optional, as for `create_account`.

## Risks / Trade-offs

- [Poster paths in the file go stale when TMDB replaces an image] → posters are refreshed by the library snapshot refresh when a detail page opens; a stale one shows the placeholder, never an error.
- [Recommendation refresh scheduled on commit runs in the command's process and is cut short when it exits] → harmless: For You computes on first open, like after a restore.
- [The data file adds ~60 KB to the image] → acceptable; it's one file.

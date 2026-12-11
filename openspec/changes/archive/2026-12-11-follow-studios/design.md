## Context

The bell's poll (`notifications_views.new_release_notifications`) gathers person credits (`_fetch_followed_people_credits(deadline=…)`) and show facts (`show_news.fetch_shows(ids, deadline)`) under one absolute deadline (`NOTIFICATIONS_BUDGET_SECONDS`, pinned by `test_notifications`), on the module-level `FOLLOWED_POOL`, keeping late results in a lock-guarded store that the next poll caches on its request thread. Items carry `kind` and seen keys; mark-seen records what a poll shows from the cache only (`_window_items`, `MAX_SEEN_ITEMS`), and mutes apply through `muted_keys`. Each bulky cache has its own alias (`person_credits`, `show_status`). Follows of people: `FollowedPerson`, `/followed-people/`, `FollowedPeopleProvider` (lazy), limits through `library_limits.get_or_create`, backup `followed.csv`, `clear_library`, cross-tab table. The company page comes from `company-keyword-pages`.

## Goals / Non-Goals

**Goals:** follow studios with the same guarantees people follows have (limits, backup, clear, cross-tab, unread rules), and studio news inside the existing poll budget.

**Non-Goals:** "New from <studio>" sections on For You, Calendar's followed switch for studios, following keywords or collections (no "new work" worth a notification; collections are completion tracking), TV networks, per-studio scopes (movies only / TV only): every studio follow covers both.

## Decisions

- **Separate model** `FollowedCompany(user, company_id, name ≤500, logo_path ≤500 null, followed_at)`, `unique_together (user, company_id)`, `CheckConstraint company_id > 0`, `Meta.indexes (user, -followed_at, -id)`; migration created with `makemigrations`. Limit `"followed_companies": (200, …)`.
- **API** mirrors followed people: `GET/POST /api/followed-companies/` (POST through `library_limits.get_or_create` with the related manager; input serializer with `companyId` 1..`INT32_MAX`, `name` ≤500, `logoPath` ≤500), `DELETE /api/followed-companies/<company_id>/`, `POST /api/followed-companies/bulk/` through `bulk_import(identity=…, limit=…)`. Paginated with `-followed_at, -id`.
- **`company_news.py`** modelled on `show_news.py`: `_fetch_company(company_id, window)` runs two discover calls (movie: `primary_release_date.gte/lte`; tv: `first_air_date.gte/lte`; `with_companies`, `sort_by=popularity.desc`, page 1) through `tmdb_client._request`, cleans results to `{id, media_type, title, poster_path, release_date}` (`result_list`, `_number`), stores `{fetched_on, window, items}` in the `company_news` alias for 6 h under `company:v1:<id>`. A failure stores nothing. Workers do HTTP only; cache reads/writes stay on the request thread; late results in a lock-guarded dict with a cap, emptied by `backend/conftest.py`.
- **Window per fetch, not per device:** the cached window is the server-day window when fetched (−32/+2 days); items are then filtered by the device's window when building items, like person summaries.
- **Poll order and budget:** persons, then shows, then studios, all with the same `deadline`; `COMPANY_NEWS_MAX_FETCH = 10`. The pin in `test_notifications` doesn't change; a new test asserts studios share the deadline (a slow studio fetch can't extend the answer).
- **Items:** `kind: "release"` with a `source: {type: "company", id, name}` label field; dedupe by `(media_type, id)` against person items (person item wins, it carries a role). Seen keys `[id, "<media_type>"]`, the same key a person release uses, so a title seen through a person is seen for the studio too. Watched/muted filters as for persons.
- **Frontend:** `FollowedCompaniesProvider` mounted in `index.tsx` beside followed people, lazy on first use, `guardedReload` + session generation + per-company inflight slot, `error`/`retry`/`reload`/`quietReload`. Company page button disabled while loading/error. Following page gains a Studios section (its own load state). Notification items show "From <name>" through the existing item renderer (label through a `companyLabel(name, id)` fallback for a blank name).
- **Backup:** `followed_studios.csv` (`company_id`, `name`, `logo_path`, `followed_at`) through `buildCSVString`/`parseBackupCSV` with `parseId`/`parseTitle`/`parsePosterPath`/`normalizeWatchedAt`-style helpers; joins `AccountSnapshot`, `diffBackup`, `pickedContents`; restored after `followed.csv`.
- **Clear and sync:** `clear_library` deletes `FollowedCompany` rows (raw delete in the same transaction; `test_clear_library` pin updated); the frontend reloads the provider after a clear. `collectionsForWrite` maps `/followed-companies/` to `followed-companies`; `CrossTabSync` calls the provider's `quietReload()`.

## Risks / Trade-offs

- [Big studios (Warner Bros., Disney) release many titles a month] → page 1 by popularity (20 per type) is the cap per studio; the bell's `MAX_ITEMS` cap still applies.
- [Discover by company misses distribution-only credits] → TMDB's `with_companies` is production companies; stated in the Following page's help text ("produced by").
- [More TMDB calls per poll] → at most 20 calls (10 studios × 2) per poll, only for uncached studios, on the pool the budget already bounds; cached 6 h.
- [Scope creep across B4 and F3 code] → depends on `company-keyword-pages` being applied first; tasks are ordered backend → provider → UI → data paths.

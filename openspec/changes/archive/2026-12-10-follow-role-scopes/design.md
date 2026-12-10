## Context

`_fetch_person_credits` walks TMDB `combined_credits` `cast` then `crew`, cleans each through `_clean_credit` (id, type, title, poster, date, score) and keeps the first entry per `(id, media_type)`, dropping later ones. `_store_credits` writes `person:v3:<id>:new` and `:recent` together; readers (`_window_items` for poll and mark-seen, `followed_people_recommendations`) index cleaned credits directly. TMDB cast entries carry `character`; crew entries carry `department` and `job`. TV creators come through as crew with department `Creator` (job `Creator`), to be confirmed by the live shape check.

## Goals / Non-Goals

**Goals:** roles cached once per person (shared by all followers); scope applied identically in poll, mark-seen and "New from"; no extra TMDB calls.

**Non-Goals:** more scopes (producing, composing): three cover the noise reported, and `all` stays the escape hatch. Per-title mute is its own change (`mute-notification-items`). Filtering the person page's credit tabs by scope (that page shows everything on purpose).

## Decisions

- **Roles on the cleaned credit, merged.** `_clean_credit` gains `acting` (bool), `character` (str, cut to 100 code points, `""` if absent) for cast, and `jobs` (list of `[department, job]`, each string cut to 50) for crew. `_fetch_person_credits` merges a later entry's roles into the kept one instead of dropping it, capping `jobs` at 6 per title. Bounded size keeps a summary entry small and the `DatabaseCache` row count unchanged.
  - Alternative: store raw cast and crew lists. Rejected: unbounded size, and readers would re-merge on every poll.
- **Key bump to `person:v4:`.** Old entries lack roles, so they must never be read. Both keys keep the one per-person prefix (cull eviction order). Cost: one cold refetch of everyone, spread by `NOTIFICATIONS_MAX_FETCH` (40/poll) and the 15 s budget as today; no budget change.
- **Scope is a model field**, `FollowedPerson.scope` `CharField(max_length=20, choices=[all, acting, directing_writing], default="all")`. One migration with the default (no data migration). Filtering lives in one helper `credits_in_scope(credits, scope)` in `social_views.py` and a `role_label(credit, scope)`; `_window_items` and `followed_people_recommendations` call both, so the poll, mark-seen and "New from" can't disagree. `directing_writing` = any job whose department is `Directing`, `Writing` or `Creator`.
- **Label rule** (server-side, so every client says the same): acting first ("as X" or "Acting"), then distinct job names in TMDB order; at most two, joined with ", ". Returned as `role` on items; the client renders it as text only.
- **Scope write** is `PATCH followed-people/<person_id>/` with a small input serializer (choices), `update_fields=["scope"]`, 404 when not followed. It does not change `followed_at` (list order). The frontend writes through `FollowedPeopleContext` with the per-person inflight slot and bumps `changes` (so the bell refreshes through its existing debounce).
- **Backup:** `followed.csv` adds `scope` after `followed_at`; `parseFollowScope` in `csvParse.ts` maps blank/unknown to `all`; bulk serializer accepts optional `scope` with choices and default `all`. Restore stays create-only.

## Risks / Trade-offs

- [The key bump empties every bell for a few polls on a big install] → items return as people refetch; mark-seen keeps `seen_items` for uncached people (existing rule), so nothing comes back as unread falsely.
- [TMDB labels creators differently than assumed] → the live check (`test_tmdb_live`) asserts a known creator's credit department; adjust the department set there before archiving.
- [A title only in a cameo for every follower] → left out under `directing_writing`; that is the point of the scope.

## Migration Plan

Deploy migration (nullable-free default, instant on PostgreSQL 11+). Old `v3` cache entries age out under their TTL; no cleanup needed. Rollback: the old code reads `v3` keys (cold again) and ignores the column.

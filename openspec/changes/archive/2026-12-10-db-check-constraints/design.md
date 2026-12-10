## Context

Bounds live in DRF serializers (`FiniteFloatField`, `MediaIdentityMixin`, `INT32_MAX`), restated on hand-declared camelCase fields. No model has `Meta.constraints`; Django's `PositiveIntegerField` adds `>= 0` checks on its own (episode progress season/episode, budget, details pending). Writes outside serializers: `metadata_backfill._store` (genres, language, year from TMDB), `library_views` snapshot `.update()` (bounded input serializer), `_store_media_cache` (genres, cast). Migrations run at container boot (`docker-entrypoint.sh`) and in `start.py`.

## Goals / Non-Goals

**Goals:** a serializer slip becomes one failed write; migration never fails on old data.

**Non-Goals:** text length (already enforced by `varchar(n)`), timestamp ranges (the `watched_at` read-side guards cover it), constraints on auth tables, translating a refused write into a 400.

## Decisions

- **Declared in `Meta.constraints`, not only in the migration.** Same rule as indexes (CLAUDE.md): a migration-only constraint is removed by the next `makemigrations`. Django 5.2 syntax `models.CheckConstraint(condition=Q(...), name=...)`. Names `<model>_<rule>` (e.g. `watched_vote_range`, `rating_half_step`), each under 63 bytes.
- **Rules.**
  - `media_type__in=["movie","tv"]` on WatchlistEntry, AbandonedEntry, MutedTitle, DismissedRecommendation, WatchedEntry, RatingEntry, UserListItem, TMDBMediaCache.
  - `media_id__gt=0` on the same eight; `person_id__gt=0`; `show_id__gt=0`. No upper bound: `integer` already caps at `INT32_MAX`.
  - `vote_average__gte=0, vote_average__lte=10` on the five tables with the column. PostgreSQL orders `NaN` above all numbers, so `<= 10` is false for it and the row is refused; no separate NaN rule.
  - Rating: range plus half step through a lookup expression, `Exact(F("user_rating") * 2, Floor(F("user_rating") * 2))` (Django supports lookup expressions as constraint conditions). Float `x*2` for a half step is exact in binary, so no tolerance needed.
  - `Q(runtime_minutes__isnull=True) | Q(runtime_minutes__gte=0)`.
  - `release_year`: null, `-1` (`metadata_backfill.UNKNOWN_YEAR`), or `0..3000`. 0 is allowed because a TMDB date of `0000-…` parses to 0 today; the serializer's 1800 floor stays on input. Alternative (force serializer bound 1800): rejected, the backfill writes TMDB's value and must not start failing.
  - `scope__in` the three `SCOPE_*` values.
- **One migration, repair then add.** `RunPython(repair, noop)` before the `AddConstraint` operations, in the same migration (atomic on PostgreSQL, so a failed add rolls the repair back). The repair uses `apps.get_model` and queryset `.update()`/`.delete()`, never model imports. NaN: `filter(vote_average__gt=10)` catches it in PostgreSQL, so "clamp above 10 to 10" would turn NaN into 10; do NaN first with `filter(vote_average=float("nan"))`, which PostgreSQL matches (`'NaN' = 'NaN'` is true there), setting 0. Ratings: snap with `Round(F*2)/2` then clamp to [0.5, 10]; a NaN rating is deleted (no sane value, and a rating row is user-entered; the title stays watched elsewhere). Deleting a `UserListItem`/library row with media_type outside movie/tv or id ≤ 0: such rows can't render or link anyway.
- **Refusal stays a 500.** Existing `IntegrityError` handlers re-raise unless their own condition holds (`bulk_import` re-raises when the user exists; `_not_found_if_list_gone` when the list exists; `get_or_create` re-raises the original when the retry `get` misses). `_store_media_cache` catches `IntegrityError` and re-reads: a check violation there would keep the old row, which is the "never replace with a failure" rule already. No handler change needed; tests confirm the bulk case returns 500 and stores nothing.

## Risks / Trade-offs

- [A legitimate value outside the rule, e.g. TMDB returns a score above 10] → TMDB scores are 0–10 by definition; frontend writes go through `FiniteFloatField(0, 10)`. Snapshot refresh reads the same bound.
- [Repair deletes user rows] → only rows with impossible identity, which no page shows; NaN ratings are the only user-entered deletion and broke the account anyway.
- [Lock time adding constraints on big tables] → `ADD CONSTRAINT CHECK` scans the table once; libraries cap at 20,000 rows per user, a handful of users. Acceptable.

## Migration Plan

New migration after 0043. Rollback: reverse migration drops the constraints (repair is a no-op reverse). CI's `makemigrations --check` confirms models and migration agree.

## Why

Every write path, bulk imports included, goes through a serializer, so bounds hold only as long as no serializer slips. Two already did: a hand-declared camelCase field lost the model's `max_length`, and a plain `FloatField` stored `NaN`, after which every read of that account failed. PostgreSQL can refuse such rows itself, turning the next slip into one failed write instead of a broken account (idea 153).

## What Changes

- Add `CheckConstraint`s, declared in each model's `Meta.constraints`, to the user-data tables:
  - `media_type` in `movie`/`tv` on every table that has it (watchlist, watched, ratings, list items, Didn't finish shelf, muted, dismissed, title-details cache).
  - Title, person and show ids above 0 (`media_id`, `FollowedPerson.person_id`, `EpisodeProgress.show_id`).
  - `vote_average` between 0 and 10 (the upper bound also refuses `NaN`, which PostgreSQL sorts above every number).
  - `RatingEntry.user_rating` between 0.5 and 10 in half-point steps.
  - `WatchedEntry.runtime_minutes` null or not negative; `WatchedEntry.release_year` null, the "unknown" marker `-1`, or 0 to 3000.
  - `FollowedPerson.scope` in its three choices.
- One migration repairs existing rows before adding the constraints (a `RunPython` step: clamp scores, `NaN` → 0, snap ratings to the nearest valid half step, negative runtime → null, out-of-range year → `-1`, delete rows with an impossible media type or id), because the Docker entrypoint applies migrations at boot and a violating row would otherwise stop the container.
- A refused write stays a server error (an `IntegrityError`, logged): it marks a serializer bug, not bad user input. Bulk imports stay all-or-nothing per request.

## Capabilities

### New Capabilities

### Modified Capabilities
- `input-validation`: adds a requirement that the database itself refuses out-of-range library values, and that the migration adding the rule repairs rows already stored.

## Impact

- `backend/userdata/models.py` (`Meta.constraints` on 10 models), one new migration (repair + `AddConstraint`), tests in `backend/userdata/tests/`.
- No API, serializer or frontend change. The serializers stay the first line (400 with a message); the constraints are the backstop.
- `docs/ARCHITECTURE.md` gets a rationale bullet; CLAUDE.md's "Serializer input bounds" bullet notes the backstop.

## 1. Constraints

- [x] 1.1 `models.py`: `Meta.constraints` on WatchlistEntry, AbandonedEntry, MutedTitle, DismissedRecommendation, WatchedEntry, RatingEntry, UserListItem, TMDBMediaCache (media type, id > 0), the five `vote_average` tables (0–10), RatingEntry (0.5–10 + half step via `Exact(F*2, Floor(F*2))`), WatchedEntry (runtime null or ≥ 0; release year null, -1 or 0–3000), FollowedPerson (person id > 0, scope choices), EpisodeProgress (show id > 0)
- [x] 1.2 Migration 0044: `RunPython(repair, noop)` (NaN scores → 0 first, then clamp; ratings snapped to half steps and clamped, NaN ratings deleted; negative runtime → null; out-of-range year → -1; unknown scope → `all`; impossible media type or id deleted) then every `AddConstraint`; `makemigrations --check --dry-run` clean with `DEBUG=True`

## 2. Tests

- [x] 2.1 Each constraint refuses a raw ORM write (`IntegrityError`), including NaN `vote_average` and a 7.3 rating; boundary values (0, 10, 0.5, null runtime, -1 year) pass
- [x] 2.2 Repair: call the migration's `repair` function against seeded violating rows (NaN, 11, -3 score; 7.3 and 12 rating; -5 runtime; year 5000; bad scope; media type "x") and assert the repaired values and deletions; clean rows untouched
- [x] 2.3 A bulk import whose insert hits a constraint (patched to bypass the serializer) answers 500 and stores none of the chunk

## 3. Docs

- [x] 3.1 `docs/ARCHITECTURE.md` rationale bullet (backstop, why 500, NaN ordering); CLAUDE.md "Serializer input bounds" bullet mentions the constraints and that a new bounded column gets one in `Meta.constraints`; ideas.md 153 status
- [x] 3.2 Run the changed backend tests and `ruff check backend/`

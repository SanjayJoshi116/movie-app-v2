## Why

A followed person's credits are acting plus every crew job, and the cleaned credit keeps no `character`, `job` or department. So the bell can't say *why* a title is there ("as director"), and following an actor for their performances also brings every title they produced or executive-produced (ideas.md 128). Role scopes cut that noise at its source; they are also why "snooze a person" (134) and "group the bell" (135) were dropped.

## What Changes

- Each cached credit keeps its roles: whether the person acts in it (with the character name), and their crew jobs with departments, merged into the one entry per `(id, media_type)` that exists today. The person-credits cache key version moves `v3` → `v4`.
- Bell items and "New from {name}" items carry a short **role** label ("as Tyler Durden", "Director", "Writer, Producer"), shown next to the person's name.
- Each follow gets a **scope**: `all` (default, today's behavior), `acting`, or `directing_writing` (Directing, Writing and Creator credits). Titles outside a follow's scope are left out of that person's notifications, mark-seen recording and "New from" section. Another followed person whose scope matches can still bring the same title.
- The scope is set from the Following page (a picker on each card) and the person page (beside Follow). New follows start at `all`.
- API: follow answers carry `scope`; `PATCH /api/followed-people/<person_id>/` with `{scope}` changes it; follow `POST` and bulk restore accept an optional `scope`.
- Backup: `followed.csv` gains a `scope` column; a blank or unknown value restores as `all`; older backups import as before.

## Capabilities

### New Capabilities
- `follow-scopes`: per-follow role scope and how it filters a person's titles.

### Modified Capabilities
- `notifications`: items carry the person's role on the title; a follow's scope filters its credits (the "work behind the camera counts" requirement now applies under scope `all`).
- `data-backup`: `followed.csv` carries each follow's scope and restores it.

## Impact

- Backend: migration adding `FollowedPerson.scope` (`CharField`, choices, default `all`); `social_views._clean_credit` / `_fetch_person_credits` keep and merge roles; key prefix `person:v4:`; scope filtering in `notifications_views._window_items` (poll and mark-seen) and `followed_people_recommendations`; `followed_people_detail` gains `PATCH`; serializers (`FollowPersonInputSerializer`, `BulkFollowedPersonSerializer`, new scope input); tests incl. `test_tmdb_live` shape check for `character`/`job`/`department`.
- Frontend: `FollowedPersonDTO` + types (`scope`), `NewReleaseNotification.role`, `FollowedPeopleContext.setScope` through its inflight slot, scope picker on `FollowingPage` cards and `PersonPage`, role line in `NotificationBell` and the "New from" cards, `backup.ts` / `csvParse.ts` (`parseFollowScope`).
- e2e mocks: followed-people records gain `scope: "all"`; notification items gain `role`.
- One-time cost: the key bump makes every person's credits cold once; the poll's existing 40-per-poll fetch cap and budget spread the refetch.

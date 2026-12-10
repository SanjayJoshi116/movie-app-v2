## Context

Both detail pages save ratings through `RatingModal.onSave` → `setRating(...)`. Movie credits arrive trimmed by the proxy (`trim_detail`): cast 15 in billing order, crew only Directors. TV detail has `created_by` (id, name, `profile_path`) and `aggregate_credits.cast` (15, by order); no crew. `useFollowedPeople()` starts the provider's lazy fetch on mount, and CLAUDE.md asks that pages not make it eager.

## Goals / Non-Goals

**Goals:** zero new TMDB requests; follow state never guessed; matching scopes.

**Non-Goals:** nudging from the rate page, cards or bulk ratings; remembering "Not now" across visits; suggesting writers or composers (not in the trimmed answer, and widening `trim_detail` for this isn't worth it).

## Decisions

- **Mount on qualifying save only.** The detail component sets `nudgeOpen` after `setRating` resolves with `r >= 9` (and not dismissed). `FollowNudge` is rendered only while `nudgeOpen`, so `useFollowedPeople()` (and its lazy fetch) runs only then. Pages that never see a 9 never load the follow list.
- **`nudgeCandidates(kind, details)`** pure helper: movie → `credits.crew` with `job === "Director"` (first two, distinct ids), TV → `created_by` (first two); then `cast[0]`; dedupe by id keeping the maker role first. Each candidate carries `{ id, name, profilePath, scope }`. Unit-tested without React.
- **Placement:** an inline `Alert`-style card under the action buttons (same area as the Rate button), with a small avatar, name, role and a Follow button per person, plus Not now. Inline rather than a modal: the rating dialog just closed and a second dialog would feel like an interruption.
- **Follow with scope:** `follow(personId, name, profilePath, scope?)` in `FollowedPeopleContext` passes `scope` to `followPerson`, so the inflight, session guard and `changes` bump stay the existing path. Button disabled while the person's follow is in flight (the context's slot already dedupes).
- **Name text** through `personLabel(name, id)`.

## Risks / Trade-offs

- [A show without `created_by` (many reality and anime shows)] → only the lead is offered; no offer if there's no cast either.
- [Order of the proposal's two changes] → this change needs `follow-role-scopes` deployed first (scope on follow `POST`); tasks start with that check.

## Context

Four places remove without asking: unwatch in `MediaCard`, `useTitleActions`, `RecommendationsPage` and `WatchlistPage`, and watchlist removal in the first three. `useToast().showUndo()` exists and "Not interested" uses it. The single add stamps the device's zone and no pin; the bulk endpoints accept `watchedAt`, `watchedTz`, `runtimeMinutes`, `platform`, `addedAt` and `pinnedAt`, and never overwrite an existing row. Their answer holds only counts, while the hooks need the row's id to remove it again.

## Goals / Non-Goals

**Goals:** an undone removal leaves the library as it was.

**Non-Goals:** replacing a confirm with Undo (a question can be answered at any pace, a 6-second button is easy to miss from a keyboard or screen reader); undo for bulk removals; undo for ratings (removing one deletes it at TMDB too, and the bulk endpoint never pushes, so the two would end up out of step).

## Decisions

- **Restore through the bulk endpoints.** They take every stored field the user can lose and are create-only, so an Undo can't overwrite an entry added again meanwhile. Genres, language and year aren't accepted there; the metadata backfill fills them again, as after an import.
- **The bulk answer names a single row.** With one entry sent and added, the response has `id` (from `after_insert`, which already gets the new ids). The alternative, reloading the whole collection after an Undo, can be 20,000 rows. When the answer says the entry was skipped (already back), the hook does a quiet reload to learn the row.
- **`restore(entry)` runs in the title's in-flight slot**, under its own action name, so it queues behind the removal and a later click queues behind it.
- **The message is keyed on the title, not only its text**, so two titles that share a name keep an Undo each.
- **The in-flight queue drops a write whose session ended while it waited** (`SessionEndedError`). An Undo queued behind a slow write would otherwise reach the next account signed in on the same tab; the check is in `createInflight`, since every queued write had the same gap.
- **The entry is taken when the removal runs**, from the hook's ref, and the message shows only after the server accepted the removal.
- **One hook, `useUndoableRemoval`**, holds the messages, the session check (`isCurrentSession`, as in `useMuteTitle`) and the error text, so the four places can't drift.
- **An undone watch leaves the Didn't finish shelf again**, because every watched add does. Nothing special is needed if the title was shelved within the 6 seconds.

## Risks / Trade-offs

- [The message is gone after 6 seconds] → same as "Not interested"; unmarking by accident is usually seen at once.
- [The pin limit was filled meanwhile] → the entry comes back unpinned (`pinsDropped`), and the message says so.
- [Undo starts another recommendations refresh] → `request_refresh` already coalesces.

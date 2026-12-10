## Context

`TVShowDetails` already holds the loaded details (`status`, `last_episode_to_air`, `seasons`), the progress from `useEpisodeProgress` (`progress`, `loading`, `error`), the watched state (`isWatched`) and a `MarkWatchedModal` opened from the watched button. TMDB's `last_episode_to_air` carries `season_number` and `episode_number`; `status` is one of "Returning Series", "Planned", "In Production", "Ended", "Canceled", "Pilot". Our type only declares `runtime`.

## Goals / Non-Goals

**Goals:** catch the finish at the moment and on a later visit; reuse the one Mark as Watched path.

**Non-Goals:** a stored "don't ask again" flag (a new column and backup field for a one-line prompt); auto-marking without the dialog (runtime and platform would be lost, against the Mark as Watched convention); clearing progress on finish (the user may still want the spoiler shield position).

## Decisions

- **Derive, don't trigger.** The offer is `isFinalEpisode(progress, details) && !watched && !dismissed && !progressLoading && !progressError`, rendered inline in the episode-progress block (an antd `Alert` with two buttons), not a modal. A derived condition covers both "just saved" and "opened already finished" with one rule and needs no save-callback plumbing. An inline alert can't stack on top of the save toast or block the page.
  - Alternative: a `Modal.confirm` after the save. Rejected: needs a second path for page open, and a modal right after a toast is noisy.
- **`isFinalEpisode` is a pure helper** in `src/utils/finishShow.ts`: true only for status `Ended`/`Canceled`, a numeric `last_episode_to_air.season_number`/`episode_number`, and exact equality with progress. Specials (season 0) never match a regular final episode, which is fine.
- **Accept** opens the existing `showMarkWatchedModal` state, so the confirm path, holding and error handling stay the ones the watched button uses. On success `watched` turns true and the derived offer disappears.
- **Dismissal** is a `useState` flag in the component. `App.tsx` keys routes on pathname, so a new visit remounts and resets it.

## Risks / Trade-offs

- [TMDB adds an episode to a show already marked Ended] → the progress no longer equals the last episode and the offer goes away; correct.
- [`last_episode_to_air` missing in a malformed answer] → helper returns false; no offer.

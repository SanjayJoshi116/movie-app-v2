## Why

Episode progress and Watched are separate collections, so a finished show sits at "S05E16" forever: it never reaches Watched, Stats or the taste seeds unless the user remembers to mark it separately (ideas.md 131). The TV detail page already has both facts needed to notice the moment: the saved progress and the show's `status` and `last_episode_to_air` from the one appended details request.

## What Changes

- On the TV detail page, when the user saves progress (Next Episode or Edit → Save) that equals the show's last aired episode, the show's TMDB status is **Ended** or **Canceled**, and the show isn't watched, the page offers "You've reached the final episode. Mark <title> as watched?" with **Mark as watched** and **Not now**.
- **Mark as watched** opens the existing `MarkWatchedModal` (series runtime prefilled as today); the progress stays as it is.
- **Not now** dismisses the offer for that page visit only; nothing is stored.
- The same offer shows when the page opens with progress already at the final episode of an ended show that isn't watched, so an older finish is caught too.
- A show still airing ("Returning Series", "In Production", …) never gets the offer.
- The reverse case (watched, progress mid-season) stays with idea 15.

## Capabilities

### New Capabilities
- `finish-show`: offering to mark an ended show watched when its progress reaches the final episode.

### Modified Capabilities
<!-- none -->

## Impact

- Frontend only: `src/components/TVShowDetails.tsx` (offer + reuse of its `MarkWatchedModal` state), `src/types/tmdb.ts` (`last_episode_to_air` gains `season_number`/`episode_number`), a small pure helper `isFinalEpisode()` in `src/utils/` with Jest tests.
- Backend: none. `trim_detail` doesn't touch `last_episode_to_air` or `status`; `test_tmdb_live.py`'s TV detail check gains those two fields.

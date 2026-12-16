## Context

`EpisodeGuide` decides per row with `isHidden(season, number, id)`: the shield is on, the row isn't revealed, and `isEpisodeHidden(season, episode, progress)` says it lies past the tracked episode. That function returns false for season 0, since specials have no place in the progress order. The score tag sits outside the `hidden` branch. `isEpisodeHidden` has no other caller; the bell names episodes by number only.

## Goals / Non-Goals

**Goals:** nothing that hints at a later episode's importance or content while the shield applies.

**Non-Goals:** hiding runtime or air date (weak hints, and the air date is what people look up); the show's own score; a separate setting for specials.

## Decisions

- **Hide all specials, not only later ones.** Comparing a special's air date with the tracked episode's needs the tracked season's episodes loaded as well, and a special that aired mid-run may still spoil. The reveal is one press per row, and the switch shows them all.
- **`isEpisodeHidden` returns true for season 0 when there is progress**, so the rule stays in one function. Its comment changes with it.
- **The score tag renders only when the row isn't hidden**, so it's absent from the page, not covered.

## Risks / Trade-offs

- [A user browsing Specials of a show they follow has to reveal each one] → the switch above the list turns the shield off at once, and it only applies while tracking an unfinished show.

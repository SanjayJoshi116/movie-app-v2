## Why

Poster grids are the app's main surface, and with a keyboard they are a long Tab walk: each card is a link plus two or three buttons, so reaching the tenth title takes some 30 presses, and adding it to the watchlist means finding its small icon. Idea 72 (TV mode) starts from keyboard-driven grids, useful on desktop on their own; the TV layout waits until someone uses the app on a TV.

## What Changes

- In a poster grid, the arrow keys move focus card to card: left and right in reading order, up and down to the card above or below by its position on screen, Home and End to the first and last loaded card. Tab still works as today.
- With a browse or search card focused, `w` adds it to or removes it from the watchlist and `m` marks it watched (through the usual Mark as Watched dialog; never unmarks, since that deletes the watch's details), exactly as the card's own buttons do, with the same messages.
- `?` opens a short list of these keys (and the rate page's own keys), closed with Escape.
- Keys never fire while typing in a field or inside a dialog, drawer or menu, and the single-letter keys work only while a card has focus.
- Not in this change: a TV layout (large type, focus visible from across a room), `w`/`m` on library cards (their actions differ per page), Home's horizontal strips.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `accessibility`: added: arrow keys move through poster grids; card keys on a focused browse card; a key list on `?`.

## Impact

- Frontend: a `useGridKeys` hook (or `KeyboardGrid` wrapper) on the grids of Movies, TV, Anime, Search (all three tabs), company/keyword pages, People, the library pages (`MediaGrid`) and detail-page grids (`MediaCardGrid`); `data-card-action` markers on `MediaCard`'s watchlist and watched buttons; a `KeyboardHelp` dialog in the shell.
- No backend or API change.
- Tests: Jest for the movement rules and keys; one e2e spec on the desktop project.

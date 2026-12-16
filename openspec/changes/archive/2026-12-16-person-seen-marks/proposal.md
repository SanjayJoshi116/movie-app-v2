## Why

A collection page shows which parts a user has seen; a person page shows a long list of credits with no sign of it. "How many of this director's films have I seen?" can't be answered without opening each one (ideas.md 8; the collection half shipped as `collection-pages`).

## What Changes

- Credit cards in the Movies, TV Shows and Crew tabs show "Seen" on titles in the user's watched history.
- The Movies tab says "N of M seen", counting released films.
- The Crew tab says "Directed: N of M films seen" when the person has directed films.
- TV gets marks but no count: talk shows and one-off guest spots make "3 of 41 seen" meaningless.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `person-credits`: credits are marked as seen, with a count for films acted in and films directed.

## Impact

- `PersonPage.tsx`, `src/utils/personCredits.ts`. No request and no backend change: the page holds every credit and the watched history is already loaded.

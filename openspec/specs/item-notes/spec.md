# item-notes Specification

## Purpose

Lets a user keep one short line of their own on a watchlist entry or a list item, such as who recommended it or why it's there.

## Requirements

### Requirement: A watchlist entry or list item can carry a note
Each watchlist entry and each list item SHALL be able to hold one optional note of at most 200 characters, counted as the server counts them. A blank note SHALL be stored as no note. A longer note SHALL be refused with a message, never cut silently. Only the entry's owner SHALL be able to read or change it.

#### Scenario: Add a note
- **WHEN** the user saves "watch with dad" as the note of a watchlist title
- **THEN** the note is kept and shows on that title's card on every device

#### Scenario: Too long
- **WHEN** the user tries to save a 201-character note
- **THEN** it is refused with a message, and the old note stays

#### Scenario: Clear a note
- **WHEN** the user empties a title's note and saves
- **THEN** the title has no note

### Requirement: Notes are shown and edited on the cards
On the Watchlist and on a list's page, a title with a note SHALL show it on its card, shortened to fit with the whole note available to assistive technology. Each card SHALL offer an icon button naming the title to add or edit its note, opening a dialog that can't be closed while its save is in flight. A failed save SHALL keep the dialog open with what was typed.

#### Scenario: Edit from the card
- **WHEN** the user opens the note button on "Dune" on a list's page, types "the 2021 one" and saves
- **THEN** the card shows "the 2021 one"

#### Scenario: Save fails
- **WHEN** the note save fails
- **THEN** an error is shown and the dialog stays open with the typed note

### Requirement: Text filters match notes
The Watchlist's and a list page's text filter SHALL match a title whose note contains the search text, as they match its title.

#### Scenario: Search by note
- **WHEN** the user types "dad" into the Watchlist search and one title's note is "watch with dad"
- **THEN** that title is shown

### Requirement: Notes go where the title is copied
Duplicating a list SHALL copy each item's note. Merging lists SHALL copy each added item's note, and a title the target already holds SHALL keep its own note (none included). Saving a filtered Watchlist view as a list SHALL NOT copy watchlist notes. Removing a watchlist entry without asking SHALL offer Undo that brings back its note. Marking a watchlist title watched SHALL leave the entry and its note as they are.

#### Scenario: Duplicate
- **WHEN** the user duplicates a list in which "Alien" has the note "first one only"
- **THEN** "Alien" in the copy has the same note

#### Scenario: Merge with both notes
- **WHEN** both lists hold "Alien", with notes "A" in the target and "B" in the source, and the user merges them
- **THEN** "Alien" in the target keeps "A"

#### Scenario: Undo a removal
- **WHEN** the user removes a watchlist title with a note and picks Undo
- **THEN** the title is back with its note

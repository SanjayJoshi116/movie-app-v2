## ADDED Requirements

### Requirement: Arrow keys move through poster grids
In every poster grid (browse, search, company and keyword pages, People, the library pages and the grids on detail, person and collection pages), when focus is on a card or one of its buttons, the arrow keys SHALL move focus to a neighboring card's link: Left and Right to the previous and next card in reading order, Up and Down to the card in the row above or below that is closest horizontally, Home and End to the first and last card loaded. At an edge the key SHALL do nothing. A moved-to card SHALL be scrolled into view (smoothly unless the user asked for reduced motion). Tab and Shift+Tab SHALL keep their current order. The keys SHALL do nothing while focus is in a text field or inside a dialog, drawer or menu, or with Ctrl, Alt or Meta held.

#### Scenario: Down to the next row
- **WHEN** focus is on the second card of a row and the user presses Down
- **THEN** focus moves to the card below it in the next row

#### Scenario: Last card of a row
- **WHEN** focus is on the last card of a row and the user presses Right
- **THEN** focus moves to the first card of the next row

#### Scenario: Typing in the search box
- **WHEN** focus is in the search field and the user presses Down
- **THEN** focus stays in the field and the grid is unaffected

### Requirement: Card keys act on the focused browse card
When focus is on a browse or search poster card (or one of its buttons), `w` SHALL do what the card's watchlist button does and `m` SHALL do what its watched button does when that button marks (opening the Mark as Watched dialog), and both SHALL report the same messages. `m` SHALL do nothing on a title already watched: unmarking deletes the watch's date, zone, runtime and platform, so it stays a click. The keys SHALL do nothing when no such card has focus, while typing, inside a dialog, drawer or menu, or with a modifier key held.

#### Scenario: Add to watchlist by key
- **WHEN** a browse card for a title not on the watchlist has focus and the user presses `w`
- **THEN** the title is added to the watchlist with the usual message, and focus stays on the card

#### Scenario: Mark watched by key
- **WHEN** a browse card for an unwatched title has focus and the user presses `m`
- **THEN** the Mark as Watched dialog opens for that title

#### Scenario: m never unmarks
- **WHEN** a browse card for a watched title has focus and the user presses `m`
- **THEN** nothing happens and the title stays watched

#### Scenario: No card focused
- **WHEN** focus is on the page body and the user presses `w`
- **THEN** nothing happens

### Requirement: The key list is one keypress away
Pressing `?` outside a text field, dialog, drawer or menu SHALL open a dialog listing the grid keys and the rate page's keys. Escape or its close button SHALL close it and return focus where it was.

#### Scenario: Open and close
- **WHEN** a card has focus and the user presses `?`, then Escape
- **THEN** the key list opens, then closes with focus back on the card

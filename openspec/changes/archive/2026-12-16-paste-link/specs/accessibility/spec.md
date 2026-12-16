## ADDED Requirements

### Requirement: A key moves to the search box
Pressing `/` outside a text field, dialog, popover, drawer or menu SHALL move focus to the sidebar's search box, select the text in it, and SHALL NOT type the character. With Ctrl, Alt or Meta held, or when the search box isn't shown (a phone, the collapsed sidebar), the key SHALL be left to the browser.

#### Scenario: From a page
- **WHEN** a user on Movies at desktop width presses `/`
- **THEN** the sidebar's search box has focus and its text has no `/` added

#### Scenario: While typing
- **WHEN** the user types `/` in a filter, a review or the search box itself
- **THEN** the character is typed and focus doesn't move

#### Scenario: Search box not shown
- **WHEN** the search box is hidden and the user presses `/`
- **THEN** focus doesn't move

## MODIFIED Requirements

### Requirement: The key list is one keypress away
Pressing `?` outside a text field, dialog, drawer or menu SHALL open a dialog listing the grid keys, the rate page's keys and the keys that work anywhere. Escape or its close button SHALL close it and return focus where it was.

#### Scenario: Open and close
- **WHEN** a card has focus and the user presses `?`, then Escape
- **THEN** the key list opens, then closes with focus back on the card

#### Scenario: Keys that work anywhere
- **WHEN** the user opens the list
- **THEN** it names `/` for search and `?` for the list itself

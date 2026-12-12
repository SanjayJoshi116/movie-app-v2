## ADDED Requirements

### Requirement: State stays visible in Windows contrast themes
When the operating system forces its own colors (a Windows contrast theme), every control whose state the app shows SHALL still show that state: the picked stars of a rating, the selected navigation entry, the active tab, a switch's on or off position, the chosen option of a radio group or segmented control, the selected category of a browse page, and the filled part of a progress or password-strength bar. Poster cards and dialogs SHALL keep a visible edge. Keyboard focus SHALL stay visible. Outside forced colors, nothing SHALL change.

#### Scenario: Rating dialog
- **WHEN** a user in a contrast theme picks 7 in the rating dialog
- **THEN** the first seven stars are visibly marked and the other three are not

#### Scenario: Navigation and tabs
- **WHEN** a user in a contrast theme is on the Watchlist with the sidebar shown, and opens a page with tabs
- **THEN** the Watchlist entry is marked as selected, and the active tab is marked

#### Scenario: Switches and choices
- **WHEN** a user in a contrast theme opens the filter drawer and the Mark as Watched dialog
- **THEN** each switch shows whether it is on, and the chosen option of each choice group is marked

#### Scenario: Cards keep their edges
- **WHEN** a user in a contrast theme browses a poster grid
- **THEN** each card has a visible border separating it from the page and its neighbors

#### Scenario: No change otherwise
- **WHEN** the system does not force colors
- **THEN** the pages look as they did before this change in both themes

## ADDED Requirements

### Requirement: A page's error screen offers a way back and a report
When a page fails to render, its error screen SHALL offer, besides refreshing: going back to the previous page of the app (or to a fixed page of the app when there is none, never leaving the app), and copying a short report. The report SHALL contain the app's version, the page's route pattern with every address value replaced by its parameter name, the error's name and its message, and the time. It SHALL NOT contain the address's query string or hash, any value from the address (ids, tokens, search terms), or anything after a `?` in the error message. When copying is not possible, the report SHALL be shown as selectable text instead. The rest of the app SHALL stay usable around the error screen.

#### Scenario: Go back
- **WHEN** a page reached from the Watchlist fails to render and the user presses Go back
- **THEN** the Watchlist opens

#### Scenario: Opened directly
- **WHEN** a page opened in a new tab fails to render and the user presses Go back
- **THEN** a fixed page of the app opens, not the previous site

#### Scenario: Copy details on a mailed link
- **WHEN** the password-reset page, opened from its mailed link, fails to render and the user presses Copy details
- **THEN** the copied text names the reset route by its pattern and contains neither the link's token nor its user id

#### Scenario: Clipboard unavailable
- **WHEN** the browser refuses clipboard access and the user presses Copy details
- **THEN** the report is shown on the error screen as selectable text

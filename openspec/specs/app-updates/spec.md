# app-updates Specification

## Purpose

Defines how a browser tab that was opened before a deploy keeps working: it moves to the new version on its own when its page code is gone, and it tells the user when a newer version is available.

## Requirements

### Requirement: A tab whose page code is gone reloads once
When a page's code fails to load because the tab runs an older version than the server now has, the tab SHALL reload once to the same address. If the page's code fails to load again within a minute of that reload, the tab SHALL NOT reload again and SHALL show the page's error state instead. A failure that isn't a missing page code (an error while the page renders) SHALL NOT reload the tab.

#### Scenario: Navigating after a deploy
- **WHEN** a tab opened before a deploy navigates to a page whose code the server no longer has
- **THEN** the tab reloads once at that page's address and shows the page on the new version

#### Scenario: Server still failing
- **WHEN** the page's code fails to load again right after the automatic reload
- **THEN** the page shows its error state with a reload action and the tab does not reload by itself again

#### Scenario: Render error
- **WHEN** a page's code loads but the page throws while rendering
- **THEN** the page shows its error state and the tab is not reloaded

### Requirement: A tab tells the user about a new version
A tab SHALL check whether the server serves a newer version of the app when it returns to the foreground, at most once every 10 minutes and not before it has been open 10 minutes. When the served version differs from the one the tab runs, the tab SHALL show a non-blocking notice with a Reload action and a way to dismiss it. Dismissing SHALL hide the notice until a version different again is found. A failed check SHALL show nothing. The check SHALL NOT run while the tab is hidden and SHALL make no more than one request per check.

#### Scenario: New version served
- **WHEN** a tab open for more than 10 minutes comes back to the foreground and the server now serves a different version
- **THEN** a notice says a new version is available, and Reload loads it at the same address

#### Scenario: Same version
- **WHEN** the check finds the version the tab already runs
- **THEN** nothing is shown

#### Scenario: Dismissed
- **WHEN** the user dismisses the notice and the tab is checked again with the same newer version served
- **THEN** the notice stays hidden

#### Scenario: Check fails
- **WHEN** the check's request fails or the answer isn't the app's page
- **THEN** nothing is shown and the next check runs on the usual schedule

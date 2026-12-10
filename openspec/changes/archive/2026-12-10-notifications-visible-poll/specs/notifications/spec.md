## ADDED Requirements

### Requirement: Hidden tabs don't poll for notifications
An authenticated tab SHALL poll for notifications on its interval only while the page is visible. While the page is hidden, no interval poll and no follow-change refresh SHALL be sent. When the page becomes visible again after missing at least one poll or refresh, it SHALL poll once immediately and then resume the interval from that poll. A tab that is visible when it signs in SHALL poll at once as before. Signing out while hidden SHALL clear the bell as before.

#### Scenario: Tab in the background
- **WHEN** a signed-in tab stays hidden for 10 minutes
- **THEN** it sends no notifications request during that time

#### Scenario: Back to the tab
- **WHEN** a tab that was hidden past its poll time becomes visible
- **THEN** it sends one notifications request right away and the next one 3 minutes later

#### Scenario: Quick tab switch
- **WHEN** a tab is hidden and shown again before its next poll falls due and no follow changed meanwhile
- **THEN** it sends no extra request and keeps its existing schedule

#### Scenario: Follow changed while hidden
- **WHEN** the user follows someone in a tab that then becomes hidden before the follow-change refresh runs
- **THEN** the refresh is sent when the tab becomes visible again, as one request

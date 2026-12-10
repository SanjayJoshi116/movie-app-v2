## ADDED Requirements

### Requirement: Clearing the library clears muted titles
Clearing the whole library SHALL remove every muted title in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name muted titles, and the app SHALL show the emptied muted list at once.

#### Scenario: Clear with mutes
- **WHEN** the user clears the library while 4 titles are muted
- **THEN** no titles are muted afterwards and the summary counts 4 muted titles removed

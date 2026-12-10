## ADDED Requirements

### Requirement: Clearing the library clears dismissed recommendations
Clearing the whole library SHALL remove every dismissed recommendation in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name titles hidden from For You, and the app SHALL show the emptied hidden list at once.

#### Scenario: Clear with dismissals
- **WHEN** the user clears the library while 4 titles are dismissed
- **THEN** no titles are dismissed afterwards and the summary counts 4 titles hidden from For You removed

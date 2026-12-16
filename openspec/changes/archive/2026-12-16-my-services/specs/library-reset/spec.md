## ADDED Requirements

### Requirement: Clearing the library clears the user's services
Clearing the whole library SHALL remove the user's services in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name them, and the app SHALL show the emptied list at once.

#### Scenario: Clear with services
- **WHEN** a user with 3 services clears their library
- **THEN** no services are saved afterwards and the summary counts 3 services removed

## ADDED Requirements

### Requirement: Clearing the library clears the Didn't finish shelf
Clearing the whole library SHALL remove every shelf title in the same transaction as the other collections, the Danger Zone's description SHALL name the shelf, and the app SHALL show the emptied shelf at once.

#### Scenario: Clear with a shelf
- **WHEN** the user clears the library while 3 titles are on the shelf
- **THEN** the shelf is empty and its page shows the empty state without a reload

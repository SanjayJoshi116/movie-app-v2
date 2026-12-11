## ADDED Requirements

### Requirement: The backup carries followed studios
Export All SHALL include the user's followed studios (company id, name, logo path, follow time), and restoring a backup SHALL restore them after followed people, through the backup comparison like every other section. Rows with an invalid company id SHALL be dropped for that row only, and a backup without the file SHALL restore as before.

#### Scenario: Round trip
- **WHEN** a user who follows two studios exports a backup and restores it into an empty account
- **THEN** the account follows the same two studios

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** the restore succeeds and follows no studios

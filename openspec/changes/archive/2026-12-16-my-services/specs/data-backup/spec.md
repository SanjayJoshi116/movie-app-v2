## ADDED Requirements

### Requirement: The backup carries the user's services
Export All SHALL include the user's services (provider id, name, logo path, time added), and restoring a backup SHALL add the ones missing from the account, through the backup comparison like every other section. Rows with an invalid provider id SHALL be dropped for that row only, and a backup without the file SHALL restore as before.

#### Scenario: Round trip
- **WHEN** a user with two services exports a backup and restores it into an empty account
- **THEN** the account has the same two services

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** the restore succeeds and changes no services

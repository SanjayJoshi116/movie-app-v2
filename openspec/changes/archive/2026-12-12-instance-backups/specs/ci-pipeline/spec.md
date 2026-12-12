## ADDED Requirements

### Requirement: CI restores a backup on the running stack
On the compose stack it starts, CI SHALL seed an account's library, take a backup with the backup service, empty the database, restore that backup, and fail unless the backend becomes healthy again and the account signs in with the same library counts.

#### Scenario: Backup format breaks
- **WHEN** a pull request changes the backup script so its dump can't be restored
- **THEN** the CI run fails at the restore drill

#### Scenario: Restore works
- **WHEN** the drill restores the backup it just took
- **THEN** the seeded account's counts match and the step passes

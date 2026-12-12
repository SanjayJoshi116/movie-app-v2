## ADDED Requirements

### Requirement: The stack backs up its database and uploads
The compose stack SHALL include a backup service that, on a configurable interval, writes a dump of the whole database and an archive of the uploaded files into a backup volume, and keeps a configurable number of the newest backups, removing older ones only after a new backup has completed. The service SHALL receive only the database's own secret, SHALL read the uploads without being able to change them, and SHALL run from the same pinned image as the database. A failed backup SHALL be reported in the service's log and SHALL NOT remove an older backup. An operator SHALL be able to take a backup on demand with one command.

#### Scenario: Daily backup
- **WHEN** the stack has run for a day with the default settings
- **THEN** the backup volume holds a database dump and an uploads archive with that day's timestamp

#### Scenario: Retention
- **WHEN** an eighth backup completes with the default retention of 7
- **THEN** the oldest backup is removed and seven remain

#### Scenario: Database unreachable
- **WHEN** a backup runs while the database is down
- **THEN** the log says the backup failed and every existing backup is kept

### Requirement: A backup restores the instance
An operator SHALL be able to restore a chosen backup with one documented command that replaces the database's contents and the uploads with the backup's, while the backend is stopped. After the backend starts again, every account SHALL sign in with the data it had when the backup was taken.

#### Scenario: Restore after data loss
- **WHEN** an operator restores yesterday's backup into an emptied database and starts the backend
- **THEN** the accounts, libraries and profile photos from that backup are back

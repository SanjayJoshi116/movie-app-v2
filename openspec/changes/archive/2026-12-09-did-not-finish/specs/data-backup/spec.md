## ADDED Requirements

### Requirement: The backup carries the Didn't finish shelf
A backup SHALL include `didnt_finish.csv` with each shelf title's id, type, title, score, poster and the time it was added. Restoring a backup SHALL add the shelf's titles create-only, keeping their times, after the watched history is restored, so titles watched in the backup are skipped. Backups without the file SHALL restore as before. A bad value in a shelf row SHALL be dropped for that row only, by the same rules as the watchlist file.

#### Scenario: Round trip
- **WHEN** an account with 6 shelf titles is backed up and restored into an empty account
- **THEN** the same 6 titles are on the shelf with the same times

#### Scenario: Older backup
- **WHEN** a backup without `didnt_finish.csv` is restored
- **THEN** the restore succeeds and the shelf is unchanged

## ADDED Requirements

### Requirement: Backup follows keep their scope
The backup's `followed.csv` SHALL carry each follow's scope in a `scope` column. Restoring SHALL give each newly added follow that scope; a blank or unknown value SHALL restore as `all` for that row only. Backups without the column SHALL import as before, every follow at `all`. A restore SHALL NOT change the scope of a follow that already exists.

#### Scenario: Round trip
- **WHEN** a backup with one follow at `acting` is restored into an empty account
- **THEN** that follow's scope is `acting`

#### Scenario: Older backup
- **WHEN** a backup without a `scope` column is restored
- **THEN** every restored follow's scope is `all`

#### Scenario: Unknown value
- **WHEN** a row's scope reads "producing"
- **THEN** that follow is restored at `all` and the other rows keep theirs

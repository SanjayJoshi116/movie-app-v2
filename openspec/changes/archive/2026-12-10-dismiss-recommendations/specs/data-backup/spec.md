## ADDED Requirements

### Requirement: The backup carries dismissed recommendations
"Export All" SHALL include the user's dismissed recommendations (id, type, title, dismissed time) in a `dismissed.csv` file. Restoring SHALL add the dismissals the account doesn't have yet and keep existing ones, within the 5,000-title limit, reporting what was skipped or over the limit like other collections. A row with a bad id or type SHALL be dropped for that row only. Backups without the file SHALL import as before.

#### Scenario: Round trip
- **WHEN** a user with 3 dismissed titles exports a backup and a new account imports it
- **THEN** the new account has the same 3 titles dismissed

#### Scenario: Older backup
- **WHEN** a backup without `dismissed.csv` is restored
- **THEN** the import succeeds and no titles are dismissed

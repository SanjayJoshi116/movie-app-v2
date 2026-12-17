## ADDED Requirements

### Requirement: Notes are in the backup and the exports
The backup's watchlist file and each list's file SHALL carry each entry's note in a `note` column, and so SHALL the Watchlist's and a list's own CSV exports, through the same formula guard as the other text columns. Importing such a file SHALL set the note only on entries the import creates, never changing an existing entry's note. A file without the column SHALL import as before. A note over 200 characters in a file SHALL be dropped for that row only, keeping the row.

#### Scenario: Round trip
- **WHEN** a user whose watchlist title "Dune" has the note "IMAX if possible" exports a backup and a new account restores it
- **THEN** "Dune" is on the new account's watchlist with that note

#### Scenario: Existing entry keeps its note
- **WHEN** a restore brings "Dune" with the note "old" to an account whose watchlist already has "Dune" with the note "new"
- **THEN** the note stays "new"

#### Scenario: Formula-like note
- **WHEN** a note starts with "="
- **THEN** the exported cell is guarded and the note restores unchanged

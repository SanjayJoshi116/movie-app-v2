## ADDED Requirements

### Requirement: Watchlist pins survive export and restore
The Watchlist CSV export and the backup's `watchlist.csv` SHALL carry each entry's pin time in a `pinned_at` column (blank when not pinned). Importing either SHALL restore the pin time of each newly added entry. A pin time that is not a real moment or lies in the future SHALL be dropped for that row only. Files without the column SHALL import as before, unpinned. A restore SHALL NOT pin past the 50-pin limit: once it is reached, further rows are added unpinned, and the import summary SHALL say how many pins were not restored. A restore SHALL NOT change the pin of an entry that already exists.

#### Scenario: Round trip
- **WHEN** a watchlist with 4 pinned titles is exported and restored into an empty account
- **THEN** the same 4 titles are pinned, in the same pin order

#### Scenario: Older backup
- **WHEN** a backup without a `pinned_at` column is restored
- **THEN** every watchlist title is added unpinned

#### Scenario: Pin limit during restore
- **WHEN** the account has 48 pins and a restore brings 5 new pinned titles
- **THEN** 2 arrive pinned, 3 arrive unpinned, and the summary says 3 pins weren't restored

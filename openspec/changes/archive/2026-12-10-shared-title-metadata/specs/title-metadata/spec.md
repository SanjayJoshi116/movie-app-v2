## ADDED Requirements

### Requirement: One TMDB fetch per title serves metadata and title details
The system SHALL fetch a title's details from TMDB at most once to fill both a watched entry's genres, original language and release year and the title's shared details (genres, top cast). When fresh shared details that include language and year exist for a title, filling a watched entry's metadata SHALL copy them without a TMDB request and without using the daily budget; the copied entry SHALL be treated as checked when those details were fetched. When filling a watched entry's metadata does fetch from TMDB, the same answer SHALL also be stored as the title's shared details. A shared not-found answer SHALL settle the watched entry exactly as a not-found answer to its own fetch does. Within one recommendation refresh, a watched title SHALL NOT be fetched twice.

#### Scenario: Recommendations fetched the title first
- **WHEN** a recommendation refresh has fetched details for an imported watched title and the user then opens Stats
- **THEN** the title's genres, language and year are filled from those details with no TMDB request and no budget used

#### Scenario: Stats fetched the title first
- **WHEN** Stats' backfill has fetched an imported watched title and a recommendation refresh runs within the freshness window
- **THEN** the refresh uses the stored details and makes no TMDB request for that title

#### Scenario: One refresh, new import
- **WHEN** a refresh runs for a user who just imported 50 watched titles nobody has fetched
- **THEN** at most 50 title requests are made and at most 50 are taken from the daily budget

#### Scenario: Title missing from TMDB
- **WHEN** the shared details record TMDB answering that a watched title doesn't exist
- **THEN** filling that entry settles it with unknown language and year, and it is not fetched again

#### Scenario: Shared details from before this change
- **WHEN** a title's shared details are fresh but were stored before language and year were kept
- **THEN** the watched entry's metadata is fetched from TMDB as before, and the shared details are updated with language and year

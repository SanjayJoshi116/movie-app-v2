## MODIFIED Requirements

### Requirement: Watched and rated movies export for Letterboxd
The Watched page SHALL offer a Letterboxd export: a CSV whose header is `tmdbID,Title,Year,WatchedDate,Rating10,Review,Rewatch`, with one row per viewing of a watched movie and one row per rated movie that is not watched, and no TV series. `WatchedDate` SHALL be the viewing's day in its logged time zone as `yyyy-mm-dd` (the device's zone when none was logged), empty for a rated-only movie. `Rating10` SHALL be the user's score rounded to the nearest whole number from 1 to 10 (halves round up), empty when unrated. `Review` SHALL be the rating's review, empty when none. A movie with several viewings SHALL have its score and review on the earliest one only, and `Rewatch` SHALL be `true` on every later one, else empty. `Year` SHALL be the stored release year when known, else empty. Cells SHALL be written as they are, without the spreadsheet formula escape of the other exports, so Letterboxd stores a review exactly as written, and the file SHALL carry no byte order mark. If the rewatches can't be read, nothing SHALL be exported and the user SHALL be told.

#### Scenario: Watched and rated movie
- **WHEN** the user watched "Fight Club" (TMDB 550, 1999) on 2026-03-14 in `Asia/Kolkata` and rated it 8.5 with a review
- **THEN** its row is `550,Fight Club,1999,2026-03-14,9,<review>,`

#### Scenario: Watch logged near midnight in another zone
- **WHEN** a watch was logged at 2026-03-14T23:30 in `America/New_York` (2026-03-15 in UTC)
- **THEN** its `WatchedDate` is `2026-03-14`

#### Scenario: Rated but not watched
- **WHEN** the user rated a movie 6 that isn't in their watched history
- **THEN** the file has a row for it with an empty `WatchedDate` and `Rating10` 6

#### Scenario: Series left out
- **WHEN** the watched history holds a TV series
- **THEN** the Letterboxd file has no row for it

#### Scenario: No movies
- **WHEN** the user has no watched or rated movies
- **THEN** the Letterboxd entry is disabled

## ADDED Requirements

### Requirement: The backup keeps rewatches
"Export All" SHALL include every rewatch (title id and type, watched time, time zone, runtime, platform) in its own file. Restoring SHALL add each rewatch whose title is watched in the account once the watched history is restored, skip and count the others, and SHALL NOT add a rewatch the account already has at the same time, so restoring twice changes nothing. A backup without that file SHALL restore as before, and the backup's comparison with the account SHALL count rewatches like the other parts.

#### Scenario: Round trip
- **WHEN** a user with a film watched once and rewatched twice exports a backup and a new account restores it
- **THEN** the new account shows the film watched three times, on the same days

#### Scenario: Restore twice
- **WHEN** the same backup is restored a second time
- **THEN** no rewatch is added again

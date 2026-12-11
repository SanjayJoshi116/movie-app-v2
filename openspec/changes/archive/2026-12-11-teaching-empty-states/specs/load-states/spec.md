## ADDED Requirements

### Requirement: Empty library pages offer ways to start
When the user's Watched, Watchlist, Lists or Stats page has loaded and holds nothing, the empty state SHALL offer actions that fill it, not only a description:
- Watched: browse movies, import watched history from a CSV file, and import from TMDB when the account is connected to TMDB.
- Watchlist: browse popular titles, import from TMDB when connected, and restore a backup.
- Lists: create a list and import a list from a CSV file.
- Stats: rate titles on the welcome page, import watched history from a CSV file, and browse movies.
An import offered here SHALL open the same import dialog as Edit Profile, on the same page. The TMDB import SHALL be offered only after the connection status has been read as connected; while it is unknown or could not be read, the action SHALL be absent. The empty state SHALL never be shown while the page is loading or after a load failure.

#### Scenario: New account opens Watched
- **WHEN** a user with no watched titles and no TMDB connection opens the Watched page
- **THEN** the empty state offers Browse movies and Import from CSV, and no TMDB import

#### Scenario: Connected account opens Watchlist
- **WHEN** a user connected to TMDB with an empty watchlist opens the Watchlist page
- **THEN** the empty state offers Import from TMDB, which opens the TMDB import dialog on the Watchlist page

#### Scenario: Import from the empty state
- **WHEN** the user imports a CSV from the Watched empty state and the import finishes
- **THEN** the imported titles are listed on the Watched page

#### Scenario: Status check fails
- **WHEN** the TMDB connection status request fails
- **THEN** the empty state shows its other actions and no TMDB import

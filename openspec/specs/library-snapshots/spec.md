# library-snapshots Specification

## Purpose

Keeps the title, poster and TMDB score stored with a user's library rows close to TMDB's current values, using data the app has already loaded.

## Requirements

### Requirement: Opening a library title updates its stored copy
When a movie or TV detail page finishes loading a title that the user has on their watchlist, in their watched history, in any of their lists or among their ratings, the system SHALL compare the loaded title, poster and score with every stored copy of that title, and when any copy is out of date it SHALL update the stored copies in a single request.

#### Scenario: Score stored as 0 before release
- **WHEN** a watchlist entry was stored with score 0 and the detail page now loads the title with score 7.4
- **THEN** the watchlist entry's stored score becomes 7.4
- **AND** the Watchlist page's "TMDB Rating ↓" sort uses 7.4

#### Scenario: Poster added after the title was stored
- **WHEN** a watched entry and a list item for the same title were stored without a poster and the detail page loads a poster path
- **THEN** both stored rows get that poster path

#### Scenario: Title already up to date
- **WHEN** every stored copy already matches the loaded values
- **THEN** no update request is sent

#### Scenario: Title not in the library
- **WHEN** the opened title is in none of the user's collections
- **THEN** no update request is sent

### Requirement: Missing values never erase stored ones
The update SHALL NOT replace a stored poster with a missing one, nor a stored title with a blank one. A stored score SHALL change only when the stored score is 0 and the loaded one is above 0, or when the two differ by at least 0.1.

#### Scenario: TMDB answer without a poster
- **WHEN** a stored row has a poster and the loaded title has none
- **THEN** the stored poster is kept

#### Scenario: Small score change
- **WHEN** the stored score is 7.31 and the loaded score is 7.36
- **THEN** no update is sent for the score

### Requirement: A snapshot update touches only the requesting user's rows for that title
The update endpoint SHALL change only rows owned by the signed-in user whose media id and media type match the request. It SHALL NOT create rows, SHALL NOT change any other field (timestamps, runtime, platform, rating, review), and SHALL NOT start a recommendations refresh. Ratings store only a title, so only a rating's title SHALL be updated.

#### Scenario: Another user's rows
- **WHEN** two users have the same title on their watchlists and one of them opens it
- **THEN** only that user's row changes

#### Scenario: Timestamps kept
- **WHEN** a watched entry's poster is updated
- **THEN** its watched time and zone are unchanged and the Watched page keeps its order

#### Scenario: Bad input
- **WHEN** the request carries an invalid media type, an id out of range, a non-finite or out-of-range score, or a poster path longer than 500 characters
- **THEN** the server answers 400 and changes nothing

### Requirement: Open library pages show the updated values without a reload
After a successful update the app SHALL show the new title, poster and score on every library page that holds the title, without reloading the collection. A failed update SHALL show nothing to the user and leave the displayed values unchanged.

#### Scenario: Returning to the Watchlist
- **WHEN** the user opens a watchlist title whose poster was missing and goes back
- **THEN** the Watchlist card shows the poster

#### Scenario: Update fails
- **WHEN** the update request fails
- **THEN** no error toast is shown and the detail page works as before

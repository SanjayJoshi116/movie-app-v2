## ADDED Requirements

### Requirement: A user can read the facts of their watchlist
The system SHALL give a signed-in user the facts of their own watchlist's unwatched titles for a named region: the length of a movie or of one episode of a show, the genres, and the streaming and free services there. One request SHALL consider at most 500 titles, pinned and newest first, look up at most 20 that aren't saved, answer within a fixed time, and say how many titles have no facts yet. An invalid region SHALL be refused.

#### Scenario: Partly saved
- **WHEN** 50 titles are on the watchlist and 10 have saved facts
- **THEN** one request answers with those 10 and up to 20 more, and says how many are left

#### Scenario: TMDB unreachable
- **WHEN** TMDB doesn't answer
- **THEN** the saved facts are returned in time, and the rest are counted as not checked

#### Scenario: Other users
- **WHEN** a user requests facts
- **THEN** only titles on that user's own watchlist are in the answer

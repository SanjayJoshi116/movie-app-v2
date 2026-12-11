## ADDED Requirements

### Requirement: The backend worker count is configurable per deploy
The backend container SHALL run the number of server worker processes given by `WEB_WORKERS`, defaulting to 3 when it is unset or blank. A value that is not a whole number from 1 to 8 SHALL stop the container at startup with a message naming `WEB_WORKERS`. The threads per worker and the request timeout SHALL stay fixed whatever the worker count, so every endpoint's time budget and every TMDB connection pool keep their sizes.

#### Scenario: Default
- **WHEN** a deploy sets no `WEB_WORKERS`
- **THEN** the backend runs 3 workers, as before

#### Scenario: Small host
- **WHEN** a deploy sets `WEB_WORKERS=1`
- **THEN** the backend runs one worker with the same threads and timeout, and every feature works as before

#### Scenario: Bad value
- **WHEN** a deploy sets `WEB_WORKERS=0` or `WEB_WORKERS=three`
- **THEN** the backend container stops at startup with a message naming `WEB_WORKERS` and the accepted range

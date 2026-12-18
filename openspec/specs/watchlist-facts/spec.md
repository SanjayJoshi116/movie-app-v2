# watchlist-facts Specification

## Purpose

Defines what the app knows about the titles on a user's watchlist (release days, length, genres, services) and how it learns it without slowing pages or overusing TMDB.

## Requirements

### Requirement: Watchlist facts come from one lookup per title
The system SHALL learn a title's release days, runtime, genres and streaming services per region from a single TMDB request, and SHALL save the result for every user for a fixed time. A failed lookup SHALL NOT be saved, and a title TMDB doesn't know SHALL be saved as having no facts. When TMDB can't be reached, saved facts up to 7 days old SHALL still be used. Missing or malformed parts of an answer SHALL count as unknown, never as zero or as a date.

#### Scenario: Two users, one title
- **WHEN** two users have the same movie on their watchlist and one's facts were fetched an hour ago
- **THEN** the other user's request uses them without calling TMDB

#### Scenario: Other region
- **WHEN** a movie's facts were fetched for a user in the US and a user in Germany needs them
- **THEN** the German dates and services come from the same saved facts

#### Scenario: TMDB fails
- **WHEN** a lookup fails and no earlier facts are saved
- **THEN** nothing is saved, and the next request tries again

### Requirement: A movie's digital release is its first one
A movie's digital release day in a region SHALL be the earliest digital release date TMDB lists there. It SHALL be ignored when it is more than two years after the movie's first release anywhere. The first release SHALL be the earliest theatrical, digital, physical or TV release date TMDB lists, never a premiere; only when TMDB lists no such date SHALL its own release day stand in. When the region has no digital date, the US one SHALL be used under the same rule, and whatever shows it SHALL say that it is the US date.

#### Scenario: Several dates
- **WHEN** TMDB lists digital dates of 28 January and 12 March for the region
- **THEN** the digital release day is 28 January

#### Scenario: Old film released again
- **WHEN** a 1999 movie's only digital date in the region is in 2026
- **THEN** it has no digital release day

#### Scenario: Festival premiere long before
- **WHEN** a movie premiered at a festival in January 2024 and its first digital date is March 2026
- **THEN** March 2026 is its digital release day

#### Scenario: No date in the region
- **WHEN** the user's region is India, TMDB has no Indian digital date and a US one
- **THEN** the US day is used and labelled as the US date

### Requirement: A user can read the facts of their watchlist
The system SHALL give a signed-in user the facts of their own watchlist's unwatched titles for a named region: the length of a movie or of one episode of a show, the genres, and the streaming and free services there. The watchlist SHALL be answered in pages of at most 500 titles, pinned and newest first, each naming where the next page starts, so every title can be reached. One request SHALL look up at most 60 of its page's titles that aren't saved, answer within a fixed time, and say how many of the page's titles have no facts yet. A title TMDB doesn't know SHALL be answered as such, not as unchecked. An invalid region or page start SHALL be refused.

#### Scenario: Partly saved
- **WHEN** 100 titles are on the watchlist and 10 have saved facts
- **THEN** one request answers with those 10 and up to 60 more, and says how many are left

#### Scenario: More than 500 titles
- **WHEN** a user has 1,200 unwatched watchlist titles
- **THEN** three pages answer for all of them, the last saying there is no next page

#### Scenario: Title TMDB doesn't know
- **WHEN** a watchlist title's id is no longer on TMDB
- **THEN** it is answered as unknown to TMDB, and not counted among the titles without facts

#### Scenario: TMDB unreachable
- **WHEN** TMDB doesn't answer
- **THEN** the saved facts are returned in time, and the rest are counted as not checked

#### Scenario: Other users
- **WHEN** a user requests facts
- **THEN** only titles on that user's own watchlist are in the answer

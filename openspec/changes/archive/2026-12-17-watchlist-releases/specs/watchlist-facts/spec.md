## Purpose

Defines what the app knows about the titles on a user's watchlist (release days, length, genres, services) and how it learns it without slowing pages or overusing TMDB.

## ADDED Requirements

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
A movie's digital release day in a region SHALL be the earliest digital release date TMDB lists there. It SHALL be ignored when it is more than two years after the movie's first release anywhere. When the region has no digital date, the US one SHALL be used under the same rule, and whatever shows it SHALL say that it is the US date.

#### Scenario: Several dates
- **WHEN** TMDB lists digital dates of 28 January and 12 March for the region
- **THEN** the digital release day is 28 January

#### Scenario: Old film released again
- **WHEN** a 1999 movie's only digital date in the region is in 2026
- **THEN** it has no digital release day

#### Scenario: No date in the region
- **WHEN** the user's region is India, TMDB has no Indian digital date and a US one
- **THEN** the US day is used and labelled as the US date

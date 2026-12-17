## MODIFIED Requirements

### Requirement: Hours Watched says what it leaves out
The Stats answer SHALL include how many of the user's viewings, rewatches included, have no runtime. When there are any, the Hours Watched card SHALL say how many aren't counted, in visible text. Its explanation SHALL say that runtimes come from the user or, when left blank, from TMDB, and that a show's is an estimate from its episode count.

#### Scenario: Some without a runtime
- **WHEN** a user's 100 watched titles include 12 without a runtime
- **THEN** the Hours Watched card shows the hours of the other 88 and says 12 titles aren't counted

#### Scenario: All have one
- **WHEN** every watched title has a runtime
- **THEN** the card says nothing about missing runtimes

## ADDED Requirements

### Requirement: Activity and hours count every viewing
Monthly activity, the daily heatmap and Hours Watched SHALL count each rewatch as a viewing on its own day with its own runtime, beside the first watch. The number of titles watched, the movie and TV counts, genres and the score averages SHALL count each title once. Stats SHALL show how many rewatches there are when there is at least one. A rewatch without a runtime SHALL be counted among those Hours Watched leaves out.

#### Scenario: A film watched twice
- **WHEN** the user watched a 120-minute film in March and rewatched it in May
- **THEN** March and May each count one viewing, Hours Watched includes 4 hours, and titles watched counts it once

#### Scenario: Genres
- **WHEN** a drama was watched three times
- **THEN** the genre chart counts it once

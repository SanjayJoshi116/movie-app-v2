## ADDED Requirements

### Requirement: Taste-scoped discover queries are checked against live data
The live checks SHALL run the recommendation queries for personal hidden gems, short movies, a decade blind spot and a language blind spot through the backend's own request code, each for a common genre, and SHALL fail when one returns fewer titles than its section needs or titles outside its filter (runtime, decade or language) where TMDB reports the field.

#### Scenario: Short movies query
- **WHEN** the live checks run the short-movie query for Drama
- **THEN** it returns at least 6 movies

#### Scenario: Language query returns another language
- **WHEN** the Korean blind-spot query returns a title whose original language isn't Korean
- **THEN** the check fails, naming the query

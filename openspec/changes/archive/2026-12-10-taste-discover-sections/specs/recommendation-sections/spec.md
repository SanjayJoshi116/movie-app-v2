## ADDED Requirements

### Requirement: Hidden gems follow the user's taste
The Hidden Gems section SHALL keep its vote window (an average of 7.5 or more from 50 to 1,500 votes) and SHALL ask each media type in the user's top genre that the media type has, using that type's own genre ids. When that answer has no titles, the section SHALL use the same query without a genre for that type. Titles the user watched, rated or shelved SHALL NOT appear.

#### Scenario: Drama lover
- **WHEN** a user's top genre is Drama
- **THEN** Hidden Gems lists highly rated, little-voted Drama movies and shows

#### Scenario: Movie-only top genre
- **WHEN** a user's top genre is Horror, which TV doesn't have, and their next genre is Comedy
- **THEN** the movie half asks for Horror and the TV half asks for Comedy

#### Scenario: Nothing in the genre
- **WHEN** the genre-scoped query for a media type returns no titles
- **THEN** that half of the section is filled from the query without a genre

### Requirement: A section offers short movies in the user's taste
For You SHALL include a movies-only section of titles running 60 to 100 minutes in the user's top genre that movies have, labelled with that genre. It SHALL be omitted when the user has no genre that movies have or no title remains after excluding watched, rated and shelved titles.

#### Scenario: Short thrillers
- **WHEN** a user's top genre that movies have is Thriller
- **THEN** For You shows "Under 100 minutes: Thriller" with movies of 60 to 100 minutes

#### Scenario: No movie genre
- **WHEN** a user's only genres are TV-only
- **THEN** the section is not shown

### Requirement: Blind-spot sections point to decades and languages the user hasn't watched
For an account with at least 20 watched titles whose release year and original language are known, For You SHALL add at most one decade section and at most one language section. The decade SHALL be the most recent decade from the 1960s up to the last full decade with no watched title released in it; the language SHALL be the first of a fixed, ordered list of widely produced languages with no watched title in it. Each section SHALL ask both media types in the user's top genre each type has, and SHALL be shown only with at least 6 titles. Watched history alone SHALL decide the gap; ratings and the watchlist SHALL NOT.

#### Scenario: Never watched Korean
- **WHEN** a user with 40 watched titles of known language has none in Korean, the first such language in the list, and their top genre is Drama
- **THEN** For You shows "You haven't watched anything in Korean" with Korean Drama titles

#### Scenario: A gap in the 1970s
- **WHEN** the user has watched titles from every decade since the 1960s except the 1970s
- **THEN** For You shows "Nothing from the 1970s yet"

#### Scenario: Small history
- **WHEN** the user has 12 watched titles
- **THEN** no blind-spot section is shown

#### Scenario: Thin answer
- **WHEN** the language query leaves 4 titles after exclusions
- **THEN** the language section is not shown

## MODIFIED Requirements

### Requirement: Taste clusters are built from titles the user likes and that have genres
The personalized taste sections SHALL be computed only from titles that have at least one genre and that the user likes: watched titles the user didn't rate 4 or below, and titles the user rated above 4 without marking them watched. When fewer than 3 such titles remain, the personalized response SHALL have no taste sections.

#### Scenario: Many disliked horror films
- **WHEN** a user's watched history includes ten horror films rated 1 or 2 and a few drama and comedy titles rated 8
- **THEN** no personalized section is labelled with Horror

#### Scenario: Titles without genres
- **WHEN** half of a user's watched titles have no genres yet
- **THEN** the taste sections are computed from the other half, as if the genre-less titles weren't there

#### Scenario: Too few usable titles
- **WHEN** a user has watched 5 titles but only 2 have genres and weren't rated 4 or below, and has rated no unwatched titles
- **THEN** the personalized response has no taste sections

#### Scenario: Ratings alone build clusters
- **WHEN** a user has no watched titles and has rated four unwatched titles 7 or more, all with genres
- **THEN** the personalized response has taste sections built from them

### Requirement: "Because you watched" names a blank title
When the stored title of a seed section's title is blank, the section label SHALL name it "Untitled (#<id>)", the same label the library pages show for that title.

#### Scenario: Imported row without a title
- **WHEN** a watched movie with id 550 and a blank title seeds a section
- **THEN** the section's label is "Because you watched Untitled (#550)"

#### Scenario: Rated row without a title
- **WHEN** a rated, unwatched movie with id 550 and a blank title seeds a section
- **THEN** the section's label is "Because you rated Untitled (#550)"

## ADDED Requirements

### Requirement: Titles rated but not watched seed recommendations
For You SHALL compute sections for a user who has watched titles, titles rated above 4 without marking them watched, or both; only a user with neither SHALL get no For You sections. A title rated above 4 and not watched SHALL count toward the genres, loved genres and actors For You is built from, with the same weight a watched title with that rating has, and SHALL be eligible to seed a "More like" section labelled "Because you rated <title>". A title rated 4 or below and not watched SHALL count toward nothing. A title that is both watched and rated SHALL be treated as watched only, never counted twice. A title's details SHALL be fetched under the same per-refresh cap and per-user daily TMDB budget as watched titles' details.

#### Scenario: Ratings only
- **WHEN** a user has no watched titles and has rated three unwatched titles 8, 9 and 10
- **THEN** For You has sections, including one labelled "Because you rated <title>" for one of them, and none of the three appears in any section

#### Scenario: Low ratings only
- **WHEN** a user has no watched titles and has rated two unwatched titles 2 and 3
- **THEN** For You has no sections

#### Scenario: Watched and rated
- **WHEN** a title is both watched and rated 9
- **THEN** a section it seeds is labelled "Because you watched <title>", and its genres are counted once

#### Scenario: Budget shared with watched titles
- **WHEN** a refresh needs details for more watched and rated titles than the per-refresh cap allows
- **THEN** at most the cap is fetched across both, within the user's daily budget, and the refresh is not treated as failed for it

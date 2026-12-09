# recommendation-sections Specification

## Purpose

Defines the shape of the recommendation responses (For You, personalized,
followed people), so each section can be identified and rendered reliably and
the user never sees two sections that are the same section twice.

## Requirements

### Requirement: Section keys are unique within a response
Every section in a recommendation response SHALL have a key that no other
section in the same response has. Sections based on a title SHALL be keyed by
both media type and id. Sections based on a person SHALL be keyed by the
person's TMDB id.

#### Scenario: Movie and show share a TMDB id
- **WHEN** a user's "Because you watched" seeds include movie 1399 and TV show 1399
- **THEN** the two sections have different keys

#### Scenario: Two people with the same name
- **WHEN** a user follows two different people who have the same name
- **THEN** their followed-person sections have different keys

### Requirement: Personalized sections don't repeat a label
The personalized response SHALL NOT contain two sections with the same label.
Clusters that produce the same genre label SHALL be merged into one section,
without duplicate titles.

#### Scenario: Two clusters with the same top genres
- **WHEN** two taste clusters both resolve to "Your Taste: Drama & Crime"
- **THEN** the response has one "Your Taste: Drama & Crime" section, and no title appears in it twice

### Requirement: Followed-people sections keep titles of both media types
A section of recommendations from a followed person SHALL treat a movie and a TV show as different titles even when they share a TMDB id. Only a repeat of the same id and media type SHALL be dropped.

#### Scenario: Movie and show with the same id
- **WHEN** a followed person is credited on movie 1399 and on TV show 1399, both unwatched and released in the last two years
- **THEN** their section lists both titles

### Requirement: Genre-based sections match genres per media type
Genre-based recommendations ("More like what you love", "Based on your taste in …" and the personalized taste sections) SHALL treat a movie genre and its TV counterpart as one genre: Action and Adventure with Action & Adventure, Science Fiction and Fantasy with Sci-Fi & Fantasy, War with War & Politics, and every genre that exists for both media types with itself. A request for movies SHALL use only movie genre ids, and a request for TV only TV genre ids. Titles matching any id of a genre SHALL count as matching that genre. When a section combines several genres, a media type that has no id for one of them SHALL NOT be queried for that section.

#### Scenario: A taste that spans movies and TV
- **WHEN** a user has watched mostly action movies and action TV shows
- **THEN** their action-based section lists both movies and TV shows, under one label

#### Scenario: Cluster across a movie genre and its TV counterpart
- **WHEN** a taste cluster's top genres are Action and Action & Adventure
- **THEN** they count as one genre, and the section is not dropped for returning no titles

#### Scenario: Movie-only genre
- **WHEN** a genre section is based on Horror
- **THEN** it is filled from movies only, and no TV request is made with a movie genre id

### Requirement: Disliked titles don't seed "Because you watched"
"Because you watched" sections SHALL NOT be based on a title the user rated 4 or below. Unrated titles SHALL remain eligible.

#### Scenario: Recently watched but disliked
- **WHEN** a user's most recently watched title is one they rated 2
- **THEN** no "Because you watched" section is based on it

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

### Requirement: A taste cluster spanning movie-only and TV-only genres still yields titles
When a taste cluster's top genres can't be requested together for a media type, that media type SHALL be requested with each of those genres alone, the top one first, until one can be requested. The cluster SHALL produce a section whenever either media type returns titles.

#### Scenario: Horror and Reality
- **WHEN** a taste cluster's top genres are Horror (movies only) and Reality (TV only)
- **THEN** the section is filled with Horror movies and Reality shows, and no request sends a genre id of the other media type

### Requirement: Rated titles are never recommended
Recommendation sections SHALL NOT include a title the user has rated, whether or not it is marked watched.

#### Scenario: Rated but not watched
- **WHEN** a user rated a movie without marking it watched, and it would otherwise appear in a "More like" or taste section
- **THEN** it doesn't appear in any recommendation section

### Requirement: Followed-people sections show new and upcoming work
Each "New from {name}" section SHALL list the followed person's titles (acting or any crew job) released in the last two years or dated in the future, newest first, leaving out titles the user has watched. It SHALL NOT require a minimum rating, so new and upcoming titles with few votes are included. Titles with no release date SHALL be left out.

#### Scenario: Upcoming film
- **WHEN** a followed director has a film dated next year
- **THEN** it leads their "New from" section

#### Scenario: Old classic
- **WHEN** a followed actor's best-rated film is from 1999 and they have newer titles
- **THEN** the 1999 film isn't in their "New from" section

#### Scenario: Nothing recent
- **WHEN** a followed person has no titles in the last two years or ahead
- **THEN** no section is shown for them

### Requirement: Talk and news appearances don't drive person-based sections
Person-based sections ("New from {name}" and "Because you like {actor}") SHALL NOT list talk shows or news programmes a person appeared on.

#### Scenario: Actor on a late-night show
- **WHEN** a followed actor appeared on a late-night talk show this year
- **THEN** the talk show isn't in their "New from" section, nor in "Because you like" sections for them

### Requirement: Section labels never show raw genre ids
Genre-labelled sections SHALL name their genres. When TMDB's genre list can't be used (the call fails, or the answer is malformed: not a JSON object, a missing or `null` list, entries without an id or a name), the built-in genre names SHALL be used instead, and the refresh SHALL NOT fail because of it.

#### Scenario: Null genre list
- **WHEN** TMDB answers the movie genre list with `{"genres": null}` during a refresh
- **THEN** the taste sections are labelled with genre names such as "Your Taste: Drama & Romance", not ids, and the refresh completes

#### Scenario: Non-object body
- **WHEN** TMDB answers a genre list with a JSON array
- **THEN** the built-in names are used and the refresh completes

### Requirement: A section reserves only the titles it shows
A title SHALL be withheld from later For You or personalized sections only when an earlier section of the same response shows it. Titles an earlier section scanned but cut off (each section shows at most 12) SHALL stay available to later sections. Within one section a title SHALL appear at most once.

#### Scenario: Loved genre and taste genre share a family
- **WHEN** a user's top loved genre is Drama and Drama is also one of their top genres, and TMDB returns 40 Drama titles the user hasn't seen
- **THEN** "More like what you love" shows 12 of them and "Based on your taste in Drama" shows up to 12 others, instead of being dropped

#### Scenario: Two taste clusters share a genre
- **WHEN** two personalized taste clusters both ask TMDB for Drama titles
- **THEN** the second cluster's section can show Drama titles the first cluster's section didn't show

### Requirement: A malformed TMDB list empties only its own section
When a TMDB answer used by a recommendation section has a missing or null result list, or entries that aren't objects with an integer id, the system SHALL ignore the unusable entries (or the whole list) for that section only. The rest of the compute SHALL continue and be saved.

#### Scenario: Trending answers a null list
- **WHEN** TMDB's trending answer has `"results": null` during a refresh
- **THEN** the refresh saves every other section, and only the trending section is missing

#### Scenario: A non-object entry in an actor's credits
- **WHEN** an actor's credits list contains a string among valid credits
- **THEN** the actor's section is built from the valid credits

### Requirement: "Because you watched" names a blank title
When the stored title of a seed section's title is blank, the section label SHALL name it "Untitled (#<id>)", the same label the library pages show for that title.

#### Scenario: Imported row without a title
- **WHEN** a watched movie with id 550 and a blank title seeds a section
- **THEN** the section's label is "Because you watched Untitled (#550)"

#### Scenario: Rated row without a title
- **WHEN** a rated, unwatched movie with id 550 and a blank title seeds a section
- **THEN** the section's label is "Because you rated Untitled (#550)"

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

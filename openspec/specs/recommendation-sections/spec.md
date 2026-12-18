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
Each "New from {name}" section SHALL list the followed person's titles (acting or any crew job) released in the last two years or dated in the future, newest first, leaving out titles the user has watched. It SHALL NOT require a minimum rating, so new and upcoming titles with few votes are included. Titles with no release date SHALL be left out. The sections SHALL follow the current follows and scopes each time the For You or Following page is opened, and on the Following page as soon as a scope changes. When a followed person can't be looked up, For You SHALL keep the section it already has for them.

#### Scenario: Upcoming film
- **WHEN** a followed director has a film dated next year
- **THEN** it leads their "New from" section

#### Scenario: Old classic
- **WHEN** a followed actor's best-rated film is from 1999 and they have newer titles
- **THEN** the 1999 film isn't in their "New from" section

#### Scenario: Nothing recent
- **WHEN** a followed person has no titles in the last two years or ahead
- **THEN** no section is shown for them

#### Scenario: Unfollow, then back to For You
- **WHEN** a user opens For You, unfollows a person on their page, and returns to For You within 5 minutes
- **THEN** that person's "New from" section is gone, and the other sections are shown without being computed again

#### Scenario: Lookup fails on the way back to For You
- **WHEN** a user returns to For You within 5 minutes and TMDB fails for a person they still follow
- **THEN** that person's saved "New from" section stays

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
A title SHALL be withheld from later For You or personalized sections only when an earlier section of the same response shows it among its first 12. Titles an earlier section scanned but didn't show first SHALL stay available to later sections' first 12. Within one section a title SHALL appear at most once.

#### Scenario: Loved genre and taste genre share a family
- **WHEN** a user's top loved genre is Drama and Drama is also one of their top genres, and TMDB returns 40 Drama titles the user hasn't seen
- **THEN** "More like what you love" shows 12 of them first and "Based on your taste in Drama" shows up to 12 others first, instead of being dropped

#### Scenario: Two taste clusters share a genre
- **WHEN** two personalized taste clusters both ask TMDB for Drama titles
- **THEN** the second cluster's section can show Drama titles first that the first cluster's section didn't show first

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

### Requirement: Watchlist titles seed their own sections
For You SHALL include a "Because {title} is on your watchlist" section for each of up to 2 of the user's most recently added watchlist titles that the user hasn't watched, rated or put on the Didn't finish shelf, filled with TMDB's similar movies (for a movie) or recommendations (for a show). These sections SHALL come after every "Because you watched" and "Because you rated" section. A watchlist title TMDB no longer has SHALL yield no section without counting as an outage. A blank stored title SHALL be named with the same fallback as "Because you watched". A watchlist section whose seed title is no longer on the watchlist when served SHALL NOT be shown.

#### Scenario: Two recent additions
- **WHEN** a user's two newest watchlist titles are Arrival and Severance
- **THEN** For You shows "Because Arrival is on your watchlist" and "Because Severance is on your watchlist", after the "Because you watched" sections

#### Scenario: Newest addition already rated
- **WHEN** the newest watchlist title is rated
- **THEN** it seeds no section and the next eligible watchlist title is used

#### Scenario: Empty watchlist
- **WHEN** the watchlist is empty
- **THEN** no watchlist section is shown

#### Scenario: Seed title removed from the watchlist
- **WHEN** the user removes Arrival from the watchlist and reloads For You before any refresh
- **THEN** "Because Arrival is on your watchlist" is no longer shown

### Requirement: Watchlist titles are never recommended
No For You or personalized section SHALL show a title that is on the user's watchlist when the recommendations are served, including a title added to the watchlist after the recommendations were computed. Followed-people sections ("New from {name}") SHALL keep showing watchlist titles.

#### Scenario: On the watchlist before the compute
- **WHEN** a title on the user's watchlist is among TMDB's results for a genre section
- **THEN** that section doesn't show it

#### Scenario: Added after the compute
- **WHEN** the user adds a recommended title to the watchlist and reloads For You before any refresh
- **THEN** the title is no longer shown in any For You or personalized section

### Requirement: Sections keep a reserve and can show other titles
Each For You and personalized section SHALL keep, after the titles it shows first, up to 24 more of the candidates it already fetched, in its own ranking order, without any extra request to TMDB. A section with more than 12 titles SHALL offer a "Show others" action, named for its section, that shows the next 12 of its titles, and after the last group the first 12 again. Changing the group SHALL NOT request anything from the server. Search and type filters SHALL apply to all of a section's titles before the 12 are picked.

#### Scenario: Show others
- **WHEN** a section holds 30 titles and the user picks Show others
- **THEN** the section shows titles 13 to 24, and picking it twice more shows 25 to 30 and then 1 to 12

#### Scenario: Small section
- **WHEN** a section holds 9 titles
- **THEN** no Show others action is offered

#### Scenario: Filter across the reserve
- **WHEN** the user filters For You to TV and a section's first 12 are all movies but its reserve holds 5 shows
- **THEN** the section shows those 5 shows

### Requirement: Served sections never repeat a title
When recommendations are served, a title SHALL appear in at most one For You or personalized section, across both answers: each answer SHALL be served knowing which titles the other answer's sections show first. A reserve title that any section shows first SHALL be dropped from the reserve, and a reserve title held by an earlier section's reserve SHALL be dropped from later reserves.

#### Scenario: Reserve title shown elsewhere
- **WHEN** a title is in the genre section's reserve and among the hidden gems section's first 12
- **THEN** the served genre section doesn't hold it

#### Scenario: Personalized reserve title shown first in For You
- **WHEN** a title is in a taste cluster's reserve and among a For You section's first 12
- **THEN** the served personalized answer doesn't hold it in that cluster

### Requirement: A card that leaves a section is replaced from its reserve
When a card leaves a section, because the user dismissed it or because it was removed when served, the section SHALL show the next title from its reserve in its place, if one is left.

#### Scenario: Dismissal filled
- **WHEN** the user dismisses a card in a section that holds 20 titles
- **THEN** the section still shows 12 cards, the 13th title now among them

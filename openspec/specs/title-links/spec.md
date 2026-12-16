# title-links Specification

## Purpose
Defines what happens when a user searches for a link to a title or person on TMDB, IMDb, Letterboxd or JustWatch, so a link found elsewhere opens the right page here.
## Requirements
### Requirement: A TMDB link opens its page
When the search text contains a themoviedb.org link to a movie, show, season, person or collection, the app SHALL open its own page for it, with no lookup. A season's link SHALL open the show at that season. Text around the link, a language or other query in it, and the name after the id SHALL be ignored.

#### Scenario: Movie link
- **WHEN** the user searches for `https://www.themoviedb.org/movie/550-fight-club?language=de`
- **THEN** the page of movie 550 opens

#### Scenario: Season link
- **WHEN** the user searches for `https://www.themoviedb.org/tv/1396-breaking-bad/season/2`
- **THEN** the page of show 1396 opens with season 2 in its Episode Guide

#### Scenario: Link inside shared text
- **WHEN** the user searches for `Watch this! https://www.themoviedb.org/movie/550`
- **THEN** the page of movie 550 opens

### Requirement: An IMDb link opens the matching title
When the search text contains an IMDb title or name link, or is an IMDb title id alone, the app SHALL look the id up on TMDB and open the matching movie, show or person. An episode's id SHALL open its show at that episode's season. While looking up, the page SHALL show that it is loading. When TMDB has no match, it SHALL say so and SHALL NOT search for the address as a title. When the lookup fails, it SHALL show an error with Retry.

#### Scenario: IMDb movie
- **WHEN** the user searches for `https://m.imdb.com/title/tt0137523/?ref_=nv_sr_1`
- **THEN** the page of the movie with that IMDb id opens

#### Scenario: Bare id
- **WHEN** the user searches for `tt0137523`
- **THEN** the same page opens

#### Scenario: Episode
- **WHEN** the user searches for the IMDb link of an episode in a show's third season
- **THEN** the show's page opens on season 3

#### Scenario: Unknown to TMDB
- **WHEN** TMDB has nothing for the id
- **THEN** the page says TMDB has no match for this IMDb link

#### Scenario: Lookup fails
- **WHEN** TMDB doesn't answer
- **THEN** an error with Retry is shown, and Retry looks the id up again

### Requirement: Letterboxd and JustWatch links search by name
When the search text contains a Letterboxd film link or a JustWatch movie or show link, the app SHALL search for the words of the title in the link, without a trailing release year, and SHALL show the results as for any search. It SHALL NOT claim an exact match, and SHALL NOT contact either site.

#### Scenario: Letterboxd film
- **WHEN** the user searches for `https://letterboxd.com/film/the-thing-1982/`
- **THEN** the search results for "the thing" are shown

#### Scenario: JustWatch show
- **WHEN** the user searches for `https://www.justwatch.com/us/tv-show/severance`
- **THEN** the TV results for "severance" are shown

### Requirement: Links behave like navigation
Opening a page from a link SHALL replace the search address, so Back returns to the page the user was on before. The link SHALL NOT be added to recent searches and SHALL NOT stay in the search box after the page opens. A search address holding a link SHALL work when opened directly or reloaded. Any other text, including a link to another site or to a page that isn't a title or person, SHALL be searched as text, as before.

#### Scenario: Back
- **WHEN** a user on Stats pastes a TMDB movie link into the search box, and then presses the browser's Back
- **THEN** Stats is shown

#### Scenario: Another site
- **WHEN** the user searches for `https://example.com/movie/550`
- **THEN** the search page shows ordinary results for that text

#### Scenario: Lookalike address
- **WHEN** the user searches for `https://imdb.com.example.com/title/tt0137523`
- **THEN** it is treated as ordinary text


# media-cards Specification

## Purpose

Defines what a browse or search poster card shows about a title beyond its poster and name, so that look-alike titles can be told apart and the user's own rating is visible where they browse.

## Requirements

### Requirement: A card shows the release year
A browse or search poster card SHALL show the title's release year under its name: a movie's from its release date, a show's from its first air date. A missing, blank or malformed date SHALL show no year and no placeholder. The year SHALL be the year as TMDB gives it, independent of the device's time zone.

#### Scenario: Two titles with the same name
- **WHEN** a search for "Dune" returns the 1984 and the 2021 films
- **THEN** their cards show 1984 and 2021

#### Scenario: Unknown date
- **WHEN** a card's title has no release date
- **THEN** the card shows no year and no stray text

### Requirement: A card shows the user's own score
A browse or search poster card SHALL show the user's score when they have rated the title, marked as theirs and distinct from the TMDB score, with an accessible name that says it is the user's rating (for example "Your rating: 8"). An unrated title SHALL show nothing in its place. Rating, re-rating or removing a rating elsewhere in the app SHALL update the card without a reload. Showing it SHALL NOT make any request.

#### Scenario: Rated title in a browse grid
- **WHEN** the user has rated a title 8 and it appears in the Movies grid
- **THEN** its card shows "You 8" beside the year, and a screen reader reads it as the user's rating

#### Scenario: Rating removed
- **WHEN** the user removes their rating of a title that is on screen in a grid
- **THEN** its card's "You" mark disappears

### Requirement: Cards in a row keep the same height
The line that carries the year and the user's score SHALL take the same height whether it has content or not, so cards in one grid row stay equal in height.

#### Scenario: Mixed row
- **WHEN** a grid row holds one card with a year and a rating and one with neither
- **THEN** both cards have the same height

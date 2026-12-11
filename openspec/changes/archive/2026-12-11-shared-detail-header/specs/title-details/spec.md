## ADDED Requirements

### Requirement: Movie and TV pages offer the same title actions
A movie page and a TV page SHALL show the same title actions in the same order next to the title: watchlist, watched, rate, add to list and "Didn't finish", with the same names, states and dialogs. The rate button SHALL name the kind of title ("Rate this movie", "Rate this show") and show the user's score when rated. Actions that only one kind of title has (a movie's collection link) SHALL follow the shared ones. Marking watched SHALL open the mark-as-watched dialog on both pages, and unmarking SHALL be immediate on both.

#### Scenario: Same row on both pages
- **WHEN** the user opens a movie and then a TV show that are both on the watchlist and unrated
- **THEN** both pages show the filled watchlist button, the watched button, "Rate", "Add to List" and "Didn't finish" in that order

#### Scenario: Movie-only action after the shared ones
- **WHEN** the user opens a movie that belongs to a collection
- **THEN** its "Part of …" link follows the shared actions, and a TV page shows no such link

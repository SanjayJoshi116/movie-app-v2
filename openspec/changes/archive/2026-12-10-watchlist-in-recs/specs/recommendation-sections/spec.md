## ADDED Requirements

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

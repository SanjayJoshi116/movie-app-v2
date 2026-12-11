## ADDED Requirements

### Requirement: A page lists every rating
The app SHALL provide a Ratings page at `/watched/ratings`, linked from the Watched page, listing every title the user has rated, watched or not. Each row SHALL show the title (linking to its detail page), the user's score, the TMDB score when the library holds one for that title, the date rated in the app's date format, and the beginning of the review when there is one. While the Ratings page is open, the Watched navigation entry SHALL be highlighted.

#### Scenario: Rated but not watched
- **WHEN** the user rated "Dune" 9 on the welcome page and never marked it watched
- **THEN** the Ratings page lists "Dune" with score 9

#### Scenario: Opening a title
- **WHEN** the user activates a row's title
- **THEN** that title's detail page opens

#### Scenario: Unknown TMDB score
- **WHEN** a rated title is in no library collection that stores a TMDB score
- **THEN** its TMDB score shows as unknown, not as 0

### Requirement: Ratings can be searched by title or review
The Ratings page's search SHALL match a rating when its title or its review contains the query, ignoring surrounding whitespace and letter case. It SHALL offer a type filter (all, movies, TV) and sorting by date rated (newest or oldest), the user's score (highest or lowest) and title. The search, filter and sort SHALL be kept for the tab's session like the other library pages.

#### Scenario: Matching review text
- **WHEN** a review of "Heat" contains "diner scene" and the user searches `diner scene`
- **THEN** "Heat" is listed

#### Scenario: No match
- **WHEN** the search matches no title and no review
- **THEN** the page says no ratings match, not that there are no ratings

### Requirement: Ratings are edited and deleted from the page
Each row SHALL offer Edit, which opens the rating dialog with the stored score and review, and Delete, which asks for confirmation first. A change SHALL show in the list only once the server accepted it. A failed change SHALL show an error and keep the row as it was.

#### Scenario: Edit a score
- **WHEN** the user edits a rating from 7 to 8 and saves
- **THEN** the row shows 8 after the save succeeds

#### Scenario: Delete
- **WHEN** the user confirms Delete on a rating
- **THEN** the row disappears once the server confirms, and the title's detail page no longer shows a rating

### Requirement: The Ratings page distinguishes loading, failure and empty
The Ratings page SHALL show a loading state until ratings have loaded this session, a retryable error when they never loaded, and an empty state with a way to start rating (the rate queue when there are watched, unrated titles, else the welcome page) when there are none.

#### Scenario: Load failure
- **WHEN** loading ratings fails and nothing was loaded this session
- **THEN** the page shows an error with Retry, not the empty state

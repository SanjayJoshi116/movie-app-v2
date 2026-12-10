## MODIFIED Requirements

### Requirement: For You's empty state counts ratings and points to the welcome page
For You SHALL treat an account as having something to recommend from when the server reports a seed count above 0. The seed count SHALL be computed by the server with the same rule the recommendation compute uses: watched titles, plus titles rated above 4 that aren't watched, leaving out titles on the Didn't finish shelf. Only an account whose seed count is 0 SHALL see the empty state, which SHALL offer rating a few titles on the welcome page beside browsing to mark titles watched. The line stating what the recommendations are based on SHALL show the server's seed count. The page SHALL NOT decide the empty state before the server has answered, and SHALL NOT need the ratings data to decide it. A saved page snapshot whose seed count is 0 SHALL NOT be trusted: the page SHALL ask the server again.

#### Scenario: Ratings only
- **WHEN** an account with no watched titles has rated four titles above 4
- **THEN** For You shows its recommendations, based on 4 titles, not the empty state

#### Scenario: Nothing yet
- **WHEN** an account has no watched titles and no ratings above 4
- **THEN** the empty state is shown with a link to the welcome page

#### Scenario: Rated title on the shelf
- **WHEN** an account's only title rated above 4 is on its Didn't finish shelf and nothing is watched
- **THEN** the empty state is shown

#### Scenario: Rated since the empty state was saved
- **WHEN** For You was left showing the empty state, and the user then rates five titles and returns within the same tab session
- **THEN** For You asks the server again and shows recommendations based on 5 titles

#### Scenario: Ratings fail to load
- **WHEN** the ratings load fails but the recommendations answer reports a seed count of 3
- **THEN** For You shows its recommendations, not an error about ratings

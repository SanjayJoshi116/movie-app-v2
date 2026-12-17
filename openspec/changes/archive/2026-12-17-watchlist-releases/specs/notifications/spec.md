## ADDED Requirements

### Requirement: The bell tells when a watchlist movie is out digitally
For each movie on the user's watchlist that isn't watched or hidden from notifications, the notifications SHALL include an item when its digital release day for the user's region (`watchlist-facts`) is within the last 30 days of the device's today, not in the future, and not before the day the movie was added to the watchlist. The item SHALL name the movie and say it is out to watch at home, SHALL say so when the date is the US one, and SHALL link to the movie's page. It SHALL be unread until the next mark-seen after it first appears.

#### Scenario: Out this week
- **WHEN** a movie added two months ago had its digital release in the user's region 2 days ago
- **THEN** the bell shows it as out to watch at home, linking to its page

#### Scenario: Added after its release
- **WHEN** the user adds a movie whose digital release was 10 days ago
- **THEN** no item is shown for it

#### Scenario: Also from a followed person
- **WHEN** a watchlist movie by a followed director was released in cinemas and digitally within the last 30 days
- **THEN** the bell shows both the director's release and the digital release, each with its own unread state

#### Scenario: Watched
- **WHEN** the movie is in the Watched history
- **THEN** no digital release item is shown for it

### Requirement: The bell tells when a watchlist show starts a season
For each show on the user's watchlist that isn't watched or hidden from notifications and whose next scheduled episode is the first of a season dated on or after the device's today, the notifications SHALL include a season item like the one for tracked shows. A show that is both tracked and on the watchlist SHALL have one item.

#### Scenario: New show
- **WHEN** a watchlist show's first season starts next week
- **THEN** the bell shows "<Show>: Season 1 starts <date>"

#### Scenario: Tracked too
- **WHEN** the user also tracks episodes of that show
- **THEN** one season item is shown

### Requirement: Watchlist news fits the existing poll budget
Facts for watchlist titles SHALL be fetched within the poll's existing time limit, after people, tracked shows and studios, at most 10 uncached titles per poll, among 200 unwatched titles of the watchlist, pinned ones first and then the most recently added. A failure SHALL NOT fail the poll. Marking seen SHALL record watchlist items from saved facts only, without calling TMDB.

#### Scenario: Large watchlist, nothing saved
- **WHEN** a user with 400 watchlist titles and no saved facts polls
- **THEN** at most 10 titles are fetched and the poll answers within its usual limit

#### Scenario: Mark seen
- **WHEN** the user marks the bell seen while a digital release is shown
- **THEN** the next poll shows it as read, and marking seen made no TMDB request

## ADDED Requirements

### Requirement: The Watchlist filters by length, genre and service
The Watchlist page SHALL offer filters by length (any, up to 45 minutes, up to 100 minutes, up to 2 hours), by genre (those found among the watchlist's unwatched titles) and "On my services", combined with each other and with the page's search and type filters, pinned titles included. While one of them is on, only unwatched titles SHALL be shown. A show's length SHALL be that of one episode, labelled as approximate. "On my services" SHALL mean that the title streams, free or by subscription, on one of the user's services in the user's region, never that it can be rented or bought; with no services saved it SHALL be disabled and say where to add them. The choices SHALL be kept for the tab session, and "Clear filters" SHALL reset them. Opening the page without using these filters SHALL cause no request for them.

#### Scenario: Short film on a service
- **WHEN** the user picks "up to 100 minutes" and "On my services"
- **THEN** only titles of at most 100 minutes that are on one of their services are shown

#### Scenario: Show by episode
- **WHEN** a show with 60 episodes of about 40 minutes is on the watchlist and the user picks "up to 45 minutes"
- **THEN** the show is shown

#### Scenario: Only for rent
- **WHEN** a movie can be rented in the user's region but is on none of their services
- **THEN** "On my services" leaves it out

#### Scenario: No services saved
- **WHEN** a user without saved services opens the Watchlist
- **THEN** "On my services" is disabled and says services are added in Edit Profile

#### Scenario: Filters not used
- **WHEN** the user opens the Watchlist and only searches by title
- **THEN** no facts are requested

### Requirement: Titles that couldn't be judged are counted
While one of these filters is on, an unwatched title whose value for it isn't known SHALL be left out, and the page SHALL say how many titles couldn't be checked and offer to try again. Titles SHALL appear as their facts arrive. When the facts can't be loaded at all, the page SHALL show an error with Retry, never an empty watchlist.

#### Scenario: Unknown runtime
- **WHEN** 3 of 20 unwatched watchlist titles have no known length and the user picks "up to 2 hours"
- **THEN** those 3 aren't shown and the page says 3 titles couldn't be checked

#### Scenario: Facts can't be loaded
- **WHEN** the request for the facts fails and none were loaded before
- **THEN** the page shows an error with Retry

#### Scenario: Facts still arriving
- **WHEN** the filters are on and only part of the watchlist has been checked
- **THEN** the matching titles found so far are shown and the page says it is still checking

### Requirement: Surprise me opens one of the shown titles
The Watchlist page SHALL offer "Surprise me", which opens the page of one title picked at random among all unwatched titles that pass the current filters, on every page of the list. Back SHALL return to the Watchlist with the same filters. With no such title the button SHALL be disabled.

#### Scenario: Pick from the filtered titles
- **WHEN** 4 unwatched titles pass the filters and the user presses "Surprise me"
- **THEN** one of those 4 opens, and Back shows the Watchlist with the same filters

#### Scenario: Nothing to pick
- **WHEN** no unwatched title passes the filters
- **THEN** "Surprise me" is disabled

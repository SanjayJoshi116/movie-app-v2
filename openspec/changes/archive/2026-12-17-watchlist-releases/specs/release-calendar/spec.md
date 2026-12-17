## ADDED Requirements

### Requirement: The calendar can add releases from the watchlist
The Release Calendar SHALL offer a "From your watchlist" switch, off by default and remembered for the tab session. When on, the calendar SHALL add each unwatched watchlist title with a release in its window in the user's region: a movie's cinema or digital release, or a show's next episode, named by season and episode number only. Each title SHALL appear once, marked as from the watchlist with the kind of release; a title already shown SHALL stay under its day and get the mark. The media-type and title filters and the calendar export SHALL apply to these titles as to the others. Turning the switch off SHALL remove them.

#### Scenario: Digital release
- **WHEN** the switch is on and a watchlist movie's digital release in the user's region is in 3 days
- **THEN** it appears under that day, marked as from the watchlist and as a digital release

#### Scenario: Next episode
- **WHEN** the switch is on and a watchlist show's next episode is S2 E5 tomorrow
- **THEN** the show appears under tomorrow with "S2 E5" and no episode title

#### Scenario: Already popular
- **WHEN** a watchlist movie is also among the window's most popular releases
- **THEN** it appears once, marked as from the watchlist

#### Scenario: Nothing this week
- **WHEN** the switch is on and no watchlist title has a release in the window
- **THEN** the page says that nothing from the watchlist is released in these days

### Requirement: The calendar says which watchlist titles it couldn't check
When some watchlist titles have no facts yet, the calendar SHALL say how many and offer to check more. If the watchlist releases fail to load, the calendar SHALL still show the other releases, with an inline message and a Retry for the watchlist part only.

#### Scenario: First use with a long watchlist
- **WHEN** a user with 60 watchlist titles and no saved facts turns the switch on
- **THEN** the titles found so far are shown, with how many haven't been checked yet and a way to check more

#### Scenario: Watchlist part fails
- **WHEN** the request for the watchlist releases fails
- **THEN** the popular releases show, with a message and Retry for the watchlist releases

# release-calendar Specification

## Purpose

Defines what the Release Calendar lists for its upcoming window, so it shows the notable releases of every day in the window rather than whichever titles TMDB dates earliest, and says what it is showing.

## Requirements

### Requirement: The calendar covers its whole window with the most popular releases
The Release Calendar SHALL list, for the next 7 days from the device's today, the most popular movie and TV releases TMDB dates in that window (by TMDB popularity, up to a fixed number per media type), grouped by release day. It SHALL NOT pick titles by earliest date, so a busy first day can't push the rest of the window out. The page SHALL say that it lists the most popular releases.

#### Scenario: Busy first day
- **WHEN** TMDB lists hundreds of movies dated today and more on each later day of the window
- **THEN** the calendar shows releases on the later days too, not only today's

#### Scenario: Shows what it is
- **WHEN** the user opens the calendar
- **THEN** the subtitle says it lists the most popular releases in the next 7 days

#### Scenario: Grouped by day
- **WHEN** the most popular releases fall on several days of the window
- **THEN** they appear under one heading per day, in date order

### Requirement: The calendar can add releases from followed people
The Release Calendar SHALL offer a "From people you follow" switch, off by default and remembered for the tab session. When on, the calendar SHALL add to its window every dated movie and TV title from the user's followed people that falls in the window (counted under each follow's scope), shown under its release day alongside the popular releases, once per title, and marked with the followed people it comes from. The media-type and title filters SHALL apply to these titles, and the calendar export SHALL hold them when shown. Turning the switch off SHALL remove them.

#### Scenario: Small film from a followed director
- **WHEN** a followed director's film is dated in the window but isn't among the most popular releases, and the switch is on
- **THEN** the film appears under its release day marked "Followed: <director>"

#### Scenario: Already popular
- **WHEN** a followed actor's film is also among the window's most popular releases
- **THEN** it appears once, marked as from the followed actor

#### Scenario: TV filter
- **WHEN** the switch is on and the media filter is TV Shows
- **THEN** only TV titles from followed people are added

#### Scenario: Export
- **WHEN** the switch is on and the user exports the calendar
- **THEN** the file includes the added titles

### Requirement: Followed people's releases come from saved credits only
The followed-people releases SHALL be read from the server's saved credits only, without calling TMDB during the request, for a date range of at most 31 days; a longer, reversed or malformed range SHALL be refused with a 400. The answer SHALL say how many followed people have no saved credits yet, and the calendar SHALL then say that some followed people's releases aren't loaded yet. Another user's follows SHALL never be read.

#### Scenario: Not loaded yet
- **WHEN** 3 of the user's followed people have no saved credits and the switch is on
- **THEN** the calendar shows the others' releases and a note that some followed people's releases aren't loaded yet

#### Scenario: Range too long
- **WHEN** the endpoint is asked for a 60-day range
- **THEN** it answers 400

### Requirement: A failure to load followed releases keeps the calendar
If the followed-people releases fail to load, the calendar SHALL still show the popular releases, with an inline message and a retry for the followed releases only. If the popular releases fail, the existing load error SHALL show as before.

#### Scenario: Followed part fails
- **WHEN** the switch is on and the followed releases request fails
- **THEN** the popular releases show, with "Couldn't load releases from people you follow" and a Retry button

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
The calendar SHALL consider every page of the watchlist. When some watchlist titles have no facts yet, the calendar SHALL say how many, over all pages, and offer to check more. If the watchlist releases fail to load, the calendar SHALL still show the other releases, with an inline message and a Retry for the watchlist part only.

#### Scenario: First use with a long watchlist
- **WHEN** a user with 60 watchlist titles and no saved facts turns the switch on
- **THEN** the titles found so far are shown, with how many haven't been checked yet and a way to check more

#### Scenario: Watchlist part fails
- **WHEN** the request for the watchlist releases fails
- **THEN** the popular releases show, with a message and Retry for the watchlist releases

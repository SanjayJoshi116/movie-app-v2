# library-filters Specification

## Purpose

Defines how library list views (Watchlist, Watched, List detail and Home's
Recently Watched strip) filter, page and order the user's saved titles.

## Requirements

### Requirement: List detail filters are kept per list
Each list's detail page SHALL keep its own search, sort and type filter for
the session. Changing them on one list SHALL NOT change what another list
shows.

#### Scenario: Two lists
- **WHEN** the user searches "star" on list A and then opens list B
- **THEN** list B shows all its items with an empty search box, and returning to list A still shows the "star" search

### Requirement: Watched pagination stays on a non-empty page
When the current Watched page has no items, because titles were unmarked or a
filter narrowed the results, the page SHALL move to the last page that has
items. A blank grid SHALL NOT be shown while matching items exist. This SHALL also hold after a reload of the watched history failed while the previously loaded titles stayed on screen.

#### Scenario: Unmark the last item on the last page
- **WHEN** the user is on page 3 of Watched, which has one title, and unmarks it
- **THEN** page 2 is shown with its titles

#### Scenario: Unmark after a failed reload
- **WHEN** a reload of the watched history failed and the loaded titles are still shown, and the user unmarks the only title on page 3
- **THEN** page 2 is shown with its titles

### Requirement: Library search ignores surrounding whitespace
A library search SHALL match titles using the query with leading and trailing
whitespace removed.

#### Scenario: Trailing space
- **WHEN** the user types `matrix ` (with a trailing space) in the Watched search
- **THEN** "The Matrix" is listed

### Requirement: Newly watched titles appear first
A title marked as watched SHALL appear in the watched list straight away, placed where the server's newest-first order (by watch time) puts it: at the front when logged as Today, and among earlier watches when logged with an earlier date. Home's Recently Watched strip SHALL show it without a reload when it is among the newest watches.

#### Scenario: Mark watched then open Home
- **WHEN** the user has 20 watched movies, marks another movie watched, and opens Movies
- **THEN** that movie is the first poster in Recently Watched

#### Scenario: Marked with an earlier date
- **WHEN** the user's newest watch is from 2026-12-01 and they mark a movie watched with the date 2025-06-15
- **THEN** that movie is listed after every watch newer than 2025-06-15 on the Watched page sorted newest first, without a reload

### Requirement: The Watchlist paginates
The Watchlist SHALL show its titles a page at a time, with the page and page size in the address like Watched, so reload and Back keep them. Changing the search, sort or a filter SHALL return to the first page. When the current page has no items, because titles were removed or a filter narrowed the results, the page SHALL move to the last page that has items. That move SHALL wait until everything the active filters depend on has loaded (the watched history, when the Watched/Unwatched filter is on), including any reload of that data in progress, and SHALL NOT happen while that data failed to load. A failed reload of the watchlist itself that kept the loaded titles on screen SHALL NOT stop the move.

#### Scenario: Large watchlist
- **WHEN** a user with 300 titles in their watchlist opens it
- **THEN** one page of titles is shown with page controls, not all 300 cards

#### Scenario: Remove the last item on the last page
- **WHEN** the user is on the last Watchlist page, which has one title, and removes it
- **THEN** the previous page is shown with its titles

#### Scenario: Deep link with the watched filter on
- **WHEN** the user reloads `/watchlist?page=3` with the "Watched" filter on, enough watched titles for three pages, and the watchlist loads before the watched history
- **THEN** page 3 is shown once the watched history loads, and the address still says page 3

#### Scenario: Watched history reloading
- **WHEN** the user is on `/watchlist?page=3` with the "Watched" filter on, and the watched history is reloading after an import that added watched titles
- **THEN** the page stays on page 3 until the reload finishes, and moves only if page 3 is still empty after it

#### Scenario: Remove after a failed watchlist reload
- **WHEN** a reload of the watchlist failed and the loaded titles are still shown, and the user removes the only title on the last page
- **THEN** the previous page is shown with its titles

### Requirement: The type filter filters library grids
On the Watchlist, Watched and list detail pages, choosing "Movies" or "TV Shows" in the type filter SHALL show only titles of that type, together with the page's search, sort and other filters. "All" SHALL show both types. The choice SHALL be kept for the session like the page's other filters.

#### Scenario: TV Shows on the Watchlist
- **WHEN** the watchlist holds 3 movies and 2 TV shows and the user picks "TV Shows"
- **THEN** only the 2 TV shows are shown

#### Scenario: Movies on a list with a search
- **WHEN** a list holds "Dune" (movie), "Dune: Prophecy" (TV) and "Alien" (movie), the user searches "dune" and picks "Movies"
- **THEN** only "Dune" is shown

#### Scenario: Watched history kept after reload
- **WHEN** the user picks "Movies" on the Watched page and reloads the browser tab
- **THEN** the type filter still reads "Movies" and only movies are shown

### Requirement: Restored filter choices are validated
A library page that restores a filter choice saved earlier in the session (the type filter, the sort, the Watchlist's watched filter) SHALL use the saved value only when it's one of the choices the control offers, and SHALL otherwise use the default.

#### Scenario: Unknown saved watched filter
- **WHEN** the session holds an unknown value for the Watchlist's watched filter and the user opens the Watchlist
- **THEN** the filter reads "All" and every watchlist title is shown

### Requirement: Library search ignores accents
Every in-app text filter over titles or names already loaded (Watched, Watchlist, a list's items, Lists, Following, For You, the Release Calendar, and the Add to List picker) SHALL match regardless of letter case and accents: a query and a title SHALL match when they are equal after removing diacritics, folding letters that have no decomposition (ø→o, æ→ae, œ→oe, ß→ss, ł→l, đ→d, ı→i), and lower-casing. A query that contains accents SHALL still match the accented title.

#### Scenario: Query without accents
- **WHEN** the Watched page holds "Amélie" and the user searches `amelie`
- **THEN** "Amélie" is listed

#### Scenario: Letter without a decomposition
- **WHEN** the Watchlist holds "Søstrene" and the user searches `sostrene`
- **THEN** "Søstrene" is listed

#### Scenario: Query with accents
- **WHEN** For You shows "Pokémon: The First Movie" and the user filters with `Pokémon`
- **THEN** that title is listed

#### Scenario: No false match
- **WHEN** the Watched page holds "Amélie" and the user searches `amelia`
- **THEN** "Amélie" is not listed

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
While one of these filters is on, an unwatched title whose value for it isn't known SHALL be left out, and the page SHALL say how many titles couldn't be checked and offer to try again. Titles SHALL appear as their facts arrive, from every page of the watchlist. A title TMDB doesn't know SHALL be left out without being counted, since trying again can't help. A title that joins the unwatched ones while the page is open (added in another tab, or no longer watched) SHALL be looked up once. When the facts can't be loaded at all, the page SHALL show an error with Retry, never an empty watchlist.

#### Scenario: Unknown runtime
- **WHEN** 3 of 20 unwatched watchlist titles have no known length and the user picks "up to 2 hours"
- **THEN** those 3 aren't shown and the page says 3 titles couldn't be checked

#### Scenario: Title TMDB doesn't know
- **WHEN** a filter is on and one watchlist title is no longer on TMDB
- **THEN** it isn't shown and isn't counted as couldn't be checked

#### Scenario: Added in another tab
- **WHEN** a filter is on and the user adds a title to the watchlist in another tab
- **THEN** the page looks it up and shows it if it passes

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

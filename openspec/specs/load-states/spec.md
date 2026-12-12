# load-states Specification

## Purpose

Makes every data load in the UI end in a visible, honest state, so the user can tell "nothing here" apart from "still loading" and "failed to load", and never sees data that belongs to a different entity or query.

## Requirements

### Requirement: Library collections distinguish loading, failure and empty
The watchlist, watched history, ratings and lists collections SHALL report whether they are loading, failed to load, or loaded. When an authenticated user's collection hasn't finished its first load for the current session, it SHALL count as loading, not as loaded and empty, from the first render after sign-in. A failed load SHALL be recorded as an error that the user can retry. It SHALL NOT be shown as an empty collection.

#### Scenario: First render before data arrives
- **WHEN** an authenticated user opens the Watchlist page and the watchlist request hasn't completed
- **THEN** the page shows a loading placeholder and doesn't show the empty-state call to action

#### Scenario: Load fails
- **WHEN** the watched-history request fails with a network error or 5xx
- **THEN** the Watched page shows an error message with a Retry control, and doesn't show the "nothing watched yet" empty state

#### Scenario: Retry after failure
- **WHEN** the user activates Retry after a failed library load and the request then succeeds
- **THEN** the page shows the loaded items (or the empty state, if there are none)

#### Scenario: Genuinely empty collection
- **WHEN** the watchlist request succeeds and returns zero items
- **THEN** the Watchlist page shows its empty-state call to action

#### Scenario: List detail before lists load
- **WHEN** a user opens a list's detail page and the lists haven't loaded yet
- **THEN** the page shows a loading placeholder, not "List not found."

#### Scenario: Background refresh fails after a successful load
- **WHEN** a collection already loaded successfully and a later reload of it fails
- **THEN** the items already shown stay visible and the user sees an error notification

#### Scenario: Signing in on a deep page
- **WHEN** a signed-out user opens `/watched?page=3`, signs in, and returns there, and their history has more than two pages
- **THEN** the page stays on page 3, and the empty state is never shown while the history loads

### Requirement: Paginated grids show only the current query's results
Browse, search and people grids that load page by page SHALL show only results for the current category or query. Changing the category or query SHALL clear the previous results. A first page that fails to load SHALL show an error with Retry. A page response that arrives for an earlier category or query SHALL be discarded.

#### Scenario: Category switch
- **WHEN** the user switches from one browse category to another
- **THEN** the previous category's cards are removed and a loading state shows until the new category's first page arrives

#### Scenario: First page fails
- **WHEN** the first page for the new category or query fails to load
- **THEN** the grid shows an error with a Retry control instead of the previous results or an empty grid

#### Scenario: Stale load-more response
- **WHEN** a "load more" request is in flight and the user changes the query before it responds
- **THEN** that response is not appended to the new query's results and doesn't change its paging state

#### Scenario: Restored grid
- **WHEN** the user navigates back to a grid whose results and scroll position are restored
- **THEN** the restored results are shown without being cleared

### Requirement: Stats failure is not shown as an empty history
The Stats page SHALL show an error with Retry when its data request fails. The "start watching" empty state SHALL appear only when the request succeeds and reports zero watched titles.

#### Scenario: Stats request fails
- **WHEN** the stats request fails
- **THEN** the page shows an error with a Retry control

#### Scenario: No watched titles
- **WHEN** the stats request succeeds with zero watched titles
- **THEN** the page shows the "start watching" empty state

### Requirement: Detail pages degrade per section
Movie and TV detail pages SHALL treat only the title's main details as essential. When the data for a secondary section is missing, empty or malformed (reviews, similar titles, watch providers, release dates or content ratings, credits, images, videos, recommendations), whether it failed separately or is absent from a combined response, only that section SHALL render empty or hidden, and the rest of the page SHALL render normally. This SHALL hold at every level of a section's data, including a single malformed entry inside an otherwise valid list (one country's release dates). When the main details request returns 404, the page SHALL show a "not found" state. Any other failure of the main request SHALL show an error with a Retry control that refetches without reloading the browser page.

#### Scenario: Reviews data missing
- **WHEN** the movie details load but the reviews part is absent or malformed in the response
- **THEN** the page renders the movie with its other sections, and the reviews section is empty

#### Scenario: One country's release dates malformed
- **WHEN** the movie details load and one country entry in the release dates part has no release-date list
- **THEN** the page renders normally, and the certification comes from the remaining entries (or shows that the title isn't rated)

#### Scenario: Unknown title id
- **WHEN** the user opens a movie or TV id that TMDB reports as not found
- **THEN** the page shows a "not found" state, not the generic error

#### Scenario: Main request fails transiently
- **WHEN** the main details request fails with a network error or 5xx and the user activates Retry
- **THEN** the details are fetched again without a full browser reload

### Requirement: Person page shows only the requested person
The person page SHALL show a "not found" state for an unknown person id and an error with Retry for other failures. It SHALL NOT show a blank page. When the person id changes, data from the previous person SHALL NOT be displayed, and responses for a previous id SHALL be ignored. A title the person is credited on more than once SHALL appear once, with its roles combined.

#### Scenario: Unknown person id
- **WHEN** the user opens a person id that TMDB reports as not found
- **THEN** the page shows a "not found" state

#### Scenario: Navigating between people
- **WHEN** the user navigates from one person to another and the first person's request responds late
- **THEN** only the second person's data is shown

#### Scenario: Multiple roles in one title
- **WHEN** a person has two cast credits in the same title
- **THEN** that title appears once in their credits grid, with both roles in its subtitle

### Requirement: Episode guide season loading always settles
Each season in the episode guide SHALL end in a loaded or failed state. Switching to an already-loaded season SHALL show it immediately, even while another season's request is in flight. A failed season load SHALL show an error with Retry.

#### Scenario: Switch back to a cached season mid-load
- **WHEN** season 2 is loading and the user switches back to season 1, which already loaded
- **THEN** season 1's episodes show immediately and no loading skeleton stays on screen

#### Scenario: Season load fails
- **WHEN** a season's episodes request fails
- **THEN** the guide shows an error with a Retry control for that season

### Requirement: Episode progress belongs to the displayed show
A show's episode progress SHALL reset when the show changes. A progress response for a previously displayed show SHALL be ignored.

#### Scenario: Navigating between shows
- **WHEN** the user navigates from one TV show to another
- **THEN** the first show's episode progress isn't shown on the second show's page, including while the second show's progress is loading

### Requirement: Recommendations failure retries in place
When the For You page fails to load recommendations and has nothing to show,
it SHALL show an error with a Retry control. When some recommendation groups
are shown and another group's request fails, the page SHALL keep the groups it
has and show an inline error with Retry above them. A failed group SHALL NOT
hide the loading or "still computing" state of the groups that are still being
prepared. Retry SHALL refetch the recommendations in place and show the loading
state while it does. It SHALL NOT reload the browser tab, so the rest of the
app's in-memory state (search term, filters, other pages' caches) survives.
When the watched history the page depends on failed to load, the page SHALL
show an error with Retry for it, not "No watched titles yet".

#### Scenario: Retry after a failed load
- **WHEN** the recommendations requests fail and the user presses Retry
- **THEN** the page shows its loading state, requests recommendations again without a full page reload, and shows them if the new requests succeed

#### Scenario: Retry fails again
- **WHEN** the user presses Retry and the requests fail again
- **THEN** the error with Retry is shown again

#### Scenario: One group fails after others loaded
- **WHEN** the "For You" groups have loaded and the followed-people recommendations request fails
- **THEN** the loaded groups stay visible and an inline error with Retry says some recommendations couldn't be loaded

#### Scenario: A group fails while another is still computing
- **WHEN** the followed-people request fails while the personalized groups are still being prepared and nothing is shown yet
- **THEN** the page still says recommendations are being prepared, and the failure is shown with Retry alongside it

#### Scenario: Watched history failed to load
- **WHEN** the user opens For You and the watched-history request failed
- **THEN** the page shows an error with Retry, not "No watched titles yet", and Retry requests the watched history again

### Requirement: Following and Calendar failures are not shown as empty
When the followed-people list or the release calendar fails to load, the page SHALL show an error state with a Retry action instead of its empty state. Retry SHALL request the data again. Person cards elsewhere in the app SHALL NOT present a failed followed-people load as "not following".

#### Scenario: Followed-people load fails
- **WHEN** the user opens the Following page and the followed-people request fails
- **THEN** an error with a Retry button is shown, not "You're not following anyone yet", and pressing Retry requests the list again

#### Scenario: Calendar load fails
- **WHEN** the release calendar's data request fails or is rate-limited
- **THEN** an error with a Retry button is shown instead of "no releases"

### Requirement: Secondary sections and status checks don't fake an answer
A secondary section whose data fails to load (the Following page's "recommended from people you follow") SHALL show a short error with Retry instead of disappearing. A status check that fails (whether a TMDB account is connected) SHALL show an unknown state instead of a definite answer. Until a status check answers, the UI SHALL show it as loading and SHALL NOT offer an action that assumes one answer.

#### Scenario: Followed-people recommendations fail
- **WHEN** the Following page lists people but its recommendations request fails
- **THEN** a short error line with Retry appears where the recommendations would be

#### Scenario: TMDB status check fails
- **WHEN** the profile dialog opens and the TMDB-connection check fails
- **THEN** the dialog doesn't offer "Connect TMDB" as if the account were not connected, and says the status couldn't be checked

#### Scenario: TMDB status check still running
- **WHEN** the profile dialog opens and the TMDB-connection check hasn't answered
- **THEN** the TMDB section shows a loading state and offers neither "Connect TMDB Account" nor "Disconnect"

### Requirement: A superseded response never replaces the current one
When the user changes what a view shows (a filter, a media type) while an earlier request is still in flight, the view SHALL show only the response for its current choice. A response for a choice the user has left SHALL be discarded.

#### Scenario: Calendar filter switched mid-load
- **WHEN** the user picks "All" on the Calendar and then "TV Shows" before the "All" response arrives
- **THEN** the page ends up showing TV shows only, even if the "All" response arrives last

#### Scenario: Anime hero switched mid-load
- **WHEN** the user toggles the Anime page between movies and TV before the earlier hero request finishes
- **THEN** the hero shows an item of the current media type, and opening it goes to that type's detail page

### Requirement: Infinite scroll ends at the source's last page
Infinite-scrolling browse pages SHALL stop requesting more pages at the last page the data source will serve, and SHALL end as a normal end of results, not an error.

#### Scenario: Very long browse scroll
- **WHEN** TMDB reports more than 500 pages for a browse category and the user scrolls to page 500
- **THEN** no request for page 501 is sent, and the list ends without an error

### Requirement: A failed next page stops auto-loading until the user retries
When an infinite-scrolling grid's request for its next page fails, the grid SHALL keep the results already shown, SHALL show an inline message with a Retry control at the end of the results, and SHALL NOT request that page again until the user activates Retry, however long the end of the grid stays in view. Activating Retry SHALL request the same page again. Changing the category or query SHALL clear the message. When the first page fails, the grid SHALL request no further pages, whatever is in view, until a retry of the first page succeeds.

#### Scenario: Next page fails while the end of the grid is visible
- **WHEN** the user scrolls to the end of a browse, people or search grid and the next-page request fails
- **THEN** exactly one request for that page is sent, the earlier results stay, and a "couldn't load more" message with Retry shows below them

#### Scenario: Retry after a failure
- **WHEN** the user activates Retry and the request succeeds
- **THEN** the next page's results are appended, the message disappears, and scrolling loads further pages again

#### Scenario: Query change after a failure
- **WHEN** a next-page request has failed and the user switches category or search query
- **THEN** the message is gone and the new results load normally

#### Scenario: First page fails on Home
- **WHEN** the first page of a Home or Anime category fails to load
- **THEN** the page shows its load error, and no request for any other page is sent while it does

#### Scenario: Category change whose first page fails
- **WHEN** the user has loaded five pages of one Home category, switches to another, and that category's first page fails
- **THEN** no request for page 6 (or any other page) of either category is sent

### Requirement: Episode progress that fails to load isn't shown as no progress
When loading a TV show's episode progress fails, the page SHALL say the progress couldn't be loaded and offer to try again. While the load has failed, it SHALL NOT offer to start tracking or to edit or advance progress, so a save can't overwrite the stored position.

#### Scenario: Progress request fails
- **WHEN** a user who is on S03E04 of a show opens its page and the progress request fails
- **THEN** the page says the progress couldn't be loaded with a Retry control, and no "Track episode progress" button is shown

#### Scenario: Retry succeeds
- **WHEN** the user presses Retry and the request succeeds
- **THEN** the page shows "Currently on S03E04"

### Requirement: Person credits failures are not shown as no credits
When a person's details load but their movie or TV credit requests fail, the person page SHALL show an error with Retry in the credits area. It SHALL say the person has no credits only when the credit requests succeeded and returned none.

#### Scenario: Credit requests fail
- **WHEN** a person page loads the person but both credit requests fail
- **THEN** the credits area shows an error with Retry, not "No credits available", and Retry requests the credits again

#### Scenario: Person with no credits
- **WHEN** both credit requests succeed with empty lists and there are no photos
- **THEN** the page says no credits are available

### Requirement: A search with no matches says so
When a People search completes with no results, the People page SHALL show an empty state that names the search, not a blank grid.

#### Scenario: People search with no matches
- **WHEN** the user searches People for a name that matches nobody
- **THEN** the page says no people match that search

### Requirement: Background reloads keep the shown content
A page that already shows a loaded collection SHALL keep showing it while that collection reloads in the background. A full-page loading state SHALL be shown only while there is nothing loaded yet.

#### Scenario: Lists reload after a write
- **WHEN** the Lists page shows the user's lists and the lists reload in the background
- **THEN** the list cards stay visible during the reload

### Requirement: A missing list shows the not-found state
Opening a list that doesn't exist (or belongs to someone else) SHALL show the not-found state used by movie, TV and person pages, with a way back to My Lists. A failed load of the lists SHALL still show the error with Retry, never the not-found state.

#### Scenario: Unknown list id
- **WHEN** a user opens `/lists/999999` and their lists loaded without it
- **THEN** a "List not found" state is shown with a link back to My Lists

#### Scenario: Lists failed to load
- **WHEN** loading the user's lists fails
- **THEN** the page shows the error with Retry, not "not found"

### Requirement: A library filter whose data failed to load says so
When a library page's active filter depends on another collection (the Watchlist's Watched/Unwatched filter on the watched history), the page SHALL NOT show a grid filtered on data it doesn't have, nor that filter's empty state. While that collection hasn't loaded yet in this session, the page SHALL show its loading state, including while a retry of a failed load is running. When that collection failed to load, has never loaded in this session and isn't loading, the page SHALL show that failure with a Retry control in place of the item grid. When a later reload of that collection fails after a successful load, the page SHALL keep showing the grid filtered on the data already loaded. Turning the filter off SHALL show the grid again without a retry.

#### Scenario: Watched filter with a failed watched history
- **WHEN** the user opens the Watchlist with the "Watched" filter on, the watchlist loads and the watched-history request fails
- **THEN** the page shows an error with Retry instead of the grid, and doesn't show "No items match your filters."

#### Scenario: Retry succeeds
- **WHEN** the user activates that Retry and the watched history then loads
- **THEN** the filtered grid is shown, on the page in the address if it has items

#### Scenario: Retry in progress
- **WHEN** the user activates that Retry and the watched-history request is still pending
- **THEN** the page shows its loading placeholder instead of the error, and shows the error again only if that retry fails

#### Scenario: Filter turned off
- **WHEN** the user switches the filter to "All" while the watched history is still failed
- **THEN** the full watchlist grid is shown

#### Scenario: Watched history still loading
- **WHEN** the user opens the Watchlist with the "Unwatched" filter on and the watchlist loads before the watched history
- **THEN** the page shows its loading placeholder, not every title and not "No items match your filters.", until the watched history arrives

#### Scenario: Background reload of the watched history fails
- **WHEN** the watched history loaded, the "Watched" filter shows 3 titles, and a later reload of the watched history fails
- **THEN** the same 3 titles stay shown, and the error with Retry isn't shown in their place

### Requirement: An entry without genres doesn't break a detail page
A Movie or TV detail page SHALL render when an entry of its recommendations or similar titles has no genre list (or is not an object at all), and when the title's own genre list is missing. An entry without genres SHALL count as sharing none of the title's genres, a non-object entry SHALL be left out, and a title without genres SHALL show its recommendations and similar titles unfiltered.

#### Scenario: Similar title without genre ids
- **WHEN** a movie's details load and one similar title has no `genre_ids`
- **THEN** the page renders with all its sections, and the Similar section shows the titles that pass the genre filter

#### Scenario: Title without a genre list
- **WHEN** a TV show's details load with no `genres`
- **THEN** the page renders, and Recommendations and Similar show their titles unfiltered

### Requirement: Malformed person photos hide only the Photos tab
When a person page's photos answer is missing, empty or malformed (no list of profile images, or an entry without an image path), the page SHALL render the person and their credits normally and SHALL hide the Photos tab or the malformed entries only.

#### Scenario: Photos answer without profiles
- **WHEN** a person loads and the photos request answers `200` with `{}` or `{"profiles": null}`
- **THEN** the person page renders with its credits and no Photos tab, and no error is shown

### Requirement: A page that fails to render keeps the app usable
Every route, including the sign-in, register, password, TMDB callback and not-found pages, SHALL show its own error state inside the app's layout and theme when it fails to render or its code fails to load. A page whose code fails to load because the tab is out of date SHALL first reload the tab once (see `app-updates`) and show the error state only when the code still fails after that. The rest of the app (navigation, theme) SHALL stay in place. State restored from browser history that isn't in the expected shape SHALL be ignored, not crash the app.

#### Scenario: Stale page code after a deploy
- **WHEN** a tab opened before a deploy navigates to `/tmdb-callback` and that page's code fails to load, and fails again after the automatic reload
- **THEN** an error with a reload action is shown in the app's theme, not a blank or unstyled full-page error

#### Scenario: Malformed restored Anime state
- **WHEN** the user goes Back to an `/anime` history entry whose saved category isn't text
- **THEN** the Anime page opens in its default mode and the app keeps working

### Requirement: Saved TMDB data is announced once
While the TMDB data the app receives is a saved copy (the proxy marks it stale), the app SHALL show a single notice in the app shell saying TMDB can't be reached right now and that saved data, which may be out of date, is shown. While TMDB is reported unavailable with nothing saved, the notice SHALL instead say some pages can't load until TMDB is back. The notice SHALL appear once however many pages or requests are affected, SHALL be announced politely to screen readers, and SHALL disappear when an answer TMDB itself just gave arrives; an answer from a copy that is still fresh SHALL leave it as it is. The user SHALL be able to close it; it SHALL show again only after such an answer and a later stale or unavailable one. Pages SHALL render saved data like any other data.

#### Scenario: Browsing during an outage
- **WHEN** the user opens Movies and then a title while TMDB is down and both answers come back stale
- **THEN** both pages show the saved data, and one notice is shown in the shell

#### Scenario: TMDB recovers
- **WHEN** a later answer comes straight from TMDB
- **THEN** the notice disappears

#### Scenario: A fresh copy during the outage
- **WHEN** the notice is shown and a request is answered from a copy that is still fresh
- **THEN** the notice stays

#### Scenario: Closed by the user
- **WHEN** the user closes the notice and further answers are still stale
- **THEN** the notice stays closed until TMDB has answered fresh and then stale again

#### Scenario: Unavailable with nothing saved
- **WHEN** a request is answered `503` with code `tmdb_unavailable`
- **THEN** the page shows its usual error state with Retry, and the shell's notice says some pages can't load until TMDB is back, not that saved data is shown

### Requirement: A request with no answer ends within a fixed time
Every request the app sends to its own server or the TMDB proxy SHALL end with a failure when no answer arrives within a fixed time limit. The limit SHALL be longer than the longest time the server may legitimately take to answer that request, so a slow but working request is never cut short; requests that are long by nature (bulk import and removal batches, photo uploads, clearing the library, deleting the account) SHALL have a longer limit than ordinary reads and writes. A request that ends this way SHALL be treated like any request that got no answer: the user is told the server can't be reached, the action can be tried again, and nothing waits on it any longer.

#### Scenario: Connection drops during a write
- **WHEN** the user marks a title watched and the connection stalls with no answer
- **THEN** after the time limit the button stops spinning, the user sees the "Can't reach the server" message, and clicking again sends a new request instead of joining the stalled one

#### Scenario: A dialog holding for its save
- **WHEN** a rating dialog is holding while its save gets no answer
- **THEN** after the time limit the dialog stops holding, keeps what was entered and can be saved again or closed

#### Scenario: A slow but working request
- **WHEN** the server takes as long as its own longest budget to answer a request
- **THEN** the answer is received and used normally

#### Scenario: A large import batch
- **WHEN** an import sends a full batch to a slow server that answers after longer than the ordinary limit but within the long limit
- **THEN** the batch is counted as imported, not as failed

#### Scenario: A stalled page load
- **WHEN** a library page's load gets no answer
- **THEN** after the time limit the page shows its load error with Retry, never an endless skeleton

### Requirement: Empty library pages offer ways to start
When the user's Watched, Watchlist, Lists or Stats page has loaded and holds nothing, the empty state SHALL offer actions that fill it, not only a description:
- Watched: browse movies, import watched history from a CSV file, and import from TMDB when the account is connected to TMDB.
- Watchlist: browse popular titles, import from TMDB when connected, and restore a backup.
- Lists: create a list and import a list from a CSV file.
- Stats: rate titles on the welcome page, import watched history from a CSV file, and browse movies.
An import offered here SHALL open the same import dialog as Edit Profile, on the same page. The TMDB import SHALL be offered only after the connection status has been read as connected; while it is unknown or could not be read, the action SHALL be absent. The empty state SHALL never be shown while the page is loading or after a load failure.

#### Scenario: New account opens Watched
- **WHEN** a user with no watched titles and no TMDB connection opens the Watched page
- **THEN** the empty state offers Browse movies and Import from CSV, and no TMDB import

#### Scenario: Connected account opens Watchlist
- **WHEN** a user connected to TMDB with an empty watchlist opens the Watchlist page
- **THEN** the empty state offers Import from TMDB, which opens the TMDB import dialog on the Watchlist page

#### Scenario: Import from the empty state
- **WHEN** the user imports a CSV from the Watched empty state and the import finishes
- **THEN** the imported titles are listed on the Watched page

#### Scenario: Status check fails
- **WHEN** the TMDB connection status request fails
- **THEN** the empty state shows its other actions and no TMDB import

### Requirement: A page's error screen offers a way back and a report
When a page fails to render, its error screen SHALL offer, besides refreshing: going back to the previous page of the app (or to a fixed page of the app when there is none, never leaving the app), and copying a short report. The report SHALL contain the app's version, the page's route pattern with every address value replaced by its parameter name, the error's name and its message, and the time. It SHALL NOT contain the address's query string or hash, any value from the address (ids, tokens, search terms), or anything after a `?` in the error message. When copying is not possible, the report SHALL be shown as selectable text instead. The rest of the app SHALL stay usable around the error screen.

#### Scenario: Go back
- **WHEN** a page reached from the Watchlist fails to render and the user presses Go back
- **THEN** the Watchlist opens

#### Scenario: Opened directly
- **WHEN** a page opened in a new tab fails to render and the user presses Go back
- **THEN** a fixed page of the app opens, not the previous site

#### Scenario: Copy details on a mailed link
- **WHEN** the password-reset page, opened from its mailed link, fails to render and the user presses Copy details
- **THEN** the copied text names the reset route by its pattern and contains neither the link's token nor its user id

#### Scenario: Clipboard unavailable
- **WHEN** the browser refuses clipboard access and the user presses Copy details
- **THEN** the report is shown on the error screen as selectable text

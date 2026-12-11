# ratings Specification

## Purpose

Defines how a user's rating writes are stored and mirrored to a connected TMDB
account, and what a rating's timestamp means, so ratings stay consistent
between the app and TMDB and reflect when the user last rated a title.

## Requirements

### Requirement: Every rating change reaches a connected TMDB account
When the user has a connected TMDB account, the system SHALL send the rating
to TMDB whenever a rating is created, its score is changed by an edit, or it
is deleted. A TMDB sync failure SHALL NOT fail or roll back the local change.
The sync SHALL happen after the local change is saved. The rating request SHALL
respond within a fixed time budget shorter than the server's request timeout,
however slow TMDB is; a sync that doesn't finish in time counts as a failed
sync. Changes made one after another SHALL reach TMDB in that order, so TMDB
ends with the user's latest rating for each title. Writes to the same title's
rating that arrive at the same time SHALL be applied one after another, each
deciding whether the score changed against the score the previous one stored,
so TMDB ends with the score the app stores.

#### Scenario: Edit the score
- **WHEN** a user with a connected TMDB account edits an existing rating from 6 to 8
- **THEN** TMDB receives a rating of 8 for that title

#### Scenario: Edit only the review
- **WHEN** the user edits only the review text of a rating
- **THEN** no rating request is sent to TMDB

#### Scenario: TMDB unavailable
- **WHEN** the user edits a rating and the TMDB sync request fails
- **THEN** the edit is saved and the response is a success

#### Scenario: TMDB hangs
- **WHEN** a user rates a title while TMDB accepts connections but never answers
- **THEN** the rating is saved and the success response arrives within the budget, before the server's request timeout

#### Scenario: Rate then delete quickly
- **WHEN** a user rates a title 8 and deletes that rating a moment later
- **THEN** TMDB receives the rating and then the deletion, and ends with no rating for that title

#### Scenario: Two tabs rate at once
- **WHEN** a title is rated 7, and one tab rates it 8 while another rates it 7 at the same moment
- **THEN** TMDB ends with the same score the app stores for that title

### Requirement: A rating's timestamp reflects the latest change
A rating's `ratedAt` SHALL be the time its score or review was last set. Rating
a title again, or editing an existing rating's score or review, SHALL update
`ratedAt` to the current time. A bulk restore SHALL keep the timestamp
supplied in the backup.

#### Scenario: Re-rate a title
- **WHEN** a user rated a title in January and rates it again today
- **THEN** its `ratedAt` is today, and it sorts first in newest-first rating lists

### Requirement: Rating without a review keeps the stored review
Rating a title again without sending a review SHALL keep the review already stored for it. A new rating sent without a review SHALL start with an empty review.

#### Scenario: Re-rate without review field
- **WHEN** a rating with the review "Loved it" is re-rated to 9 by a request that has no review field
- **THEN** the rating is 9 and the review is still "Loved it"

### Requirement: Reviews are stored the same way on every write path
A review's surrounding whitespace SHALL be removed the same way whether it is written by a single rating write or by a bulk import, so saving a restored review unchanged is not a change.

#### Scenario: Restored review saved unchanged
- **WHEN** a backup restores the review "Great " and the user saves that review unchanged
- **THEN** the stored review is "Great" both times and the rating's timestamp doesn't move on the save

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

### Requirement: Rating changes report the same way everywhere
Saving or removing a rating SHALL report with the same message wherever it was done: a detail page, the Watchlist, the welcome page, the Ratings page (its dialog and its row Delete), or any later place that offers the rating dialog. A save SHALL report "Rated {title} {score}/10" and a removal "Removed your rating of {title}", where {title} is the title as shown (a stored blank title shown as "Untitled (#id)"). A message SHALL appear only after the server accepted the change. A failed save or removal SHALL show the server's error, or a fixed fallback when there is none, and SHALL leave the rating dialog open with what the user entered.

#### Scenario: Same message on two pages
- **WHEN** the user rates a title 8 from its detail page, and later rates another title 6 from the Watchlist
- **THEN** the messages read "Rated {first title} 8/10" and "Rated {second title} 6/10"

#### Scenario: Removal from the Ratings page row
- **WHEN** the user confirms Delete on a rating row of the Ratings page
- **THEN** the message reads "Removed your rating of {title}" once the server confirms

#### Scenario: Failed save keeps the dialog
- **WHEN** a save fails on any page that offers the rating dialog
- **THEN** an error is shown and the dialog stays open with the score and review entered

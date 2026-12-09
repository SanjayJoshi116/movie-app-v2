# library-bulk-actions Specification

## Purpose

Lets a user select several titles on the Watched, Watchlist and list pages and add them to a list, mark them watched or remove them in one action.

## Requirements

### Requirement: Library pages have a select mode
The Watched, Watchlist and list detail pages SHALL offer a select mode in which each card shows a labelled checkbox ("Select <title>"), the page shows how many titles are selected, and the user can select every card on the current page at once. Shift-click on a checkbox SHALL select every card between it and the last checkbox clicked, in display order. Escape or Done SHALL leave select mode and clear the selection. Changing the search, filters, sort or page SHALL clear the selection. In select mode the poster links still open the title, and the card's own action buttons are hidden.

#### Scenario: Range select
- **WHEN** the user checks the 2nd card, then shift-clicks the 6th
- **THEN** cards 2 to 6 are selected and the count reads 5

#### Scenario: Filter change
- **WHEN** 4 titles are selected and the user changes the type filter
- **THEN** the selection is empty

#### Scenario: Keyboard
- **WHEN** a checkbox has focus and the user presses Space
- **THEN** that card's selection toggles

### Requirement: Selected titles can be removed in one request per 500
Removing the selection SHALL ask for confirmation naming the count, then remove every selected title from that collection only, in requests of at most 500 titles. The page SHALL show the result after the requests settle; a failed request SHALL be reported and its titles SHALL stay shown.

#### Scenario: Remove from the watchlist
- **WHEN** the user removes 12 selected titles from the Watchlist
- **THEN** those 12 leave the watchlist and nothing else changes (watched history, lists, ratings)

#### Scenario: Removing watched titles refreshes recommendations once
- **WHEN** the user removes 300 selected titles from Watched
- **THEN** one recommendations refresh is scheduled, not 300

#### Scenario: Another user's ids
- **WHEN** a bulk-remove request names titles the user doesn't have
- **THEN** they are ignored and the response counts only rows removed

#### Scenario: Bad request
- **WHEN** a bulk-remove body is not a list of `{mediaId, mediaType}` objects, holds an invalid id or type, or holds more than 500 entries
- **THEN** the server answers 400 and removes nothing

### Requirement: A bulk remove is ordered with the collection's other writes
A bulk remove SHALL wait for the collection's pending item writes, and item writes started while it runs SHALL wait for it, as a clear does.

#### Scenario: Add during a bulk remove
- **WHEN** a bulk remove of a title is running and the user adds that title to the watchlist again in the same tab (for example from its detail page)
- **THEN** the add runs after the remove and the title ends on the watchlist

### Requirement: Selected titles can be added to a list
"Add to list" SHALL let the user pick an existing list or create one, then add the selection through the bulk list path, and report how many were added, already in the list, and over the list's limit.

#### Scenario: Some already in the list
- **WHEN** 10 selected titles are added to a list that holds 3 of them
- **THEN** 7 are added and the summary says 3 were already there

### Requirement: Selected watchlist titles can be marked watched together
"Mark watched" on the Watchlist SHALL open one dialog for the selection that looks up each title's runtime from TMDB at the app's paced lookup rate, shows progress, and then records every selected title as watched now in the device's time zone with that runtime and no platform. A title whose runtime can't be found SHALL be recorded without a runtime, and the summary SHALL say how many. The dialog SHALL hold while it runs, and the run SHALL end without writing if the user signs out. Titles already watched SHALL be skipped and counted.

#### Scenario: Mark 20 titles watched
- **WHEN** the user marks 20 selected watchlist titles watched
- **THEN** 20 watched entries exist with runtimes from TMDB and the current time
- **AND** the titles stay on the watchlist, shown as watched

#### Scenario: Runtime lookup fails for one
- **WHEN** one title's details can't be loaded
- **THEN** it is recorded without a runtime and the summary says 1 has no runtime

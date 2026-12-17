# user-lists Specification

## Purpose

Defines how a user's custom lists and their items are returned by the API, so
every client sees list contents in the same, predictable order.

## Requirements

### Requirement: List items have a fixed order
Each list's items SHALL be returned newest-added first, unless the list is ranked. Items added at the
same instant SHALL be ordered by descending id. A ranked list's items SHALL be returned by rank, first
to last. The order SHALL be the same on every request.

#### Scenario: Items added at different times
- **WHEN** a list has items added on Monday, Tuesday and Wednesday
- **THEN** the API returns them Wednesday, Tuesday, Monday

#### Scenario: Items with the same timestamp
- **WHEN** two items share the same added time
- **THEN** the one with the higher id comes first, on every request

#### Scenario: Ranked list
- **WHEN** a ranked list has "Alien" at rank 1 and "Aliens" at rank 2, and "Aliens" was added first
- **THEN** the API returns "Alien", then "Aliens"

### Requirement: Add to List dialog starts clean and states its load state
Each time the Add to List dialog opens, its search box and new-list name SHALL be empty. While the user's lists are loading the dialog SHALL show a loading state, and when they failed to load it SHALL show an error with Retry. It SHALL say there are no lists yet only when the lists loaded and there are none.

#### Scenario: Reopening the dialog
- **WHEN** the user types a search in the dialog, closes it and opens it again
- **THEN** the search box is empty and every list is shown

#### Scenario: Lists failed to load
- **WHEN** the lists request failed and the user opens the dialog
- **THEN** the dialog shows an error with Retry, not "No lists yet"

### Requirement: Deleting a list from its card never opens it
The Delete control on a Lists page card SHALL ask for confirmation. Confirming SHALL delete the list and keep the user on the Lists page. Cancelling SHALL close the confirmation and keep the user on the Lists page. Neither SHALL open the list.

#### Scenario: Cancel the delete
- **WHEN** the user presses Delete on a list card and then Cancel
- **THEN** the confirmation closes, the user stays on the Lists page, and the list is unchanged

#### Scenario: Confirm the delete
- **WHEN** the user presses Delete on a list card and then confirms
- **THEN** a delete request is sent for that list, the card disappears, and the user stays on the Lists page

### Requirement: A list can be duplicated
The list page SHALL offer Duplicate, which creates a new list named "<name> (copy)" with the source list's description and every item of the source list, keeping the source list's item order. The new list SHALL open once it is created.

#### Scenario: Duplicate a list
- **WHEN** the user duplicates a list of 30 titles
- **THEN** a new list "<name> (copy)" exists with the same 30 titles in the same order
- **AND** the source list is unchanged

#### Scenario: List limit reached
- **WHEN** the user already has 200 lists and chooses Duplicate
- **THEN** no list is created and the message names the 200-list limit

### Requirement: A list can be merged into another list
The list page SHALL offer "Merge into…", which adds the list's items to another list the user picks. Titles already in the target SHALL be skipped. An option to delete the source list afterwards SHALL be off by default, and the source list SHALL be deleted only when every title is in the target after the merge.

#### Scenario: Merge with overlap
- **WHEN** a list of 10 titles is merged into a list that already holds 4 of them
- **THEN** the target gains 6 titles and the summary says 4 were already there

#### Scenario: Target full
- **WHEN** the merge would take the target past 2,000 items and "delete this list" was chosen
- **THEN** the titles that fit are added, the summary names how many didn't fit and the limit
- **AND** the source list is kept

### Requirement: A filtered library view can be saved as a list
The Watched and Watchlist pages SHALL offer "Save as list", which creates a list from every title the current search, type filter, watched-status filter and sort select, across all pages, in the order shown. The action SHALL be disabled when the current view is empty.

#### Scenario: Save filtered watched titles
- **WHEN** the Watched page is filtered to movies, sorted by rating, and spans three pages, and the user saves it as "Best movies"
- **THEN** the new list holds every movie on those three pages, in the order the Watched page shows them

#### Scenario: More titles than a list holds
- **WHEN** the current view holds 2,500 titles
- **THEN** the first 2,000 are saved and the summary says 500 didn't fit the 2,000-title limit

### Requirement: A movie's collection can be saved as a list
A collection page SHALL offer "Save collection as list". It SHALL create a list named after the collection holding the collection's movies in release order (undated movies last). A failure to load the collection SHALL be reported and SHALL create no list. A movie detail page SHALL NOT offer the action itself; it SHALL link to the collection page instead when the movie belongs to a TMDB collection.

#### Scenario: Save a series
- **WHEN** the user saves a five-film collection from its collection page
- **THEN** a new list named after the collection holds the five films, oldest first

#### Scenario: Movie without a collection
- **WHEN** the movie belongs to no collection
- **THEN** its detail page shows no collection link

#### Scenario: Collection unavailable
- **WHEN** loading the collection fails
- **THEN** the collection page shows an error and no list can be created from it

### Requirement: List tools report what they did
Every list tool SHALL report, after it finishes, how many titles were added, how many were already in the list, and how many didn't fit a limit. When adding titles fails after the list was created, the message SHALL name the created list and say that some titles were not added; the list SHALL be kept. A list tool's dialog SHALL hold (no close) while it runs, and the run SHALL end without writing to another account if the user signs out meanwhile.

#### Scenario: Bulk add fails after create
- **WHEN** the list is created and its bulk add request fails
- **THEN** the message names the new list and says titles weren't added
- **AND** the new list is shown in Lists

#### Scenario: Sign-out during a run
- **WHEN** the user signs out while a Save as list run is adding items
- **THEN** no further items are written and no message is shown

### Requirement: A list can be ranked
The list's page SHALL offer a Ranked switch. Switching it on SHALL make the order currently shown by rank, newest-added first, the ranking. Switching it off SHALL return the list to newest-added first while keeping the ranking, so switching it on again restores it. A ranked list SHALL open sorted by rank and show each item's rank on its card.

#### Scenario: Rank a list
- **WHEN** the user switches on Ranked for a list of three titles
- **THEN** the titles are numbered 1 to 3 in the order they were shown

#### Scenario: Off and on again
- **WHEN** the user ranks a list, moves "Alien" to rank 1, switches Ranked off and on again
- **THEN** "Alien" is at rank 1

### Requirement: Items of a ranked list can be moved
In a ranked list shown by rank with no filter, each card SHALL offer Move up, Move down and "Move to position…", as buttons naming the title that work by keyboard and touch. Move up SHALL be unavailable on the first item and Move down on the last. A move SHALL shift the items between the old and the new rank by one, keep the ranks a gapless sequence from 1, and show the result only once saved; a failed move SHALL be reported and leave the order as it was. With another sort or a filter on, the page SHALL say that moving needs the rank order without a filter.

#### Scenario: Move up
- **WHEN** the user presses Move up on the title at rank 3
- **THEN** it is at rank 2, and the title that was at rank 2 is at rank 3

#### Scenario: Move to a position
- **WHEN** the user moves the title at rank 9 to position 1
- **THEN** it is at rank 1, and the titles that were at ranks 1 to 8 are at ranks 2 to 9

#### Scenario: Filtered view
- **WHEN** the user filters a ranked list by "Movie"
- **THEN** no move buttons are shown, and the page says moving needs the rank order without a filter

#### Scenario: Two moves at once
- **WHEN** two tabs move items of the same ranked list at the same moment
- **THEN** both moves apply one after the other and the ranks stay 1 to N with no gap or repeat

### Requirement: Adding to and removing from a ranked list keep the ranking
A title added to a ranked list, alone or in bulk, SHALL get the next rank after the last, in the order added. Removing items SHALL close the gaps without changing the relative order of the rest.

#### Scenario: Add
- **WHEN** the user adds "Prometheus" to a ranked list of 5
- **THEN** it is at rank 6

#### Scenario: Remove
- **WHEN** the user removes the title at rank 2 of 5
- **THEN** the others are ranked 1 to 4 in the same order

### Requirement: List tools keep the ranking
Duplicating a ranked list SHALL produce a ranked list with the same order. Merging a list into a ranked list SHALL add the titles the target lacks after its last rank, in the source's shown order.

#### Scenario: Duplicate
- **WHEN** the user duplicates a ranked list
- **THEN** the copy is ranked, in the same order

#### Scenario: Merge into a ranked list
- **WHEN** the user merges a list holding "Alien" and "Heat" into a ranked list of 5 that already has "Alien"
- **THEN** "Heat" is at rank 6 and "Alien" keeps its rank

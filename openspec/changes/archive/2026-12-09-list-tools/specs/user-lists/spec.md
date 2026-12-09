## ADDED Requirements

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
A movie detail page SHALL offer "Save collection as list" when the movie belongs to a TMDB collection. It SHALL create a list named after the collection holding the collection's movies in release order (undated movies last). A failure to load the collection SHALL be reported and SHALL create no list.

#### Scenario: Save a series
- **WHEN** the user saves the collection of a movie that belongs to a five-film series
- **THEN** a new list named after the collection holds the five films, oldest first

#### Scenario: Movie without a collection
- **WHEN** the movie belongs to no collection
- **THEN** the action is not shown

#### Scenario: Collection unavailable
- **WHEN** loading the collection fails
- **THEN** an error is shown and no list is created

### Requirement: List tools report what they did
Every list tool SHALL report, after it finishes, how many titles were added, how many were already in the list, and how many didn't fit a limit. When adding titles fails after the list was created, the message SHALL name the created list and say that some titles were not added; the list SHALL be kept. A list tool's dialog SHALL hold (no close) while it runs, and the run SHALL end without writing to another account if the user signs out meanwhile.

#### Scenario: Bulk add fails after create
- **WHEN** the list is created and its bulk add request fails
- **THEN** the message names the new list and says titles weren't added
- **AND** the new list is shown in Lists

#### Scenario: Sign-out during a run
- **WHEN** the user signs out while a Save as list run is adding items
- **THEN** no further items are written and no message is shown

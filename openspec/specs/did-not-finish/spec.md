# did-not-finish Specification

## Purpose

Gives titles a user started and abandoned their own shelf, so they stay out of the watched history and Stats and are never recommended again.

## Requirements

### Requirement: A title can be put on the Didn't finish shelf
Movie and TV detail pages SHALL offer "Didn't finish" when the title is not watched and not already on the shelf, and "Remove from Didn't finish" when it is on it. Its dialog SHALL offer to remove the title from the watchlist too, checked when the title is on the watchlist. The shelf entry SHALL store the title, poster, TMDB score and the time it was added. Success SHALL show only after the server accepted it.

#### Scenario: Abandon a watchlist title
- **WHEN** the user marks a watchlist title "Didn't finish" with the watchlist option left checked
- **THEN** the title is on the shelf and no longer on the watchlist

#### Scenario: Watched title
- **WHEN** a title is watched
- **THEN** the detail page doesn't offer "Didn't finish"
- **AND** the server refuses a shelf add for it with a 400 saying it is watched

### Requirement: The shelf has its own page
The app SHALL show the shelf on its own page, linked from the Watched page with the shelf's count, with the shared search, type filter and sort, a remove action per title, and the standard loading, error, empty and content states.

#### Scenario: Empty shelf
- **WHEN** the shelf is empty
- **THEN** the page says nothing is on it and how to add a title

### Requirement: A title is never both watched and on the shelf
Marking a title watched by any path (detail page, card, bulk selection, CSV or backup import) SHALL remove it from the shelf in the same transaction. A shelf add or shelf bulk import SHALL skip titles that are watched, counting them as skipped.

#### Scenario: Finishing after all
- **WHEN** a shelf title is marked watched
- **THEN** it leaves the shelf and appears in Watched

#### Scenario: Restore with both
- **WHEN** a backup holds a title both in watched and on the shelf
- **THEN** after the restore it is watched and not on the shelf

### Requirement: Shelf titles are never recommended
Recommendations SHALL exclude every shelf title from every section, and a shelf title SHALL never seed a section, even when the user rated it above 4. Adding a title to the shelf or removing it SHALL schedule a recommendations refresh.

#### Scenario: Highly rated but abandoned
- **WHEN** the user rated a title 8 and then put it on the shelf
- **THEN** no "Because you rated" section is built from it after the next refresh

#### Scenario: Excluded from candidates
- **WHEN** a shelf title would appear in a recommendation section
- **THEN** it is left out of that section

### Requirement: Shelf titles don't count as watched
Stats, the rate queue and every "is this watched" check SHALL ignore the shelf.

#### Scenario: Stats
- **WHEN** a title is on the shelf
- **THEN** it is not counted in Stats' watched totals or hours

### Requirement: The shelf has a size limit and a bulk import
A user SHALL be able to keep at most 20,000 titles on the shelf; a single add past it SHALL be refused with a message naming the limit, and a bulk import SHALL fill up to it and report the rest as over the limit. The bulk import SHALL be create-only and all-or-nothing per request, like the other collections.

#### Scenario: Shelf full
- **WHEN** the shelf holds 20,000 titles and the user adds another
- **THEN** the server answers 400 naming the limit

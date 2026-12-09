# watchlist-pins Specification

## Purpose

Lets a user pin the watchlist titles they want to watch next so they stay at the top of the Watchlist page, whatever the sort.

## Requirements

### Requirement: Watchlist titles can be pinned and unpinned
Each Watchlist card SHALL have a pin button named for its title ("Pin: <title>", or "Unpin: <title>" when pinned). Pinning SHALL record the time of pinning; unpinning SHALL clear it. The change SHALL show only after the server accepted it, and a failure SHALL be reported and leave the card as it was.

#### Scenario: Pin a title
- **WHEN** the user pins a watchlist title
- **THEN** the title appears in the Pinned band and its button reads "Unpin: <title>"

#### Scenario: Pin fails
- **WHEN** the pin request fails
- **THEN** an error is shown and the title stays unpinned

### Requirement: Pinned titles are shown first
The Watchlist page SHALL show a Pinned band above the grid holding every pinned title that passes the current search, type filter and watched-status filter, most recently pinned first, regardless of the chosen sort. The grid below SHALL hold the remaining titles under the chosen sort and pagination. The band SHALL be hidden when no shown title is pinned.

#### Scenario: Sort doesn't move pins
- **WHEN** three titles are pinned and the user sorts by title
- **THEN** the three stay in the Pinned band in pin order and the grid is sorted by title

#### Scenario: Filter applies to pins
- **WHEN** a pinned movie exists and the type filter is set to TV
- **THEN** the pinned movie is not shown

### Requirement: At most 50 titles can be pinned
A user SHALL be able to pin at most 50 watchlist titles. Pinning another SHALL be refused with a message naming the limit. Unpinning SHALL always be allowed.

#### Scenario: Limit reached
- **WHEN** 50 titles are pinned and the user pins another
- **THEN** the server answers 400 naming the 50-pin limit and nothing changes

### Requirement: Pins go with their watchlist entry
Removing a title from the watchlist SHALL remove its pin. Clearing the watchlist or the whole library SHALL remove every pin.

#### Scenario: Remove a pinned title
- **WHEN** a pinned title is removed and later added again
- **THEN** it comes back unpinned

## MODIFIED Requirements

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

## ADDED Requirements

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

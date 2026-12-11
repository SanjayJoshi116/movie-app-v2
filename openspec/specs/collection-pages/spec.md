# collection-pages Specification

## Purpose

Defines the collection page for a movie franchise: its parts in release order, which ones the user has seen, and adding the unseen released parts to the watchlist at once, so a user can follow a series without checking each movie.

## Requirements

### Requirement: A collection page lists its movies in release order
The app SHALL provide a page at `/collection/:id` showing the collection's name and its movies in release order, undated movies last. Each movie SHALL link to its detail page, SHALL be marked when the user has watched it, and SHALL be marked upcoming when its release date is after the device's today or unknown. The page SHALL show how many of the released movies the user has watched, as "N of M seen". A movie detail page for a movie in a collection SHALL link to that collection's page.

#### Scenario: Partly seen series
- **WHEN** the user has watched 2 of a collection's 3 released movies and a fourth is dated next year
- **THEN** the page shows "2 of 3 seen", two seen marks, and the fourth movie marked upcoming

#### Scenario: From a movie
- **WHEN** the user opens a movie that belongs to a collection
- **THEN** its detail page shows a link naming the collection, which opens the collection page

#### Scenario: Invalid or missing collection
- **WHEN** the user opens `/collection/abc`, or TMDB has no collection with that id
- **THEN** the not-found state is shown

#### Scenario: Load failure
- **WHEN** loading the collection fails for another reason
- **THEN** the page shows an error with Retry

### Requirement: Unseen parts can be added to the watchlist at once
The collection page SHALL offer "Add unseen to watchlist", which adds every released movie of the collection that is neither watched nor on the watchlist, in one bulk write, and then reports how many were added, already present and over the watchlist limit. The action SHALL be disabled when there is nothing to add and SHALL NOT run twice at once.

#### Scenario: Add the rest
- **WHEN** the user has watched 2 of 5 released parts, one other is on the watchlist, and they choose "Add unseen to watchlist"
- **THEN** the remaining 2 parts are added to the watchlist and the report says 2 added

#### Scenario: Nothing left
- **WHEN** every released part is watched or on the watchlist
- **THEN** the action is disabled

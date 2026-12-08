# tmdb-library-import Specification

## Purpose

Lets a user who connected their TMDB account bring that account's ratings and watchlist into their CINE DB library, without the TMDB session ever leaving the server.

## Requirements

### Requirement: The server reads a connected account's TMDB library a page at a time
The system SHALL let a signed-in user with a connected TMDB account read
that account's rated movies, rated TV shows, movie watchlist and TV
watchlist, one page per request, each answer giving the page number, the
total number of pages and the page's titles. The TMDB session SHALL be used
only on the server and SHALL NOT appear in any response or log line. A user
SHALL only ever read the account of their own stored connection.

#### Scenario: A page of rated movies
- **WHEN** a connected user asks for page 1 of their rated movies
- **THEN** the answer lists those titles with id, media type, title, poster,
  TMDB score and the user's own rating, plus the page count

#### Scenario: A page of the watchlist
- **WHEN** a connected user asks for a page of their TV watchlist
- **THEN** the answer lists those shows without a user rating

#### Scenario: Unknown kind or page
- **WHEN** the request names a kind that isn't one of the four, or a page
  that isn't a positive whole number
- **THEN** the answer is a `400`

#### Scenario: Not signed in
- **WHEN** the request carries no valid sign-in
- **THEN** it is refused as unauthorized

### Requirement: Titles the library can't accept are left out of a page
The system SHALL return only titles the library's import accepts: a whole
positive id, movie or TV, and for rated kinds a rating between 0.5 and 10 in
half steps. An entry that fails these SHALL be dropped from the page without
failing it, and a missing score or poster SHALL be returned as none.

#### Scenario: An odd rating
- **WHEN** TMDB lists a rated title whose rating isn't a half step between
  0.5 and 10
- **THEN** that title is left out and the rest of the page is returned

#### Scenario: A malformed list
- **WHEN** TMDB's answer has no usable list of results
- **THEN** the request is reported as a TMDB failure, not as an empty page

### Requirement: Reading the TMDB library fails clearly and within a bound
Each request SHALL answer within a fixed time bound below the server's
request timeout. When the user has no connection, or TMDB no longer accepts
it, the answer SHALL say to connect TMDB first, and a refused session SHALL
mark the connection as needing reconnect. Any other TMDB failure SHALL be
reported generically without TMDB's own error text. Requests SHALL be rate
limited per user.

#### Scenario: Not connected
- **WHEN** a user without a TMDB connection asks for a page
- **THEN** the answer says to connect TMDB first and no TMDB call is made

#### Scenario: Session refused
- **WHEN** TMDB refuses the stored session
- **THEN** the answer says to connect TMDB first and the connection is
  marked as needing reconnect

#### Scenario: TMDB slow
- **WHEN** TMDB doesn't answer
- **THEN** the request ends with a gateway error within the time bound

#### Scenario: Too many requests
- **WHEN** a user exceeds the per-user rate for this endpoint
- **THEN** the answer is `429` with a `Retry-After`

### Requirement: The import adds and never overwrites
The app SHALL offer a connected user an import that reads all four kinds,
shows how many ratings and watchlist titles were found before anything is
written, and on confirmation adds them to the ratings and the watchlist. A
title already rated or already on the watchlist SHALL be left unchanged.
Imported ratings SHALL NOT be sent back to TMDB, and rated titles SHALL NOT
be marked as watched. The result SHALL report how many were added, how many
were already present and how many were not added because a library limit was
reached.

#### Scenario: First import
- **WHEN** a user with an empty library imports 40 TMDB ratings and 15
  watchlist titles
- **THEN** 40 ratings and 15 watchlist entries exist, none is marked
  watched, no rating is sent to TMDB, and the summary reports 55 added

#### Scenario: Importing twice
- **WHEN** the same import is run again
- **THEN** nothing changes and the summary reports all as already present

#### Scenario: A local rating differs
- **WHEN** a title is rated 6 in the app and 9 on TMDB
- **THEN** the app's rating stays 6 after the import

#### Scenario: Cancelled before confirming
- **WHEN** the user closes the summary without confirming
- **THEN** nothing is added

### Requirement: The import reads at a steady pace and survives hiccups
The import SHALL read pages no faster than the endpoint's rate allows, SHALL
wait out a rate-limit answer for the time it states, and SHALL write nothing
when reading failed, offering to retry from where it stopped. It SHALL end
without writing when the user signs out or the account changes while it
runs, and the dialogs that started it SHALL NOT be closable while it writes.

#### Scenario: Rate limited while reading
- **WHEN** a page request is answered `429` with a `Retry-After`
- **THEN** the import waits that long and continues

#### Scenario: A page fails
- **WHEN** a page request fails with a gateway error
- **THEN** the import stops, says so, writes nothing and offers Retry

#### Scenario: Signed out during the import
- **WHEN** the user's session ends while the import is running
- **THEN** no further request is made and nothing is written to another
  account

### Requirement: The import is offered where the connection is made
After a successful TMDB connect the app SHALL offer the import once, and
Edit Profile SHALL offer it whenever the connection is healthy. It SHALL NOT
be offered for a connection that needs reconnecting or doesn't exist.

#### Scenario: Right after connecting
- **WHEN** a user completes the TMDB connect flow
- **THEN** the app offers to import their TMDB ratings and watchlist, and
  declining leaves the library unchanged

#### Scenario: Later, from Edit Profile
- **WHEN** a connected user opens Edit Profile
- **THEN** an "Import from TMDB" action is available

#### Scenario: Connection needs reconnecting
- **WHEN** the connection is marked as needing reconnect
- **THEN** the import action is not offered

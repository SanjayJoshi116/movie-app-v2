# tmdb-rating-push Specification

## Purpose

Lets a user with a connected TMDB account send the ratings they already have in the app to TMDB, so ratings made before connecting or while the connection was broken reach their TMDB account.

## Requirements

### Requirement: The push sends only ratings TMDB is missing or holds differently
Before sending anything, the app SHALL read the connected account's rated movies and rated TV from TMDB and SHALL send only app ratings whose title TMDB has no rating for, or rates with a different score. It SHALL show how many ratings will be sent before the user starts, and "already in sync" when there are none. It SHALL NOT delete or change a TMDB rating for a title the app has no rating for.

#### Scenario: Partly synced account
- **WHEN** the app holds 120 ratings, TMDB holds 100 of them with the same score and 5 with a different score
- **THEN** the app offers to send 25 ratings

#### Scenario: TMDB has extra ratings
- **WHEN** TMDB rates a title the app has no rating for
- **THEN** that TMDB rating is left as it is

#### Scenario: Nothing to send
- **WHEN** every app rating is on TMDB with the same score
- **THEN** the dialog says the ratings are already in sync and sends nothing

### Requirement: The server sends the stored rating within a bounded request
The push endpoint SHALL accept at most 2 titles per request and SHALL send, for each, the rating stored in the app at that moment (never a score from the request), under the same per-title lock as rating writes and within the per-call TMDB deadline. A title the user no longer rates SHALL be skipped. The total TMDB time of one request SHALL stay within the endpoint time budget. The endpoint SHALL require a usable stored connection and SHALL answer 409 without one.

#### Scenario: Rating changed during the push
- **WHEN** the user re-rates a title from 6 to 8 while a push of that title is queued
- **THEN** TMDB ends with 8

#### Scenario: Rating deleted during the push
- **WHEN** a title queued for the push is unrated before its request runs
- **THEN** it is counted as skipped and nothing is sent for it

#### Scenario: Not connected
- **WHEN** the account has no usable TMDB connection
- **THEN** the endpoint answers 409 and sends nothing

#### Scenario: Too many titles
- **WHEN** a request names more than 2 titles, or an invalid id or type
- **THEN** the endpoint answers 400 and sends nothing

### Requirement: A refused session stops the push and asks for a reconnect
When TMDB refuses the user's session during a push, the server SHALL mark the connection as needing a reconnect and answer 409, and the app SHALL stop the run and say the TMDB connection needs reconnecting. A refused server key SHALL NOT mark the connection.

#### Scenario: Session revoked on TMDB
- **WHEN** the user revoked the app's access on TMDB and starts a push
- **THEN** the run stops, Edit Profile shows "Reconnect TMDB", and no further requests are sent

### Requirement: The push runs at a steady pace and reports its outcome
The app SHALL send push requests at most one per second, SHALL wait out a 429 using its Retry-After and resume from the title it stopped at, and SHALL show progress while running. The dialog SHALL hold while running, and the run SHALL end silently if the user signs out. At the end it SHALL report how many ratings were sent, skipped and failed; a failed title SHALL NOT stop the rest.

#### Scenario: Rate limited
- **WHEN** a push request answers 429 with Retry-After 20
- **THEN** the app waits 20 seconds and resends the same titles

#### Scenario: TMDB fails for one title
- **WHEN** TMDB times out for one title
- **THEN** that title counts as failed and the run continues

#### Scenario: Sign-out mid-run
- **WHEN** the user signs out during the push
- **THEN** no further push requests are sent and no message is shown

### Requirement: The push is offered where the connection is managed
Edit Profile's TMDB section SHALL offer the push whenever the account is connected and doesn't need a reconnect, beside the existing TMDB import.

#### Scenario: Needs reconnect
- **WHEN** the connection is marked as needing a reconnect
- **THEN** the push is not offered and "Reconnect TMDB" is shown instead

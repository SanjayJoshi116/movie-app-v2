# finish-show Specification

## Purpose

Offers to move a TV show into the Watched history once the user's episode progress reaches the final episode of a show that has ended, so finished shows stop sitting in progress forever.

## Requirements

### Requirement: Reaching the final episode of an ended show offers Mark as watched
On a TV show's detail page, when the user's saved episode progress equals the show's last aired episode (same season and episode number), the show's status is Ended or Canceled, and the show is not in the Watched history, the page SHALL offer to mark the show watched. The offer SHALL appear after a progress save that reaches that episode and when the page opens with progress already there. It SHALL NOT appear for a show with any other status, when the last aired episode is unknown, or while progress is loading or failed to load.

#### Scenario: Finishing with Next Episode
- **WHEN** a user at S05E15 of an ended show whose last aired episode is S05E16 presses Next Episode and the save succeeds
- **THEN** the page offers "Mark as watched?" for the show

#### Scenario: Show still airing
- **WHEN** the user's progress reaches the last aired episode of a show whose status is Returning Series
- **THEN** no offer is shown

#### Scenario: Already watched
- **WHEN** the show is already in the Watched history
- **THEN** no offer is shown

#### Scenario: Opening a finished show
- **WHEN** the user opens an ended show's page with progress already at its last aired episode and the show isn't watched
- **THEN** the offer is shown once the progress has loaded

### Requirement: Accepting goes through the Mark as Watched dialog
Accepting the offer SHALL open the Mark as Watched dialog for the show, with its usual prefilled series runtime and platform choices. The show SHALL be marked watched only when that dialog's save succeeds; cancelling the dialog SHALL leave the show unwatched. Episode progress SHALL NOT be changed by either outcome.

#### Scenario: Accept and save
- **WHEN** the user accepts the offer and saves the dialog
- **THEN** the show is in the Watched history, the offer is gone, and the progress still reads the final episode

#### Scenario: Accept and cancel
- **WHEN** the user accepts the offer and cancels the dialog
- **THEN** the show stays unwatched

### Requirement: Declining lasts for the page visit
Declining the offer SHALL hide it until the user leaves the page. Nothing SHALL be stored, so opening the show again later SHALL offer it again while the conditions hold.

#### Scenario: Not now
- **WHEN** the user picks Not now
- **THEN** the offer disappears and does not return while the page stays open

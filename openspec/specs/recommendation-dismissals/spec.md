# recommendation-dismissals Specification

## Purpose

Lets a user tell For You not to recommend a title again, without marking it watched or rating it, and take that back later.

## Requirements

### Requirement: A recommended title can be dismissed
Each For You and personalized recommendation card SHALL offer a "Don't recommend" action named for its title. Dismissing SHALL store the title for the user and, once the server accepted it, remove the card from the page. A failure SHALL be reported and leave the card shown. The success message SHALL offer Undo, which takes the dismissal back and shows the card again where it was. Followed-people cards SHALL NOT offer the action.

#### Scenario: Dismiss
- **WHEN** the user picks Don't recommend on a card and the request succeeds
- **THEN** the card leaves its section

#### Scenario: Undo
- **WHEN** the user picks Undo in the success message
- **THEN** the dismissal is removed and the card is shown again in its section

#### Scenario: Dismiss fails
- **WHEN** the dismiss request fails
- **THEN** an error is shown and the card stays

### Requirement: Dismissed titles are never recommended
A dismissed title SHALL NOT appear in any For You or personalized section, whether the stored recommendations were computed before or after the dismissal. Dismissing SHALL NOT schedule a recommendation refresh and SHALL NOT change the watched history, the watchlist, ratings, notifications or the taste the recommendations are computed from.

#### Scenario: Stored before the dismissal
- **WHEN** a dismissed title is still in the stored recommendations and the user reloads For You
- **THEN** it isn't shown

#### Scenario: Later refresh
- **WHEN** TMDB returns a dismissed title for a section in a later refresh
- **THEN** the section shows another title in its place

### Requirement: Dismissed titles can be reviewed and shown again
For You SHALL offer a list of dismissed titles, most recently dismissed first, loaded only when the user opens it, each with a "Show again" action named for its title. Showing a title again SHALL take effect only after the server accepted it; the title SHALL then be eligible for recommendations again. The list SHALL follow the load, error and empty-state rules of other loads.

#### Scenario: Show again
- **WHEN** the user picks Show again on a dismissed title
- **THEN** it leaves the list and can be recommended again

#### Scenario: Backup restored while For You is open
- **WHEN** the user dismissed a title on For You, then restores a backup without leaving the page
- **THEN** the dismissed title stays hidden

### Requirement: At most 5,000 titles can be dismissed
The system SHALL limit each account to 5,000 dismissed titles. Dismissing a title already dismissed SHALL succeed without a second entry. Dismissing past the limit SHALL be refused with a message naming the limit.

#### Scenario: Limit reached
- **WHEN** a user with 5,000 dismissed titles dismisses another
- **THEN** the request is refused with a message saying at most 5,000 titles can be hidden from For You, and the card stays

#### Scenario: Dismiss twice
- **WHEN** a user dismisses a title already dismissed
- **THEN** the request succeeds and the title is stored once

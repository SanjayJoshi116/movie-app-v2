# notification-mutes Specification

## Purpose

Lets a user drop a single title from their notifications and "New from" sections for good, and undo that later, for noise that role scopes don't remove.

## Requirements

### Requirement: A title can be muted from the bell and from New from
Each notification item and each "New from {name}" card SHALL offer a "Not interested" action named for its title. Muting SHALL store the title for the user and, once the server accepted it, remove it from the bell and from every "New from" section, whichever followed person it comes through. A failure SHALL be reported and leave the item shown. The success message SHALL offer Undo, which unmutes the title.

#### Scenario: Mute a cameo
- **WHEN** the user picks Not interested on a bell item for a documentary and the request succeeds
- **THEN** the item leaves the bell and doesn't appear in any "New from" section

#### Scenario: Two followed people
- **WHEN** a muted title is also a new credit of another followed person
- **THEN** it still doesn't appear

#### Scenario: Undo
- **WHEN** the user picks Undo in the success message
- **THEN** the title is unmuted and appears again at the next refresh

#### Scenario: Mute fails
- **WHEN** the mute request fails
- **THEN** an error is shown and the item stays

### Requirement: Muted titles stay out of notifications
A muted title SHALL NOT count as unread, SHALL NOT be shown in the bell, and SHALL NOT be shown in "New from" sections, however its dates or credits change. For a muted show, episode and season news for that show SHALL NOT be shown either. Muting SHALL NOT change the watched history, the watchlist, ratings or recommendations.

#### Scenario: New credit later
- **WHEN** a muted title gets a new release date that puts it back in the notification window
- **THEN** it still doesn't appear

### Requirement: Muted titles can be reviewed and unmuted
The Following page SHALL list the user's muted titles, most recently muted first, each with an Unmute action named for its title. Unmuting SHALL take effect only after the server accepted it, and the title SHALL then be eligible for notifications again. The section SHALL follow the load, error and empty-state rules of other loads.

#### Scenario: Unmute
- **WHEN** the user unmutes a title on the Following page
- **THEN** it leaves the list and can appear in the bell again

### Requirement: At most 1,000 titles can be muted
A user SHALL be able to mute at most 1,000 titles; muting another SHALL be refused with a message naming the limit. Muting a title that is already muted SHALL succeed without a second entry. Requests SHALL only ever read or change the requesting user's muted titles.

#### Scenario: Limit
- **WHEN** 1,000 titles are muted and the user mutes another
- **THEN** the server answers 400 naming the limit

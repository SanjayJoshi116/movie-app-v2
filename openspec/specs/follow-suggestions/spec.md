# follow-suggestions Specification

## Purpose

Suggests people to follow from the cast of the titles a user has watched, so the follow-based features (the bell, "New from people you follow", the calendar's follow switch) can start without the user finding each person by hand.

## Requirements

### Requirement: The Following page suggests people the user keeps watching
The Following page SHALL show "People you keep seeing": actors among the saved top-billed cast of at least 3 of the user's watched titles, most watched titles first, at most 20. Each suggestion SHALL say how many of the user's watched titles the person is in. A title SHALL count once per person, and only watched titles SHALL count. People the user follows and people the user hid SHALL be left out. Suggestions SHALL come from saved title details only, with no request to TMDB, and SHALL show whether the user follows anyone or not. With no person in 3 or more watched titles, the section SHALL NOT be shown.

#### Scenario: A favourite actor
- **WHEN** the user has watched 14 films whose saved cast includes the same actor, and doesn't follow them
- **THEN** the section offers that actor with "In 14 titles you've watched" (movies and shows both count)

#### Scenario: Already followed
- **WHEN** the user follows the actor in most of their watched films
- **THEN** that actor isn't suggested, and the next one is

#### Scenario: New account
- **WHEN** the user has watched 2 titles
- **THEN** no suggestions section is shown

#### Scenario: Following nobody
- **WHEN** the user follows nobody and has a large watched history
- **THEN** the suggestions are shown with the page's empty state

### Requirement: Following a suggestion uses the acting scope
Following a suggested person SHALL create the follow with the Acting scope. The person SHALL leave the suggestions only once the follow succeeded; a failure SHALL be reported and keep them suggested.

#### Scenario: Follow from the suggestions
- **WHEN** the user taps Follow on a suggested actor and the request succeeds
- **THEN** the actor is followed with scope Acting, appears under Following, and leaves the suggestions

### Requirement: A suggestion can be hidden for good
Each suggestion SHALL offer "Not interested", which hides the person from the suggestions on every device, with Undo. The page SHALL list the hidden people, and each SHALL be restorable. Following a hidden person by other means SHALL work as usual. A user SHALL be able to hide at most 1,000 people.

#### Scenario: Hide and undo
- **WHEN** the user picks "Not interested" on a suggested actor and then Undo
- **THEN** the actor is suggested again

#### Scenario: Hidden on another device
- **WHEN** the user hides an actor on their phone and opens the Following page on their laptop
- **THEN** the actor isn't suggested there either

#### Scenario: Restore from the list
- **WHEN** the user restores a hidden actor from the hidden list
- **THEN** the actor can be suggested again

### Requirement: Hidden suggestions belong to the account
The hidden people SHALL be visible and changeable only by their owner, SHALL be removed by clearing the library and by deleting the account, SHALL be named in the Danger Zone's description of what clearing removes, and SHALL stay in step across open tabs.

#### Scenario: Clear the library
- **WHEN** the user clears their library
- **THEN** no person is hidden any more

#### Scenario: Another tab
- **WHEN** the user hides an actor in one tab while the Following page is open in another
- **THEN** the other tab stops suggesting the actor

### Requirement: Suggestions show the person's photo when it is saved
A suggestion SHALL show the person's TMDB profile photo when the saved title details hold it, and the standard placeholder otherwise. Title details saved from now on SHALL keep the photo path of each top-billed cast member.

#### Scenario: Details saved before this change
- **WHEN** a suggested actor appears only in title details saved before this change
- **THEN** the card shows the placeholder, and the photo once those details are refreshed

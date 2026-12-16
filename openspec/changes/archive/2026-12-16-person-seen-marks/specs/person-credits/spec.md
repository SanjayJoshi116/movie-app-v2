## ADDED Requirements

### Requirement: Credits show what the user has seen
Every credit card on a person page SHALL say "Seen" when the title is in the user's watched history, as visible text that is part of the card's name. The Movies tab SHALL show how many of the person's released films the user has watched, as "N of M seen". The Crew tab SHALL show the same for the films the person directed, when there are any released ones, and SHALL name them as directed. A film SHALL count once however many roles or jobs the person had on it. A film with no date or a date after the device's today SHALL NOT be counted. TV credits SHALL be marked but not counted. Marks and counts SHALL NOT be shown before the watched history has loaded, nor after it failed to load, and SHALL follow changes to it without a reload.

#### Scenario: Director
- **WHEN** a person directed 10 released films and one dated next year, and the user has watched 7 of the released ones
- **THEN** the Crew tab says 7 of 10 directed films are seen, and those 7 cards say "Seen"

#### Scenario: Director who also produces
- **WHEN** the same person is credited only as producer on 25 other films
- **THEN** those films don't change the directed count, and the ones the user watched are still marked "Seen"

#### Scenario: Two roles in one film
- **WHEN** an actor is credited with two characters in a film the user has watched
- **THEN** the film counts once in the Movies tab

#### Scenario: TV credits
- **WHEN** the user has watched one of a person's shows
- **THEN** its card in the TV Shows tab says "Seen", and the tab shows no count

#### Scenario: Watched history not loaded
- **WHEN** the watched history is loading or failed to load
- **THEN** the page shows its credits with no marks and no counts

#### Scenario: Nothing seen yet
- **WHEN** the user has watched none of an actor's 12 released films
- **THEN** the Movies tab says 0 of 12 seen

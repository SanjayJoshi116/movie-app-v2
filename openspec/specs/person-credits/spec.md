# person-credits Specification

## Purpose

Defines which credits a person page lists, so actors, directors, writers and other crew all show the work they are known for, in a predictable order.
## Requirements
### Requirement: Person pages list crew credits in their own tab
A person page SHALL list the person's acting credits in "Movies" and "TV Shows" tabs and their crew credits (directing, writing, producing and every other job, movies and TV together) in a "Crew" tab. A tab SHALL be shown only when it has at least one credit. In the Crew tab a title SHALL appear once per media type, with all of the person's jobs on it joined in its subtitle. Each crew card SHALL open the right movie or TV page.

#### Scenario: Director's page
- **WHEN** the user opens the page of a person known for directing who has a few acting cameos
- **THEN** a "Crew" tab lists the titles they directed with "Director" in each subtitle

#### Scenario: Several jobs on one title
- **WHEN** a person is credited as Director and Writer on the same film
- **THEN** that film appears once in the Crew tab with both jobs in its subtitle

#### Scenario: Crew-only person
- **WHEN** a person has crew credits but no acting credits
- **THEN** the page shows the Crew tab and does not say "No credits available"

### Requirement: Credits open on the person's main department, newest first
When no tab is chosen in the URL, the page SHALL open the Crew tab for a person whose known-for department is not acting and who has crew credits, and the first available acting tab otherwise. In every credits tab, titles SHALL be ordered by release or first-air date, newest first, with undated titles last.

#### Scenario: Director opens on Crew
- **WHEN** the user opens a director's page with no tab in the URL
- **THEN** the Crew tab is selected

#### Scenario: Newest first
- **WHEN** a person's movie credits include films from 1999, 2019 and an unreleased film with no date
- **THEN** the tab lists the 2019 film, then the 1999 film, then the undated one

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


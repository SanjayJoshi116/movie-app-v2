## ADDED Requirements

### Requirement: The bell tells about new releases from followed studios
The notifications poll SHALL include, for each followed studio, its movies and TV shows released from 32 days before to 2 days after the device's today, labelled with the studio's name. Titles the user has watched or hidden from notifications SHALL be left out, and a title already shown for a followed person SHALL appear once. Studio items SHALL follow the bell's unread rules: an item shown when the user marked the bell seen SHALL not be unread again.

#### Scenario: New film from a followed studio
- **WHEN** the user follows A24 and A24 released a film 3 days ago that the user hasn't watched
- **THEN** the bell lists that film as "From A24"

#### Scenario: Same title from a person and a studio
- **WHEN** a followed director's new film is also from a followed studio
- **THEN** the bell lists the film once

### Requirement: Studio news fits the existing poll budget
Studio lookups SHALL run within the same poll deadline as person credits and show facts, so a poll's total time limit is unchanged. Each studio's releases SHALL be fetched with at most one TMDB request per media type, cached for 6 hours, and at most 10 uncached studios SHALL be fetched per poll. A failed lookup SHALL NOT be cached and SHALL NOT fail the poll, and a lookup that finishes after the deadline SHALL be used by the next poll.

#### Scenario: Many followed studios
- **WHEN** a user follows 50 studios, none cached
- **THEN** one poll fetches at most 10 of them, answers within the usual time limit, and later polls fetch the rest

#### Scenario: TMDB failure
- **WHEN** TMDB fails for one studio during a poll
- **THEN** the poll still answers with every other item, and that studio is fetched again on the next poll

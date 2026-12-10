## MODIFIED Requirements

### Requirement: A section reserves only the titles it shows
A title SHALL be withheld from later For You or personalized sections only when an earlier section of the same response shows it among its first 12. Titles an earlier section scanned but didn't show first SHALL stay available to later sections' first 12. Within one section a title SHALL appear at most once.

#### Scenario: Loved genre and taste genre share a family
- **WHEN** a user's top loved genre is Drama and Drama is also one of their top genres, and TMDB returns 40 Drama titles the user hasn't seen
- **THEN** "More like what you love" shows 12 of them first and "Based on your taste in Drama" shows up to 12 others first, instead of being dropped

#### Scenario: Two taste clusters share a genre
- **WHEN** two personalized taste clusters both ask TMDB for Drama titles
- **THEN** the second cluster's section can show Drama titles first that the first cluster's section didn't show first

## ADDED Requirements

### Requirement: Sections keep a reserve and can show other titles
Each For You and personalized section SHALL keep, after the titles it shows first, up to 24 more of the candidates it already fetched, in its own ranking order, without any extra request to TMDB. A section with more than 12 titles SHALL offer a "Show others" action, named for its section, that shows the next 12 of its titles, and after the last group the first 12 again. Changing the group SHALL NOT request anything from the server. Search and type filters SHALL apply to all of a section's titles before the 12 are picked.

#### Scenario: Show others
- **WHEN** a section holds 30 titles and the user picks Show others
- **THEN** the section shows titles 13 to 24, and picking it twice more shows 25 to 30 and then 1 to 12

#### Scenario: Small section
- **WHEN** a section holds 9 titles
- **THEN** no Show others action is offered

#### Scenario: Filter across the reserve
- **WHEN** the user filters For You to TV and a section's first 12 are all movies but its reserve holds 5 shows
- **THEN** the section shows those 5 shows

### Requirement: Served sections never repeat a title
When recommendations are served, a title SHALL appear in at most one For You or personalized section, across both answers: each answer SHALL be served knowing which titles the other answer's sections show first. A reserve title that any section shows first SHALL be dropped from the reserve, and a reserve title held by an earlier section's reserve SHALL be dropped from later reserves.

#### Scenario: Reserve title shown elsewhere
- **WHEN** a title is in the genre section's reserve and among the hidden gems section's first 12
- **THEN** the served genre section doesn't hold it

#### Scenario: Personalized reserve title shown first in For You
- **WHEN** a title is in a taste cluster's reserve and among a For You section's first 12
- **THEN** the served personalized answer doesn't hold it in that cluster

### Requirement: A card that leaves a section is replaced from its reserve
When a card leaves a section, because the user dismissed it or because it was removed when served, the section SHALL show the next title from its reserve in its place, if one is left.

#### Scenario: Dismissal filled
- **WHEN** the user dismisses a card in a section that holds 20 titles
- **THEN** the section still shows 12 cards, the 13th title now among them

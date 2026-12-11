## MODIFIED Requirements

### Requirement: A movie's collection can be saved as a list
A collection page SHALL offer "Save collection as list". It SHALL create a list named after the collection holding the collection's movies in release order (undated movies last). A failure to load the collection SHALL be reported and SHALL create no list. A movie detail page SHALL NOT offer the action itself; it SHALL link to the collection page instead when the movie belongs to a TMDB collection.

#### Scenario: Save a series
- **WHEN** the user saves a five-film collection from its collection page
- **THEN** a new list named after the collection holds the five films, oldest first

#### Scenario: Movie without a collection
- **WHEN** the movie belongs to no collection
- **THEN** its detail page shows no collection link

#### Scenario: Collection unavailable
- **WHEN** loading the collection fails
- **THEN** the collection page shows an error and no list can be created from it

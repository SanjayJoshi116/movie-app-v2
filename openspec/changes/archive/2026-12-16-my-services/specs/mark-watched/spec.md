## ADDED Requirements

### Requirement: The user's services come first in the platform list
The Mark as Watched platform list SHALL offer the user's own services that the region has first, those that have the title before those that don't, then the other providers of the region, then "Other". Each service SHALL appear once. With no services saved, the list SHALL be as before. Nothing SHALL be picked for the user.

#### Scenario: Own service without the title
- **WHEN** a user with Netflix and MUBI saved marks a movie watched that streams on Netflix and Hulu
- **THEN** the list reads Netflix, MUBI, Hulu, Other, with nothing picked

#### Scenario: No services saved
- **WHEN** a user who saved no services opens the dialog
- **THEN** the list holds the region's providers of the title and "Other"

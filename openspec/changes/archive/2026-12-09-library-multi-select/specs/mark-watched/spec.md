## ADDED Requirements

### Requirement: Marking several titles watched uses the bulk dialog
Marking a single title watched SHALL keep using the Mark as Watched dialog. Marking a selection of titles watched together SHALL use the bulk dialog instead, which prefills each title's runtime by the same rule as the single dialog (a movie's runtime; for TV, episodes × episode runtime, falling back to the last aired episode's runtime) and records no platform.

#### Scenario: Bulk runtime for a series
- **WHEN** a selected TV show has 20 episodes of 45 minutes
- **THEN** its watched entry records 900 minutes

#### Scenario: Single title unchanged
- **WHEN** the user marks one title watched from its card
- **THEN** the Mark as Watched dialog opens as before

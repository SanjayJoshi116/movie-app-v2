## ADDED Requirements

### Requirement: At most 50 services can be saved
An account SHALL keep at most 50 services. Saving more SHALL be refused with a 400 that names the limit and leave the saved list unchanged. A restore SHALL fill up to the limit and report the rest.

#### Scenario: Too many
- **WHEN** a request would save 51 services
- **THEN** it is refused with the limit named and the saved list is unchanged

#### Scenario: Restore past the limit
- **WHEN** a user with 49 services restores a backup with 3 others
- **THEN** 1 is added and 2 are reported over the limit

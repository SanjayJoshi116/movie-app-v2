## MODIFIED Requirements

### Requirement: A watch is logged with its time zone
When a user marks a title as watched, the entry SHALL record the time zone of
the device that logged it. A bulk-imported entry SHALL record the time zone
supplied for that row, or no time zone when none is supplied or it is
invalid. Entries that existed before zones were
recorded SHALL have no time zone. An entry without one SHALL be given a zone
only by the user's own repair action (`library-repair`), never on its own.

#### Scenario: Marking watched from India
- **WHEN** a user on a device set to `Asia/Kolkata` marks a movie watched
- **THEN** the entry's logged time zone is `Asia/Kolkata`

#### Scenario: Import row with an invalid time zone
- **WHEN** a bulk watched import includes a row whose time zone is `not-a-zone`
- **THEN** the row is imported with no time zone and the rest of the import is unaffected

#### Scenario: Entry without a zone, not repaired
- **WHEN** a user with imported watches that have no time zone uses the app without running the repair
- **THEN** those watches still have no time zone

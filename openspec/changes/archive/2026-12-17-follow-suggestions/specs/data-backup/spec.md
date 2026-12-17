## ADDED Requirements

### Requirement: The backup keeps hidden suggestions
"Export All" SHALL include the people hidden from follow suggestions (person id, name, hidden time) in their own file, and restoring a backup SHALL add them to the account without removing any already hidden, keeping each one's hidden time. A backup without that file SHALL restore as before, and the backup's comparison with the account SHALL count hidden people like the other parts.

#### Scenario: Round trip
- **WHEN** a user who hid two actors from suggestions exports a backup and a new account restores it
- **THEN** the new account has the same two actors hidden

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** it restores as before, and no person is hidden

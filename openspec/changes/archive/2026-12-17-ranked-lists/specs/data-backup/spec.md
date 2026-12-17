## ADDED Requirements

### Requirement: List rankings are in the backup and the list export
The backup SHALL record whether each list is ranked and each item's rank, and restoring it SHALL recreate a ranked list in the same order. A list's own CSV export SHALL carry each item's rank when the list is ranked, and importing that file into a new list SHALL keep the order. A backup or file without ranks SHALL import as an unranked list, as before. Restoring into an existing list SHALL add the missing titles after its last rank without reordering what is there.

#### Scenario: Round trip
- **WHEN** a user with a ranked list exports a backup and a new account restores it
- **THEN** the new account has the list ranked, in the same order

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** its lists restore unranked, newest-added first, as before

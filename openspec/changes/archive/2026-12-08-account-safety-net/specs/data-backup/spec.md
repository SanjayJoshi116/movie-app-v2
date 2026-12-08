## ADDED Requirements

### Requirement: A backup is offered beside destructive account actions
The Danger Zone of Edit Profile SHALL offer to download a full backup before
the user clears their library or deletes their account. That download SHALL
follow the same rule as Export All: when any part of the library failed to
load, no file is saved, the failed parts are named and a retry is offered.
Taking the backup SHALL NOT be required to go on.

#### Scenario: Backup before deletion
- **WHEN** a user opens the Danger Zone and chooses to download a backup
- **THEN** the same backup file as Export All is saved

#### Scenario: A part failed to load
- **WHEN** the user's ratings failed to load and they choose to download a
  backup from the Danger Zone
- **THEN** no file is saved, the notice names ratings and offers a retry

#### Scenario: Going on without a backup
- **WHEN** a user enters their password and confirms deletion without
  downloading a backup
- **THEN** the deletion proceeds

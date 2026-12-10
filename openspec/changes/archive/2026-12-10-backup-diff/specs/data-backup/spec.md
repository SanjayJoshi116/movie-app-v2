## ADDED Requirements

### Requirement: A backup is compared with the library before restoring
After a backup file is read, the restore dialog SHALL compare it with the account's current data and show, for each section the backup carries (watchlist, watched, ratings, Didn't finish, each list, followed people, episode progress, titles hidden from notifications, titles hidden from For You): the entries in the backup that the account doesn't have, one row each; a count of entries the account has that the backup doesn't; and the entries in both whose rating, review or episode position differ. Entries SHALL be matched by title and media type (people by person, shows by show), and backup lists SHALL be paired with the account's lists by the same rule the restore uses. Changed entries SHALL be marked as not restorable, because a restore never updates an existing entry. A Didn't finish entry whose title the account has watched, or that the backup restores as watched, SHALL NOT be offered, because the restore would skip it. Comparing SHALL make no change to the account.

#### Scenario: Titles removed since the backup
- **WHEN** a user's backup has 40 watchlist titles, 3 of which they removed since, and they added 5 new ones
- **THEN** the dialog lists the 3 removed titles under the watchlist and says 5 were added since

#### Scenario: A changed rating
- **WHEN** the backup rates movie 550 a 6 and the account rates it a 9
- **THEN** the dialog shows movie 550 as changed, with both values, and offers no checkbox for it

#### Scenario: A list deleted since the backup
- **WHEN** the backup has a list "Noir" that the account no longer has
- **THEN** the dialog shows "Noir" as missing with all its items

#### Scenario: Shelf title already watched
- **WHEN** the backup has movie 550 on the Didn't finish shelf and the account has it watched
- **THEN** the dialog doesn't offer movie 550 under Didn't finish and doesn't count it

#### Scenario: Older backup
- **WHEN** a backup made before the Didn't finish shelf existed is compared
- **THEN** the dialog compares the sections it carries and shows no Didn't finish section

### Requirement: Restore brings back only the picked entries
Each entry the backup has and the account lacks SHALL have a checkbox, picked by default, and each section SHALL offer picking all or none. Restoring SHALL send only the picked entries, with the same values, timestamps, order and result report as a full restore. With every entry picked, the restore SHALL produce the same library as a restore without the comparison. Poster and score lookups SHALL run only for picked entries. A missing list SHALL be restored with its picked items; a missing empty list SHALL be restored when picked. Picked list items SHALL go into the account lists the comparison paired them with; a paired list deleted since the comparison SHALL be created again.

#### Scenario: Restore two of three removed titles
- **WHEN** the user unpicks one of the 3 removed watchlist titles and imports
- **THEN** the other 2 are added with their original added dates, the unpicked one is not, and the report counts 2 added

#### Scenario: Nothing picked in a section
- **WHEN** the user picks none in the ratings section and imports
- **THEN** no rating is sent and the report doesn't list ratings as failed

#### Scenario: A same-name list appears after the comparison
- **WHEN** the comparison paired backup list "Faves" with the account's "Faves", and another tab then creates a second "Faves" before the user restores
- **THEN** the picked titles are added to the list the comparison paired, not the new one, and no list is created

#### Scenario: Everything picked
- **WHEN** the user imports without changing any checkbox
- **THEN** the library ends the same as after a restore of the whole backup

### Requirement: A failed comparison doesn't block a restore
When reading the account's current data fails, the dialog SHALL say so with a Retry action, and SHALL still offer restoring the whole backup, which skips entries that already exist as before. A comparison started before the session ended SHALL be discarded.

#### Scenario: Account read fails
- **WHEN** reading the current watchlist fails while comparing
- **THEN** the dialog shows that the comparison couldn't load, with Retry, and Import restores the whole backup

#### Scenario: Retry succeeds
- **WHEN** the user presses Retry and the read succeeds
- **THEN** the comparison is shown with every missing entry picked

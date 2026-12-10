## ADDED Requirements

### Requirement: The database refuses out-of-range library values
The database SHALL refuse, independently of request validation, a library row whose media type is not movie or tv, whose title, person or show id is not above 0, whose vote average is outside 0 to 10 or not a number, whose rating is outside 0.5 to 10 or not a half-point step, whose watched runtime is negative, whose stored release year is neither unknown nor between 0 and 3000, or whose follow scope is not one of its choices. A write the database refuses SHALL change nothing; in a bulk import it SHALL fail that request's chunk as a whole, as any other failed chunk does.

#### Scenario: A validation slip stores NaN
- **WHEN** a code path writes a vote average of NaN to a watchlist entry without going through the bounded field
- **THEN** the write fails, nothing is stored, and the user's later reads of the watchlist still work

#### Scenario: A rating off the half-point scale
- **WHEN** a code path writes a rating of 7.3
- **THEN** the database refuses the row

#### Scenario: Valid values are unaffected
- **WHEN** a user adds, rates, marks watched or imports titles with valid values, including a score of 0, a rating of 0.5 or 10, a null runtime and an unknown release year
- **THEN** every write succeeds as before

### Requirement: Adding the database rules repairs stored rows first
The upgrade that adds the database rules SHALL first repair rows already stored that would break them, so it never fails on existing data: a vote average outside 0 to 10 or not a number SHALL be clamped into range (not a number becomes 0), a rating SHALL move to the nearest valid half step within 0.5 to 10 (a rating that is not a number SHALL be deleted), a negative runtime SHALL become unknown, an out-of-range release year SHALL become unknown, an unknown follow scope SHALL become `all`, and a row with an impossible media type or id SHALL be deleted.

#### Scenario: Server with an old NaN row upgrades
- **WHEN** a server whose database holds a watched entry with a NaN vote average applies the upgrade
- **THEN** the upgrade completes, the entry's vote average is 0, and the entry is otherwise unchanged

#### Scenario: Clean database
- **WHEN** a database with no violating rows applies the upgrade
- **THEN** no row changes

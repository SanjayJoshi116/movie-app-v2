# library-repair Specification

## Purpose
Lets a user fix stored library rows that an import left incomplete (no poster, no time zone) in one action, instead of opening each title.
## Requirements
### Requirement: Repairs are offered only when needed
Edit Profile's Data & TMDB tab SHALL show a repair section with one entry per problem the library has: titles without a poster, and watches without a time zone. Each entry SHALL say how many are affected. A problem the library doesn't have SHALL NOT be listed, and with none the section SHALL be absent. Nothing SHALL be offered from a collection that hasn't loaded.

#### Scenario: Both problems
- **WHEN** a user with 43 titles without a poster and 2,120 watches without a time zone opens Data & TMDB
- **THEN** the section lists both, with those counts

#### Scenario: Nothing to repair
- **WHEN** every title has a poster and every watch has a time zone
- **THEN** no repair section is shown

#### Scenario: Same title twice
- **WHEN** a title without a poster is on the watchlist and in two lists
- **THEN** it counts once

### Requirement: Missing posters can be looked up at once
The poster repair SHALL look up each title without a poster once, at the same paced rate as an import, showing progress, and SHALL store the found posters on every one of the user's copies of those titles that lacks one. It SHALL NOT change a stored title, date, runtime, rating or review, and SHALL NOT start a recommendations refresh. It SHALL report how many titles got a poster, how many TMDB has none for, and how many couldn't be looked up. Titles still without a poster SHALL stay listed so the user can try again. Found posters SHALL appear on open library pages, in other tabs too, without a page reload. The dialog SHALL NOT be closable while the repair runs, and saving the profile, which closes it, SHALL be unavailable. When none of 50 titles in a row gets an answer from TMDB, the repair SHALL stop and count the titles left as not looked up.

#### Scenario: Found and not found
- **WHEN** the user repairs 43 titles and TMDB has posters for 40
- **THEN** 40 show their posters in the library, and the report says 3 have no poster on TMDB

#### Scenario: Some lookups fail
- **WHEN** 5 of 43 lookups fail because TMDB doesn't answer
- **THEN** the posters found are stored, the report says 5 couldn't be looked up, and the section still offers them

#### Scenario: TMDB is down
- **WHEN** a user repairs 1,000 titles and TMDB answers none of the first 50
- **THEN** the repair stops, and the report says 1,000 titles couldn't be looked up

#### Scenario: Sign-out during a repair
- **WHEN** the session ends while posters are being looked up
- **THEN** nothing more is written and no message is shown to the next account

#### Scenario: Another user's rows
- **WHEN** another user has the same title without a poster
- **THEN** their row is unchanged

### Requirement: Watches without a time zone can be pinned to their current days
The time zone repair SHALL store the device's current time zone on every one of the user's watches that has none, after a confirmation that names the zone and says it can't be undone. A watch that already has a zone SHALL be unchanged, and so SHALL every watch's time. The days those watches are shown on SHALL be the same before and after, on this device. When the request carries no usable time zone the system SHALL refuse and change nothing.

#### Scenario: Pin at home, then travel
- **WHEN** a user on a device set to `Asia/Kolkata` repairs the zones and later opens Stats on a device set to `America/New_York`
- **THEN** the repaired watches are on the same days as before

#### Scenario: Mixed zones
- **WHEN** some of the user's watches were logged in `Europe/London`
- **THEN** those keep `Europe/London`

#### Scenario: No usable zone
- **WHEN** the request's time zone is missing or unknown
- **THEN** the request is refused with an error and no watch changes


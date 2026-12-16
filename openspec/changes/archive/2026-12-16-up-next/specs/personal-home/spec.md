## MODIFIED Requirements

### Requirement: Home shows strips that link onward
The Home page SHALL show, in this order, the strips that have something to show:
- Continue watching: up to 6 shows the user has episode progress for, hasn't marked watched and hasn't put on the Didn't finish shelf, most recently updated first, each showing its tracked season and episode and, when known, how many more episodes have aired or when the next one airs (`up-next`), and linking to that show's page, with a link to Up Next;
- To rate: the number of watched titles without a rating, linking to the rate queue, shown only when that number is above 0;
- New from people you follow: the items the notification bell currently holds, each linking to its title;
- From your watchlist: pinned titles first, newest pin first, then the most recently added titles, up to 8 in all;
- For You: up to 8 titles from the first stored recommendation section, with a link to the For You page;
- On this day: titles watched on today's month and day in an earlier year, where the watch's day is taken in the time zone it was logged in, each labelled with how many years ago.
A strip with nothing to show SHALL NOT be rendered. When every strip is empty, the page SHALL offer ways to start (browse movies, rate titles on the welcome page).

#### Scenario: Show in progress
- **WHEN** the user tracks "Severance" at season 2 episode 5 and hasn't marked it watched
- **THEN** Continue watching shows "Severance" with "S2 E5" and links to its page, and the strip links to Up Next

#### Scenario: Finished show left out
- **WHEN** the user has progress on a show that is marked watched
- **THEN** that show is not in Continue watching

#### Scenario: Nothing to rate
- **WHEN** every watched title has a rating
- **THEN** no To rate strip is shown

#### Scenario: On this day
- **WHEN** today is 2026-12-11 and the user watched "Heat" on 2023-12-11 in their logged zone
- **THEN** On this day lists "Heat" labelled "3 years ago"

#### Scenario: New account
- **WHEN** a user with an empty library opens Home
- **THEN** no strip is shown and the page offers browsing movies and rating titles

#### Scenario: Episodes waiting
- **WHEN** 4 more episodes have aired since the one the user is on
- **THEN** that show's note in Continue watching says 4 more aired

#### Scenario: Status not known
- **WHEN** a show's details couldn't be fetched
- **THEN** the strip still shows it with its tracked episode and no status

#### Scenario: Shelved show
- **WHEN** a show with progress is on the Didn't finish shelf
- **THEN** it is not in Continue watching

# up-next Specification

## Purpose
Tells the user, for every show they are in the middle of, whether there are episodes to watch, when the next one airs, and which shows they seem to have dropped.
## Requirements
### Requirement: Up Next lists every show in progress by status
The app SHALL provide a page at `/up-next` listing every show the user has episode progress for, has not marked watched, and has not put on the Didn't finish shelf. Each show SHALL be in exactly one group:
- Behind: at least one regular episode has aired after the tracked one, and the show isn't stalled;
- Stalled: at least one has aired after the tracked one, the user's progress hasn't changed for 90 days, and the latest episode aired at least 90 days ago;
- On the latest episode: no regular episode has aired after the tracked one, whether or not the tracked one has been watched;
- Other shows: the show's details from TMDB don't say whether an episode has aired after the tracked one (nothing has aired, the latest episode is a special, TMDB doesn't know the show, or the latest episodes aren't out yet on the device's day);
- Not checked yet: the show's details from TMDB haven't arrived.
A show under Other shows SHALL name its next episode's date when TMDB gives one.
A group without shows SHALL NOT be shown. Within a group, the most recently updated show SHALL come first. Each show SHALL name its tracked season and episode and link to its page. "Aired" and "today" SHALL follow the device's day.

#### Scenario: Behind
- **WHEN** a user is on S2 E5 of a show whose latest aired episode is S2 E9
- **THEN** the show is under Behind with 4 more episodes aired

#### Scenario: Across seasons
- **WHEN** a user is on S1 E8 of a show whose first season has 10 episodes, second has 6, and latest aired episode is S3 E2
- **THEN** the show is under Behind with 10 more episodes aired

#### Scenario: Season size unknown
- **WHEN** TMDB gives no episode count for a season between the tracked episode and the latest one
- **THEN** the show is under Behind, with "more episodes aired" and no number

#### Scenario: Episode numbers run on across seasons
- **WHEN** the latest episode is S22 E1155, TMDB counts 67 episodes in season 22, and the user is on S21 E1080
- **THEN** the show is under Behind, with "more episodes aired" and no number

#### Scenario: Whole season not out yet on the device's day
- **WHEN** TMDB lists S2 E8 as the latest episode, dated tomorrow on the device, and the user has reached the end of season 1
- **THEN** the show is under Other shows with that date, and no episode is counted as aired

#### Scenario: Latest episode is a special
- **WHEN** the latest episode is a special and S3 E1 is dated 2027-01-14
- **THEN** the show is under Other shows, with S3 E1 on 14-01-2027

#### Scenario: On the latest episode with a date
- **WHEN** the user is on the latest aired episode and the next one is dated 2027-01-14
- **THEN** the show is under On the latest episode, with S3 E3 on 14-01-2027

#### Scenario: Airs today
- **WHEN** the next episode is dated the device's today
- **THEN** the show says it airs today

#### Scenario: Ended
- **WHEN** the user is on the last episode of a show TMDB lists as ended
- **THEN** the show is under On the latest episode and says it has ended

#### Scenario: Stalled
- **WHEN** a user's progress on a show is 120 days old, with 5 more episodes aired, the latest a year ago
- **THEN** the show is under Stalled

#### Scenario: New season after a long wait
- **WHEN** a user's progress is 400 days old because no episode was waiting, and a new season started last week
- **THEN** the show is under Behind, not Stalled

#### Scenario: Shelved or watched
- **WHEN** a show with progress is on the Didn't finish shelf or marked watched
- **THEN** it isn't listed

### Requirement: Up Next gives no spoilers
Up Next and Home SHALL name episodes by season and episode number only, never by title, overview or image of an episode.

#### Scenario: Next episode known
- **WHEN** TMDB gives the next episode a title
- **THEN** the page shows its number and date, not its title

### Requirement: Up Next loads within a bounded time
Loading the status of shows SHALL take a bounded time whatever the number of shows, and SHALL use details already fetched for the notification bell within their 6-hour lifetime. Details up to 7 days old SHALL be used, for Up Next, Home and the bell, when newer ones can't be fetched. Shows without any SHALL be listed under Not checked yet, with a way to check again, and SHALL NOT make the page fail. Checking again SHALL keep the shows already listed on screen. A failed load SHALL show an error with Retry, and a user tracking no show SHALL see how to start. Results that arrive after sign-out SHALL be dropped.

#### Scenario: Many shows, nothing cached
- **WHEN** a user tracking 60 shows opens the page for the first time
- **THEN** it answers within the time limit with the shows checked so far in their groups and the rest under Not checked yet

#### Scenario: Check again
- **WHEN** the user chooses to check again
- **THEN** more shows move from Not checked yet into their groups

#### Scenario: TMDB down
- **WHEN** TMDB doesn't answer and no details are cached
- **THEN** every show is listed under Not checked yet with its tracked episode

#### Scenario: TMDB down, older details saved
- **WHEN** TMDB doesn't answer and a show's details were fetched yesterday
- **THEN** the show keeps its title, poster and status from those details

#### Scenario: Progress changes elsewhere
- **WHEN** the library is cleared, or another tab changes episode progress, while the page or Home is open
- **THEN** the list reloads

#### Scenario: Nothing tracked
- **WHEN** a user without episode progress opens the page
- **THEN** it explains that tracking a show's episodes puts it here, and links to TV shows


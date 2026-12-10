## ADDED Requirements

### Requirement: The bell tells about new episodes of tracked shows
For each show the user has episode progress on and has not marked watched, the notifications SHALL include a new-episode item when the show's latest aired episode comes after the user's progress (by season, then episode) and aired within the last 30 days of the device's today. The item SHALL name the show and the episode by season and episode number only, never the episode's title or overview, SHALL be dated the episode's air date, and SHALL link to the show's page opened on that episode's season. Only the latest aired episode SHALL be reported per show. A show the user is level with or ahead of SHALL produce no item.

#### Scenario: New episode out
- **WHEN** a user at S03E03 of a show whose latest aired episode is S03E04, aired 2 days ago
- **THEN** the bell shows "<Show>: S3E4 is out", linking to the show page on season 3

#### Scenario: Caught up
- **WHEN** the user's progress is S03E04 and that is the latest aired episode
- **THEN** no new-episode item is shown for that show

#### Scenario: Long behind, nothing recent
- **WHEN** the user is at S01E05 and the show's latest episode aired 200 days ago
- **THEN** no new-episode item is shown

#### Scenario: Watched show
- **WHEN** the show is in the Watched history
- **THEN** no show item is shown for it

### Requirement: The bell tells when a tracked show's next season is dated
For each tracked, unwatched show whose next scheduled episode is the first episode of a season and is dated on or after the device's today, the notifications SHALL include a season item naming the show, the season number and the start date. It SHALL link to the show's page opened on that season. It SHALL disappear once that date has passed.

#### Scenario: Season announced
- **WHEN** TMDB lists S04E01 of a tracked show for a date next month
- **THEN** the bell shows "<Show>: Season 4 starts <date>"

#### Scenario: Mid-season next episode
- **WHEN** the next scheduled episode is S03E05
- **THEN** no season item is shown

### Requirement: Show news has its own unread state
Each show item SHALL be unread until the next mark-seen after it first appears, like a release item. A newer episode of the same show SHALL be a new unread item. Marking seen SHALL record show items from saved show facts only, without calling TMDB.

#### Scenario: Next week's episode
- **WHEN** the user marked "S3E4 is out" seen and S3E5 airs
- **THEN** "S3E5 is out" appears as unread

### Requirement: Show facts are fetched within the poll's existing budget
Show facts SHALL be fetched during the notifications poll, at most 20 uncached shows per poll, among the 500 most recently updated tracked shows, and SHALL share the poll's single time budget with person credit fetches, so the poll's total time bound does not grow. Fetched facts SHALL be saved for every user for a fixed time; a failed fetch SHALL NOT be saved (the next poll retries) and a show TMDB doesn't know SHALL be saved as having no news. A poll cut short by its budget SHALL keep what it fetched.

#### Scenario: Many tracked shows, cold cache
- **WHEN** a user tracks 60 shows with nothing saved
- **THEN** one poll fetches at most 20 of them and still responds within the notifications budget

#### Scenario: Shared facts
- **WHEN** two users track the same show and one user's poll saved its facts
- **THEN** the other user's poll uses them without calling TMDB

#### Scenario: TMDB fails
- **WHEN** the show-details call fails
- **THEN** nothing is saved for that show and the next poll tries again

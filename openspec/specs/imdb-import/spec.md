# imdb-import Specification

## Purpose
Lets a user bring the ratings and watchlist they kept on IMDb into their library from the files IMDb exports.
## Requirements
### Requirement: An IMDb export can be imported
The app SHALL offer "Import from IMDb" in Edit Profile and on the empty library pages. It SHALL read the CSV file IMDb exports, find its columns by name in any order, and let the user say whether it holds ratings or a watchlist, with the likelier one preselected. Before anything is looked up or written it SHALL show how many titles will be imported and how many rows are left out and why, with an estimate of the time. A file without the needed columns SHALL be refused with a message that names what is missing. A bad value in a row SHALL affect that row only.

#### Scenario: Ratings file
- **WHEN** the user picks a ratings export with 300 movies, 40 shows, 25 episodes and 2 games
- **THEN** the dialog says 340 titles will be imported and that 25 episodes and 2 games are left out

#### Scenario: Another site's file
- **WHEN** the user picks a CSV without IMDb ids
- **THEN** the dialog says this isn't an IMDb export and names the missing column, and nothing is imported

#### Scenario: Cancelled
- **WHEN** the user closes the dialog before starting
- **THEN** no title is looked up and nothing is added

### Requirement: Each title is matched by its IMDb id
The import SHALL match each row to the movie or show TMDB has under its IMDb id, using the row's title type when TMDB has both. Titles TMDB doesn't have SHALL be left out and listed by name, and titles TMDB didn't answer for SHALL be counted separately and can be tried again.

#### Scenario: Two results for one id
- **WHEN** TMDB returns a movie and an unrelated show for a row whose type is Movie
- **THEN** the movie is imported

#### Scenario: Unknown to TMDB
- **WHEN** TMDB has nothing for an id
- **THEN** the title isn't added and is listed as not found

#### Scenario: TMDB doesn't answer
- **WHEN** some lookups keep failing
- **THEN** the import goes on with the others and offers to try the failed ones again

### Requirement: The IMDb import adds and never overwrites
Imported ratings SHALL become the user's ratings with their score and the day they were rated, and watchlist rows SHALL join the watchlist with the day they were added. Titles already rated, watched or on the watchlist SHALL stay unchanged there. Ratings SHALL NOT be sent to TMDB. The result SHALL report how many were added, already present, left out, not found and over a limit.

#### Scenario: Existing rating
- **WHEN** a title is rated 6 in the app and 9 in the file
- **THEN** the rating stays 6 and counts as already present

#### Scenario: Importing twice
- **WHEN** the same file is imported again
- **THEN** nothing changes and the result reports every title found as already present

### Requirement: Rated titles are marked watched only on request
For a ratings file the dialog SHALL ask whether the titles should also be marked watched, off by default. When on, each title not watched yet SHALL be marked watched on the day it was rated, and that day SHALL read the same on every device. A row without a usable day SHALL be rated but not marked watched, and counted.

#### Scenario: Off
- **WHEN** the user imports ratings without choosing it
- **THEN** no title is marked watched

#### Scenario: On
- **WHEN** the user chooses it and a movie was rated on 2019-05-04
- **THEN** the movie is watched on 2019-05-04, on a device in any time zone

### Requirement: The IMDb import can be stopped and continued
While it runs, the import SHALL show its progress, keep within the app's TMDB request rate and add titles as it goes. The user SHALL be able to stop it, keeping what was added, and to continue from there while the dialog is open. The dialog, and the one it was opened from, SHALL NOT close while it runs. When the session ends, the import SHALL stop and SHALL write nothing to another account.

#### Scenario: Stop and continue
- **WHEN** the user stops after 600 of 2,000 titles and then continues
- **THEN** the first titles stay in the library and the import goes on without looking them up again, and the titles the continued run adds show in the library without a reload

#### Scenario: Tab closed
- **WHEN** the tab is closed halfway and the user later imports the same file again
- **THEN** every title TMDB has ends up in the library once

#### Scenario: Signed out
- **WHEN** the session ends during the import
- **THEN** no further title is added to any account

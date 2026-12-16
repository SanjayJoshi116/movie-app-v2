## ADDED Requirements

### Requirement: Blank watch runtimes are filled from TMDB
The metadata fill SHALL store a runtime on every watched title that has none: for a movie its runtime, and for a show its number of episodes times the length of an episode, where the length is TMDB's episode run time or, when TMDB lists none, the latest aired episode's runtime. This SHALL be the same rule Mark as Watched uses to prefill the runtime. A runtime already stored on a watch, 0 included, SHALL NOT be changed. When TMDB gives nothing to derive a runtime from, the watch SHALL stay without one, SHALL NOT be given a placeholder, and SHALL NOT be fetched again for its runtime until 30 days after that answer. Titles missing genres, language or year SHALL be filled before titles missing only a runtime. A title fetched only for its runtime SHALL keep its stored genres, language and year whatever TMDB answers, except that missing genres SHALL be filled when the answer has them, and a recommendations refresh SHALL NOT fetch or wait for one. Filling a runtime SHALL NOT start a recommendations refresh.

#### Scenario: Imported movie
- **WHEN** a user imports a watched movie without a runtime, TMDB lists it at 139 minutes, and the background fill completes
- **THEN** the watch has a runtime of 139 minutes

#### Scenario: Show without an episode run time
- **WHEN** a watched show has no runtime, and TMDB lists 10 episodes, no episode run time and a latest episode of 50 minutes
- **THEN** the watch is given 500 minutes

#### Scenario: Runtime the user entered
- **WHEN** a watch has a runtime of 95 minutes entered by the user and TMDB says 139
- **THEN** the watch keeps 95 minutes

#### Scenario: Filled before this change
- **WHEN** a watched title already has its genres, language and year but no runtime
- **THEN** a later fill fetches it once and stores its runtime

#### Scenario: TMDB has no runtime
- **WHEN** TMDB lists a watched title with a runtime of 0
- **THEN** the watch stays without a runtime, and fills during the next 30 days don't fetch it again

#### Scenario: Title removed from TMDB since its genres were stored
- **WHEN** a watched title with genres, language and year but no runtime is fetched, and TMDB answers that it doesn't exist
- **THEN** it keeps its genres, language and year, stays without a runtime, and is not fetched again

#### Scenario: Title missing from TMDB
- **WHEN** a watched title without a runtime is settled as not found on TMDB
- **THEN** it is not fetched for its runtime

## MODIFIED Requirements

### Requirement: Metadata backfill is bounded and single-flight per user
At most one metadata backfill SHALL run per user at a time, with a bounded number of concurrent TMDB requests. Repeated stats requests while a backfill is running SHALL NOT start another one. One background backfill run SHALL fetch at most 500 titles, in batches of at most 100, and SHALL stop after a batch in which a fetch or a store failed. The fill inside a recommendation refresh SHALL fetch at most 100 titles. Titles left over are fetched by later runs. The in-memory record of recent transient failures SHALL be bounded in size.

#### Scenario: Rapid stats reloads
- **WHEN** a user with 200 titles missing metadata requests stats 5 times in a row while the first backfill is still running
- **THEN** only one backfill runs for that user

#### Scenario: Large import of unknown ids
- **WHEN** a user imports 500 watched titles with ids TMDB doesn't know and then opens stats
- **THEN** that backfill run makes at most 500 TMDB requests, all counted against the daily budget

#### Scenario: Library larger than one run
- **WHEN** a user with 1,200 titles missing metadata opens stats on two days, twice a day, each time after the previous backfill finished
- **THEN** all 1,200 titles have their metadata filled

#### Scenario: TMDB fails during a run
- **WHEN** a title's fetch fails in the first batch of a run with 300 titles waiting
- **THEN** that run starts no second batch

### Requirement: One TMDB fetch per title serves metadata and title details
The system SHALL fetch a title's details from TMDB at most once to fill both a watched entry's genres, original language, release year and blank runtime and the title's shared details (genres, top cast, runtime). When fresh shared details that include language and year, and a runtime answer if the entry needs one, exist for a title, filling a watched entry's metadata SHALL copy them without a TMDB request and without using the daily budget; the copied entry SHALL be treated as checked when those details were fetched. When filling a watched entry's metadata does fetch from TMDB, the same answer SHALL also be stored as the title's shared details. A shared not-found answer SHALL settle the watched entry exactly as a not-found answer to its own fetch does. Within one recommendation refresh, a watched title SHALL NOT be fetched twice.

#### Scenario: Recommendations fetched the title first
- **WHEN** a recommendation refresh has fetched details for an imported watched title and the user then opens Stats
- **THEN** the title's genres, language and year are filled from those details with no TMDB request and no budget used

#### Scenario: Stats fetched the title first
- **WHEN** Stats' backfill has fetched an imported watched title and a recommendation refresh runs within the freshness window
- **THEN** the refresh uses the stored details and makes no TMDB request for that title

#### Scenario: One refresh, new import
- **WHEN** a refresh runs for a user who just imported 50 watched titles nobody has fetched
- **THEN** at most 50 title requests are made and at most 50 are taken from the daily budget

#### Scenario: Title missing from TMDB
- **WHEN** the shared details record TMDB answering that a watched title doesn't exist
- **THEN** filling that entry settles it with unknown language and year, and it is not fetched again

#### Scenario: Shared details from before this change
- **WHEN** a title's shared details are fresh but were stored before language and year were kept
- **THEN** the watched entry's metadata is fetched from TMDB as before, and the shared details are updated with language and year

#### Scenario: Shared details with a runtime
- **WHEN** one user's fill has stored a movie's details and another user with the same movie watched, without a runtime, opens Stats within the freshness window
- **THEN** the second user's watch gets its runtime with no TMDB request and no budget used

#### Scenario: Shared details from before runtimes were kept
- **WHEN** a title's shared details are fresh but hold no runtime answer, and the watched entry has no runtime
- **THEN** the title is fetched from TMDB once, and the shared details are updated with the runtime answer

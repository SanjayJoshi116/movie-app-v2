## MODIFIED Requirements

### Requirement: Successful TMDB responses are reused
The TMDB proxy SHALL store each successful (`200`) response and serve it to later identical requests (same path and the same query parameters, in any order) without contacting TMDB, until the entry expires. A served response SHALL have the same status and body TMDB returned, except for a movie or TV detail answer, which is trimmed as the trimming requirement describes, whether served fresh or from the cache. Rate limits SHALL still count every request, whether or not it's served from the cache.

#### Scenario: Repeat request
- **WHEN** two users request `/api/tmdb/movie/550` within a few minutes of each other
- **THEN** TMDB is contacted once, and both receive the same body with status `200`

#### Scenario: Different parameters
- **WHEN** a client requests `discover/movie?page=1` and then `discover/movie?page=2`
- **THEN** each is fetched from TMDB separately

#### Scenario: Same parameters in another order
- **WHEN** a client requests `discover/movie?page=1&language=en-US` and then `discover/movie?language=en-US&page=1`
- **THEN** TMDB is contacted once

## ADDED Requirements

### Requirement: Movie and TV detail answers carry only what the app shows
For a request to a movie or TV detail path (`movie/<id>` or `tv/<id>`, nothing after the id), the proxy SHALL trim TMDB's successful answer before storing or returning it:
- the appended `images` part keeps only its first 10 backdrops, and has no posters and no logos;
- the appended `credits` part keeps only its first 15 cast members, in TMDB's order, and only the crew members whose job is Director;
- the appended `aggregate_credits` part keeps only its first 15 cast members, in TMDB's order, and no crew.

A part the request didn't ask for SHALL stay absent, a part that is not an object (or a list inside it that is not a list) SHALL be passed on as TMDB sent it, and every other part and field SHALL be passed on unchanged. Answers for any other path, and non-`200` answers, SHALL NOT be trimmed.

#### Scenario: Popular movie
- **WHEN** a client requests `movie/550` with `credits` and `images` appended, and TMDB lists 75 cast, 188 crew, 117 backdrops, 165 posters and 79 logos
- **THEN** the answer has 15 cast in TMDB's order, only the crew whose job is Director, 10 backdrops, no posters and no logos, and every other field and part as TMDB sent it

#### Scenario: Long-running show
- **WHEN** a client requests `tv/1396` with `aggregate_credits` and `images` appended, and TMDB lists 348 cast and 91 crew
- **THEN** the answer has 15 cast, no crew, and `created_by` as TMDB sent it

#### Scenario: Cached answer is the trimmed one
- **WHEN** a trimmed detail answer is served again from the cache
- **THEN** it is the same trimmed body, with no second TMDB call

#### Scenario: Other paths untouched
- **WHEN** a client requests `person/287/images` or `tv/1396/season/1`
- **THEN** the answer is TMDB's body unchanged

#### Scenario: Malformed part
- **WHEN** TMDB sends `credits` as `null`, or its `cast` is not a list
- **THEN** that part is passed on as TMDB sent it and the request still succeeds

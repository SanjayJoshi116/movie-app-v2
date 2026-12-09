# tmdb-proxy-cache Specification

## Purpose

Has the server keep successful TMDB proxy responses for a while, so a repeat visit doesn't wait on TMDB again. Defines what is cached, for how long, and what must never be cached or shared between users.

## Requirements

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

### Requirement: Cache lifetimes match how often the data changes
Cached entries SHALL be fresh for a time that depends on the kind of resource, and a request for an entry past that time SHALL go to TMDB again:
- lists that change often (trending, discover, popular, now playing, upcoming, top rated, airing today, on the air, search): about 10 minutes
- genre lists and TMDB configuration: about 24 hours
- everything else, such as a title's or person's details and their sub-resources: about 6 hours

An entry SHALL be kept after its fresh time, so it can still answer when its refetch fails: a search result not at all (only while fresh), any other list for 1 day, and everything else for 7 days after it was fetched. An entry older than that SHALL never be served.

#### Scenario: Trending list ages out
- **WHEN** a trending list was cached more than its fresh time ago
- **THEN** the next request fetches it from TMDB again

#### Scenario: Refetch succeeds
- **WHEN** a detail entry past its fresh time is requested and TMDB answers `200`
- **THEN** the new answer is returned with `X-Cache: MISS` and replaces the saved one

#### Scenario: Too old to serve
- **WHEN** a detail entry was fetched more than 7 days ago, or a discover page more than 1 day ago, and TMDB can't be reached
- **THEN** the request fails as if nothing had been cached

#### Scenario: Search results aren't kept
- **WHEN** a search page was fetched 20 minutes ago and TMDB can't be reached
- **THEN** the request fails as if nothing had been cached

### Requirement: Failures and per-user data are never cached
The proxy SHALL NOT cache any non-`200` response, any request that fails to reach TMDB, or any request whose parameters include a user credential (`session_id` or `guest_session_id`). Such requests SHALL go to TMDB, unless calls to TMDB are paused, and a failure SHALL never replace a saved successful answer.

#### Scenario: TMDB error
- **WHEN** TMDB answers a proxied request with `404` or `5xx`, or the request times out
- **THEN** nothing is cached, any saved answer for that request is kept, and the next identical request goes to TMDB again while calls aren't paused

#### Scenario: Request carrying a session id
- **WHEN** a client sends a proxy request with a `session_id` parameter
- **THEN** the response is neither served from nor stored in the cache

### Requirement: The proxy cache can't disturb other cached state
TMDB proxy entries SHALL be stored apart from the server's other cached state (rate-limit counters, notification and recommendation data). Filling or evicting proxy entries SHALL NOT evict those. The cache's size SHALL be bounded.

#### Scenario: Heavy browsing
- **WHEN** users browse enough distinct titles to reach the proxy cache's size limit
- **THEN** older proxy entries are evicted, and no rate-limit counter is lost

### Requirement: The proxy forwards only plain TMDB paths
The proxy SHALL forward a request only when its TMDB path is one or more segments of letters, digits, `_` and `-`, separated by single `/`. Any other path (one carrying `?`, `#`, `%`, `\`, an empty segment, or a `.` or `..` segment, after URL decoding) SHALL be refused with `400` without contacting TMDB, so what the cache and credential checks see is exactly what goes upstream.

#### Scenario: Encoded query in the path
- **WHEN** a client requests `/api/tmdb/movie/550%3Fsession_id=abc`
- **THEN** the response is `400`, TMDB is not contacted, and nothing is cached

#### Scenario: Dot segments
- **WHEN** a client requests `/api/tmdb/..%2F4%2Flist%2F1`
- **THEN** the response is `400` and TMDB is not contacted

#### Scenario: Ordinary nested path
- **WHEN** a client requests `/api/tmdb/tv/1396/season/1` or `/api/tmdb/watch/providers/regions`
- **THEN** it is forwarded as before

### Requirement: Upstream key and rate-limit answers are translated
When TMDB rejects the server's own credentials (`401` or `403`), the proxy SHALL answer `502` with its usual "TMDB request failed" error, so a client never reads it as its own sign-in expiring. When TMDB answers `429`, the proxy SHALL pass the `429` on with TMDB's `Retry-After` header. Neither is cached.

#### Scenario: Server key rejected
- **WHEN** TMDB answers a proxied request with `401`
- **THEN** the client gets `502`, not `401`

#### Scenario: TMDB rate limit
- **WHEN** TMDB answers `429` with `Retry-After: 7`
- **THEN** the client gets `429` with `Retry-After: 7`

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

### Requirement: A failed refetch answers the last good copy
When the proxy has a saved answer for a request (kept as the lifetimes requirement describes) and the call to TMDB fails because TMDB can't be reached, the call times out, or TMDB answers `5xx`, `429`, `401` or `403`, the proxy SHALL answer the saved copy with status `200` and the header `X-Cache: STALE`. A TMDB `404` or any other `4xx` SHALL be passed on as before. Without a saved copy, the failure SHALL be answered as it was before this requirement. The `X-Cache` header SHALL be readable by cross-origin clients.

#### Scenario: TMDB down, title seen yesterday
- **WHEN** a client requests `movie/550` with the usual appended parts, the saved copy was fetched 20 hours ago, and TMDB can't be reached
- **THEN** the client gets that copy with `200` and `X-Cache: STALE`

#### Scenario: TMDB rate limit with a saved copy
- **WHEN** TMDB answers `429` for a discover page fetched 15 hours ago
- **THEN** the client gets the saved page with `X-Cache: STALE`

#### Scenario: Title removed from TMDB
- **WHEN** TMDB answers `404` for a title that has a saved copy
- **THEN** the client gets the `404`

#### Scenario: Nothing saved
- **WHEN** TMDB can't be reached and the request was never answered before
- **THEN** the client gets `502` as before

### Requirement: Repeated TMDB failures pause calls to TMDB
After 5 proxy calls to TMDB fail by connection error, timeout or a `5xx` answer with no successful call between them, on at least 3 different TMDB paths, the proxy SHALL make no call to TMDB for 30 seconds. Failures of one path alone SHALL NOT pause calls. During the pause, a request with a saved copy SHALL get that copy with `X-Cache: STALE`, and any other request SHALL get `503` with a `Retry-After` header giving the seconds left in the pause and the code `tmdb_unavailable`. After the pause, one request SHALL be sent to TMDB as a test while others are still answered as paused: if it succeeds, calls resume; if it fails the same way, calls pause for another 30 seconds. A `404`, a `429`, a refused server key, a fresh cache hit, a request refused before calling TMDB (invalid path), and a failure of the server's own (a call still waiting for a free connection slot at its deadline, a request that can't be built) SHALL neither count as a failure nor reset the count. A request that can't be built SHALL be answered `502`. Each server process keeps its own pause.

#### Scenario: TMDB unreachable
- **WHEN** five proxy calls in a row, for five different titles, fail to connect to TMDB
- **THEN** the next requests within 30 seconds are answered without calling TMDB: from a saved copy, or with `503`, `Retry-After` and code `tmdb_unavailable`

#### Scenario: TMDB comes back
- **WHEN** the pause has ended and the test request gets a `200` from TMDB
- **THEN** later requests go to TMDB as usual

#### Scenario: Still down
- **WHEN** the test request after the pause times out
- **THEN** calls pause for another 30 seconds

#### Scenario: One broken title doesn't trip it
- **WHEN** TMDB answers `500` ten times in a row for one season page while other requests aren't failing
- **THEN** calls to TMDB are not paused

#### Scenario: Not-found answers don't trip it
- **WHEN** five requests in a row get `404` from TMDB
- **THEN** calls to TMDB are not paused

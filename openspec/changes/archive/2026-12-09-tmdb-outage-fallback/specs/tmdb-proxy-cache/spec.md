## MODIFIED Requirements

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

## ADDED Requirements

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

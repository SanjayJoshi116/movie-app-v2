# input-validation Specification

## Purpose

Guarantees that malformed request input to the backend API is rejected with a `400` and a field-level message. It never causes a server error, and it's never stored in a form that breaks later reads of the user's data.

## Requirements

### Requirement: Malformed input is rejected, never a server error
Every authenticated or public write endpoint SHALL respond to malformed input with `400 Bad Request` and a message identifying the offending field. It SHALL NOT respond with a `5xx`, and SHALL NOT write any data for that request. Malformed input includes wrong JSON types, out-of-range values, over-long strings, unknown enumerated values, and a body that isn't a JSON object where an object is expected.

#### Scenario: Non-object JSON body
- **WHEN** a client sends a JSON array (e.g. `[]`) as the body to login, password-reset request, password-reset confirm, delete account, follow person, episode progress, bulk watched, or TMDB session creation
- **THEN** the response is `400` and nothing is written

#### Scenario: Non-string field value
- **WHEN** a client sends `{"email": 123}` to password-reset request, or `{"uid": 1, "token": 2, "new_password": 3}` to password-reset confirm
- **THEN** the response is `400`, not `500`

### Requirement: Numeric inputs are finite
The system SHALL reject `NaN`, `Infinity` and `-Infinity`, sent as JSON strings or any other form, for every floating-point input, including vote averages and user ratings. A stored row SHALL never contain a non-finite number written through the API.

#### Scenario: NaN vote average
- **WHEN** a signed-in user adds a watchlist item, watched item or list item with `"voteAverage": "NaN"`
- **THEN** the response is `400` naming `voteAverage`, no row is created, and a following GET of that collection returns `200`

#### Scenario: Infinite rating
- **WHEN** a signed-in user submits a rating with `"userRating": "Infinity"`
- **THEN** the response is `400` naming `userRating`

### Requirement: Inputs fit their storage limits
The system SHALL reject any string input longer than the column that stores it, and any integer input outside the range its column can hold. Media, person and show identifiers SHALL be positive integers no larger than 2147483647. Runtime minutes SHALL be non-negative. Season and episode numbers SHALL be between 1 and 2147483647. A rating's review SHALL be at most 5000 characters and a list's description at most 200 characters, on single and bulk writes alike. Text already stored above these limits SHALL still be readable.

#### Scenario: Over-long poster path
- **WHEN** a signed-in user adds a watchlist item whose `posterPath` is 501 characters long
- **THEN** the response is `400` naming `posterPath`

#### Scenario: Over-long platform
- **WHEN** a signed-in user marks a title watched with a `platform` longer than 100 characters
- **THEN** the response is `400` naming `platform`

#### Scenario: Identifier beyond integer range
- **WHEN** a signed-in user adds a watched item with `"mediaId": 3000000000`, or follows a person with `"personId": 3000000000`
- **THEN** the response is `400`

#### Scenario: Show id beyond integer range on a write
- **WHEN** a signed-in user saves episode progress for show id `3000000000`
- **THEN** the response is `400`

#### Scenario: Negative runtime
- **WHEN** a signed-in user marks a title watched with `"runtimeMinutes": -5`
- **THEN** the response is `400` naming `runtimeMinutes`

#### Scenario: Over-long email on profile update
- **WHEN** a signed-in user updates their profile email to an address longer than 254 characters
- **THEN** the response is `400` naming `email`

#### Scenario: Over-long review
- **WHEN** a signed-in user saves a rating, or bulk-imports ratings, with a review of 5001 characters
- **THEN** the response is `400` naming `review`, and nothing is stored

#### Scenario: Over-long list description
- **WHEN** a signed-in user creates or edits a list with a description of 201 characters
- **THEN** the response is `400` naming `description`

#### Scenario: Review length shown while typing
- **WHEN** a user types a review in the rating dialog
- **THEN** the dialog shows the character count and stops input at 5000 characters

### Requirement: Media type is restricted to movie or tv
Every endpoint that accepts a media type SHALL accept only `movie` or `tv`, and SHALL reject any other value with `400`.

#### Scenario: Unknown media type
- **WHEN** a signed-in user adds a watchlist item with `"mediaType": "book"`
- **THEN** the response is `400` naming `mediaType`, and no row is created

### Requirement: A record's media identity can't be changed by update
Updating an existing watchlist entry or rating SHALL NOT change its `mediaId` or `mediaType`. An update request that supplies a different value for either SHALL be rejected with `400`, and the record SHALL stay unchanged. Resending the same values SHALL be allowed.

#### Scenario: PATCH tries to move a rating onto another title
- **WHEN** a signed-in user PATCHes their rating for movie 1 with `"mediaId": 2`, and they already have a rating for movie 2
- **THEN** the response is `400`, and both ratings are unchanged

#### Scenario: PATCH resends the same identity
- **WHEN** a signed-in user PATCHes a watchlist entry with its existing `mediaId` and `mediaType` plus a new `title`
- **THEN** the response is `200` and only the title changes

### Requirement: Ratings use half-point steps
A submitted user rating SHALL be a multiple of 0.5 between 0.5 and 10 inclusive. Any other value SHALL be rejected with `400`.

#### Scenario: Off-step rating
- **WHEN** a signed-in user submits `"userRating": 7.3`
- **THEN** the response is `400` naming `userRating`

#### Scenario: Whole and half stars
- **WHEN** a signed-in user submits `"userRating": 7` or `"userRating": 7.5`
- **THEN** the rating is saved

### Requirement: Bulk watched entries are each validated
The bulk mark-watched, bulk watchlist, bulk rating and bulk list-item endpoints SHALL validate every entry by the same rules as a single item of that kind. A bulk entry MAY carry its own media type, which overrides the request-level default. A bulk watched entry MAY also carry a watched time, runtime and platform. A bulk watchlist entry or bulk list-item entry MAY carry an added time. A bulk rating entry MAY carry a review and a rated time. Creating a list MAY carry a creation time, validated like an imported timestamp. An entry with no `mediaId` SHALL be skipped. A `null` vote average SHALL be treated as `0`. If any other entry is malformed (not an object, non-integer or out-of-range id, unknown media type, over-long field, non-finite number, unparseable or future timestamp, timestamp before 1900-01-01, off-step rating), the whole request SHALL be rejected with `400` identifying the entry, and nothing SHALL be written. Ids sent as numeric strings and as integers SHALL be treated as the same title. A bulk list-item request for a list the user doesn't own SHALL get `404`.

#### Scenario: One malformed entry
- **WHEN** a signed-in user bulk-imports three entries and the second has `"mediaId": "abc"`
- **THEN** the response is `400` identifying entry index 1, and none of the three are marked watched

#### Scenario: Non-object entry
- **WHEN** a signed-in user bulk-imports `{"entries": [5], "mediaType": "movie"}`
- **THEN** the response is `400`

#### Scenario: Null vote average from a CSV import
- **WHEN** a signed-in user bulk-imports an entry with `"voteAverage": null`
- **THEN** the entry is saved with a vote average of `0`

#### Scenario: Same id as string and integer
- **WHEN** a signed-in user bulk-imports `[{"mediaId": 5, "title": "A"}, {"mediaId": "5", "title": "A"}]` and hasn't watched title 5
- **THEN** the response reports `added: 1, skipped: 0`, and one row exists for title 5

#### Scenario: Per-entry media type
- **WHEN** a signed-in user bulk-imports `{"mediaType": "movie", "entries": [{"mediaId": 1, "mediaType": "tv"}, {"mediaId": 2}]}`
- **THEN** title 1 is stored as `tv` and title 2 as `movie`

#### Scenario: Off-step rating in a bulk rating import
- **WHEN** a signed-in user bulk-imports ratings and one has `"userRating": 7.3`
- **THEN** the response is `400` identifying that entry, and no ratings are written

#### Scenario: Timestamp near year 1
- **WHEN** a signed-in user bulk-imports a watched entry with `"watchedAt": "0001-01-01T00:00:00Z"`
- **THEN** the response is `400` identifying that entry, and nothing is written

#### Scenario: Another user's list
- **WHEN** a signed-in user bulk-adds items to a list id that belongs to someone else
- **THEN** the response is `404` and nothing is written

#### Scenario: Future list creation time
- **WHEN** a signed-in user creates a list with a `createdAt` one day in the future
- **THEN** the response is `400` naming `createdAt`, and no list is created

### Requirement: Profile username follows registration rules and conflicts are clean
A username set through profile update SHALL satisfy the same character rules as registration (letters, digits and `@.+-_` only). When the chosen username is taken, including by a concurrent request that commits first, the response SHALL be `400` "This username is already taken.", never `500`.

#### Scenario: Invalid characters
- **WHEN** a signed-in user changes their username to `bad name!`
- **THEN** the response is `400` naming `username`, and the username is unchanged

#### Scenario: Concurrent rename to the same name
- **WHEN** two users rename themselves to the same unused username at the same moment
- **THEN** one succeeds, and the other gets `400` "This username is already taken."

### Requirement: A stored out-of-range watch time never breaks a page
A watched entry whose stored time can't be shown in its time zone (for example one imported near year 1 before imports were bounded) SHALL NOT make any endpoint fail. Its day SHALL be taken in UTC instead.

#### Scenario: Stats with an entry near year 1
- **WHEN** a user's watched history contains an entry at `0001-01-01T00:00:00Z` logged in a zone behind UTC, and they open Stats
- **THEN** the stats response is `200`, and the entry is counted on its UTC day

### Requirement: Vote averages are within 0 to 10
Every `voteAverage` input (watchlist, watched, list items, and bulk watched imports) SHALL be rejected with `400` naming `voteAverage` when it is below 0 or above 10. A missing or null value SHALL stay allowed where it is allowed today.

#### Scenario: Huge vote average
- **WHEN** a signed-in user adds a watched item with `"voteAverage": 1e27`
- **THEN** the response is `400` naming `voteAverage`, and no row is created

#### Scenario: Negative vote average in a bulk import
- **WHEN** a bulk watched import contains an entry with `"voteAverage": -3`
- **THEN** the request is rejected with `400` naming that entry's `voteAverage`, and nothing is imported

### Requirement: A stored out-of-range vote average never breaks a page
A stored vote average outside 0 to 10 (written before inputs were bounded) SHALL NOT make any endpoint fail. Stats SHALL leave such a value out of averages.

#### Scenario: Stats with a huge stored vote average
- **WHEN** a user's watched history contains an entry whose stored vote average is `1e27`, and they open Stats
- **THEN** the stats response is `200`, and that entry isn't included in the average TMDB score

### Requirement: Episode progress is set only with both fields
Setting a show's episode progress SHALL require both `season` and `episode`. A request missing either SHALL be rejected with `400` naming the missing field, leaving stored progress unchanged. Partial updates (`PATCH`) SHALL NOT be accepted (`405`).

#### Scenario: Episode only
- **WHEN** a user sends `POST` with `{"episode": 5}` for a show they track at S3E2
- **THEN** the response is `400` naming `season`, and progress stays S3E2

#### Scenario: PATCH
- **WHEN** a user sends `PATCH` with `{"episode": 5}`
- **THEN** the response is `405`, and progress is unchanged

### Requirement: Adding to a list that is being deleted is a clean not-found
Adding one or many items to a list that is deleted while the request runs SHALL get `404`, never a server error.

#### Scenario: List deleted during a bulk add
- **WHEN** a user's list is deleted in one request while another request is adding items to it
- **THEN** the adding request gets `404` or succeeds before the delete, and never `500`

### Requirement: Single adds accept a missing poster or score
A single watchlist, watched or list-item add SHALL accept a request without a poster path (stored as none) or without a score (stored as 0), as bulk imports do. Values that are sent SHALL still be validated as before.

#### Scenario: Title without a poster
- **WHEN** a user adds to the watchlist a title whose request has no posterPath
- **THEN** the entry is saved with no poster and the card shows the poster placeholder

#### Scenario: Title without a score
- **WHEN** a user marks watched a title whose request has no voteAverage
- **THEN** the entry is saved with a score of 0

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

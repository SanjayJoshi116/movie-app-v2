## MODIFIED Requirements

### Requirement: Error message reflects the failure cause
The system SHALL show a distinct, accurate message for each of three failure
categories: invalid credentials, rate limiting, and inability to reach the
server. For rate limiting, when the response states how long to wait, the
message SHALL state that wait.

#### Scenario: Invalid credentials
- **WHEN** the login request receives a `400` or `401` response
- **THEN** the system shows "Invalid username or password."

#### Scenario: Rate limited without a stated wait
- **WHEN** the login request receives a `429` response with no `Retry-After`
  header, or one that isn't a positive number of seconds
- **THEN** the system shows "Too many login attempts. Please wait a moment
  and try again."

#### Scenario: Rate limited with a stated wait
- **WHEN** the login request receives a `429` response whose `Retry-After`
  is 2580 seconds
- **THEN** the system shows that there were too many login attempts and to
  try again in 43 min

#### Scenario: Server unreachable
- **WHEN** the login request fails with no response (network error) or with
  a `5xx` response
- **THEN** the system shows "Can't reach the server. Check your connection
  and try again." and does NOT show the invalid-credentials message

## ADDED Requirements

### Requirement: A locked sign-in shows the wait and a way out
When a login is refused for rate limiting with a stated wait, the system
SHALL keep a notice on the sign-in page until the wait has passed, showing
the time left in whole minutes (seconds under one minute) and updating as it
runs down. When the wait is longer than 60 seconds, the notice SHALL also say
that resetting the password allows signing in straight away and SHALL link to
the forgot-password page. The Sign In button SHALL stay usable throughout,
and editing the username SHALL remove the notice.

#### Scenario: Long wait offers the reset
- **WHEN** a login is refused with `429` and a `Retry-After` of 2580 seconds
- **THEN** a notice stays on the page saying to try again in 43 min, with a
  link to the forgot-password page, and Sign In is not disabled

#### Scenario: Short wait has no reset hint
- **WHEN** a login is refused with `429` and a `Retry-After` of 40 seconds
- **THEN** the notice says to try again in 40 seconds and shows no reset link

#### Scenario: The wait runs down
- **WHEN** ten minutes pass while a notice for a 43-minute wait is shown
- **THEN** the notice says to try again in 33 min

#### Scenario: The wait ends
- **WHEN** the stated wait has passed
- **THEN** the notice is no longer shown

#### Scenario: Another username
- **WHEN** the user changes the username field while the notice is shown
- **THEN** the notice is removed

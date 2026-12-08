# login-page Specification

## Purpose

Defines the client-side behavior of the login form: how field values are
retained or cleared around a login attempt, how failure causes map to the
message shown to the user, and how the form's inputs behave while a request
is in flight.

## Requirements

### Requirement: Username is preserved after a failed login
When a login attempt fails for any reason, the system SHALL retain the
username the user entered and SHALL clear only the password field, moving
focus to it so the user can immediately retry.

#### Scenario: Wrong password
- **WHEN** the user submits a username and password and the server responds
  with an authentication failure
- **THEN** the username field still shows the value the user typed, the
  password field is empty, and focus is on the password field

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

### Requirement: Username is autofocused and trimmed
The system SHALL place initial keyboard focus on the username field when the
login page loads, and SHALL trim leading/trailing whitespace from the
username before submitting the login request.

#### Scenario: Page loads
- **WHEN** the login page finishes rendering
- **THEN** the username input has focus without any user interaction

#### Scenario: Username has surrounding whitespace
- **WHEN** the user submits a username with leading or trailing spaces (e.g.
  from mobile autocomplete) and an otherwise-correct password
- **THEN** the system submits the trimmed username to the login request

### Requirement: Inputs are locked while a login request is in flight
The system SHALL disable the username field, password field, and submit
button for the duration of an in-flight login request, re-enabling them once
the request settles (success or failure).

#### Scenario: Slow login request
- **WHEN** the user submits the form and the login request has not yet
  resolved
- **THEN** the username field, password field, and submit button are all
  disabled until the request resolves

### Requirement: Post-login redirect preserves the full original location
When an unauthenticated user is sent to the login page from a protected page,
a successful login SHALL return them to that page's full original location:
path, query string and hash. When there is no original location, the user
SHALL land on the default browse page.

#### Scenario: Query string kept
- **WHEN** a signed-out user opens `/search?tab=people`, is redirected to login and signs in
- **THEN** the user lands on `/search?tab=people` with the People tab active

#### Scenario: Direct login
- **WHEN** the user opens `/login` directly and signs in
- **THEN** the user lands on `/movies`

### Requirement: Sign-in page presents the CINE DB identity
The sign-in page SHALL show the CINE DB name as a wordmark and a one-line tagline above the sign-in form, in both the dark and the light theme. All text on the page SHALL meet a contrast ratio of at least 4.5:1 against the background behind it, and the page SHALL fit a 320px-wide viewport without horizontal scrolling. On a phone whose screen is at least 568px tall, the page SHALL NOT scroll vertically, with the browser's address bar shown. Decorative motion on the page SHALL NOT play when the user has asked for reduced motion. The form's field labels, button name and links SHALL stay as they are.

#### Scenario: Wordmark and tagline in either theme
- **WHEN** a signed-out user opens `/login` in the dark theme, and again in the light theme
- **THEN** the page shows the "CINE DB" wordmark and a tagline above a form with "Username" and "Password" fields and a "Sign In" button

#### Scenario: Text stays readable
- **WHEN** the sign-in page is rendered in either theme
- **THEN** every visible text element, the wordmark and tagline included, measures at least 4.5:1 against its rendered background

#### Scenario: Narrow phone
- **WHEN** the sign-in page is opened in a 320px-wide viewport
- **THEN** the page has no horizontal scroll and the form is fully visible within the viewport width

#### Scenario: Phone fits without scrolling
- **WHEN** the sign-in page is opened on a phone at 320×568, 375×667 or 390×844, with the browser's address bar shown
- **THEN** the page has no vertical scroll and the whole form is visible

#### Scenario: Keyboard open on a phone
- **WHEN** the user focuses a field on the sign-in page on an Android phone and the keyboard leaves at least 330px of space above it
- **THEN** the form fits in that space without the page scrolling, and the page's main heading remains available to screen readers

#### Scenario: Reduced motion
- **WHEN** the user's system asks for reduced motion and the sign-in page opens
- **THEN** no decorative animation or transition runs on the page

#### Scenario: Page title unchanged
- **WHEN** the sign-in page opens
- **THEN** the browser tab is titled "Sign In · CINE DB"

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

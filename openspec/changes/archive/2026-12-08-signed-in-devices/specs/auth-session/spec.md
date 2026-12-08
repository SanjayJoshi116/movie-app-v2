## ADDED Requirements

### Requirement: Each sign-in is a named session
Every sign-in and registration SHALL start a session that carries an
identifier, the time it started and a coarse device label naming only the
browser family and operating system of the device that signed in. The label
SHALL be chosen from a fixed set of names; no text from the request, and no
network address, SHALL be stored in it. A session SHALL keep its identifier,
label and start time across token refreshes and across a password change made
from that session.

#### Scenario: Label from the browser
- **WHEN** a user signs in from Chrome on Windows
- **THEN** that session's label is "Chrome on Windows"

#### Scenario: Unrecognised client
- **WHEN** a user signs in with a user agent the server doesn't recognise,
  or with none
- **THEN** the session is labelled with the generic browser and system names
  and contains no text from the request

#### Scenario: Refresh keeps the session
- **WHEN** a session refreshes its tokens
- **THEN** its identifier, label and start time are unchanged

#### Scenario: Password change keeps the session
- **WHEN** a user changes their password from a session
- **THEN** that session continues with the same identifier, label and start
  time

### Requirement: A user can see where they are signed in
The system SHALL give a signed-in user the list of their account's live
sessions: for each, its device label, when it signed in, when it last
refreshed, and whether it is the session making the request. Signed-out,
expired and ended sessions SHALL NOT be listed, and no other account's
sessions SHALL ever be included.

#### Scenario: Two devices
- **WHEN** a user signed in on a laptop and a phone asks for their sessions
  from the laptop
- **THEN** two sessions are listed and the laptop's is marked as this device

#### Scenario: After signing out
- **WHEN** the phone signs out and the laptop asks again
- **THEN** only the laptop's session is listed

#### Scenario: Another account
- **WHEN** a user asks for their sessions
- **THEN** no session of any other account appears

### Requirement: A user can end another session
The system SHALL let a signed-in user end any other live session of their
account. An ended session's next token refresh SHALL be rejected, including a
refresh that was already in flight when the session was ended. Ending the
session that makes the request SHALL be refused, and a session of another
account SHALL be reported as not found.

#### Scenario: Ended session stops at its next refresh
- **WHEN** a user ends their phone's session from their laptop
- **THEN** the phone's next token refresh is rejected and it is sent to the
  sign-in page, while the laptop stays signed in

#### Scenario: Refresh racing the end
- **WHEN** the phone's refresh passes validation before the session is ended
  and records its new token after
- **THEN** that new token is rejected at its next refresh

#### Scenario: Own session
- **WHEN** a user asks to end the session they are using
- **THEN** the request is refused and the session continues

#### Scenario: Someone else's session
- **WHEN** a user asks to end a session identifier that belongs to another
  account
- **THEN** the answer is not found and that session continues

### Requirement: A user can end all other sessions at once
The system SHALL let a signed-in user end every live session of their account
except the one making the request, and SHALL report how many were ended.
Sessions that carry no identifier SHALL be ended too.

#### Scenario: Sign out everywhere else
- **WHEN** a user with three live sessions ends all others from one of them
- **THEN** two are reported ended, their next refreshes are rejected, and
  the requesting session stays signed in

#### Scenario: Only this device
- **WHEN** a user with one live session ends all others
- **THEN** zero are reported ended and the session continues

### Requirement: Sessions from before naming remain usable
A session started before sessions were named SHALL keep working. It SHALL be
listed as an unknown device with no sign-in time until it next refreshes, and
from that refresh on SHALL carry an identifier and the label of the device
that refreshed. Until then it SHALL be endable through ending all other
sessions.

#### Scenario: Old session listed
- **WHEN** a user has a live session from before this change that has not
  refreshed since
- **THEN** it is listed as "Unknown device" without a sign-in time

#### Scenario: Old session after a refresh
- **WHEN** that session refreshes its tokens
- **THEN** it stays signed in and is listed with a device label

### Requirement: Edit Profile lists devices and can sign them out
Edit Profile SHALL show the account's live sessions with their label, sign-in
date and last-active date, mark the current one, and offer to sign out each
other session and all others at once, each behind a confirmation. It SHALL
say that a signed-out device can keep working for up to an hour. A failed
load SHALL show an error with a retry, never an empty list. While a sign-out
runs, the dialog SHALL NOT be closable, and the list SHALL be reloaded after
it.

#### Scenario: Viewing devices
- **WHEN** a user opens the Devices tab
- **THEN** each live session is listed and the current one is marked "This
  device" with no sign-out control

#### Scenario: Signing out one device
- **WHEN** the user confirms signing out another device
- **THEN** the list is reloaded without it and a success message is shown

#### Scenario: Load failed
- **WHEN** the sessions request fails
- **THEN** the tab shows an error with Retry

#### Scenario: Sign-out failed
- **WHEN** ending a session fails
- **THEN** an error is shown and the list is unchanged

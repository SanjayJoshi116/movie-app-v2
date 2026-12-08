## ADDED Requirements

### Requirement: Change notices carry a way to take the account back
The notice sent when an account's email is changed, and the notice sent when
its username is changed, SHALL each contain a link the recipient can use to
secure the account if they did not make the change, and SHALL say how long
the link works. The notices SHALL NOT direct the reader to a support contact.

#### Scenario: Email change notice
- **WHEN** a user changes their email from A to B
- **THEN** the message to A says the address was changed and contains a
  "this wasn't me" link

#### Scenario: Username change notice
- **WHEN** a user with an address on file changes their username
- **THEN** the message to that address names the old and new usernames and
  contains a "this wasn't me" link

### Requirement: Using the link secures the account for the notified address
When the recipient opens the link and confirms, the system SHALL, as one
change that applies completely or not at all: set the account's email back
to the address the notice was sent to; replace the account's password with
one nobody knows; end every session of the account, access tokens included;
and clear the username's failed-attempt count. It SHALL then send a
password-reset link to the notified address. Loading the link's page without
confirming SHALL change nothing. The username SHALL be left as it is.

#### Scenario: Taking the account back
- **WHEN** the owner confirms the link in a notice about a change from A to B
- **THEN** the account's email is A, the previous password no longer signs
  in, every existing session is rejected on its next request, and a
  password-reset link arrives at A

#### Scenario: Page only loaded
- **WHEN** the link's page is loaded and not confirmed
- **THEN** the account is unchanged

#### Scenario: Owner finishes with the reset
- **WHEN** the owner then uses the reset link sent to A
- **THEN** they can set a new password and sign in

#### Scenario: A failure midway
- **WHEN** securing the account fails partway
- **THEN** the email, password and sessions are all as they were, and the
  link still works

#### Scenario: Username was changed too
- **WHEN** the link from a username-change notice is confirmed
- **THEN** the account keeps its current username, and the reset message
  names it

### Requirement: The link works once and only for a limited time
A "this wasn't me" link SHALL work only within seven days of the notice and
only while the account's password is the one in force when the notice was
sent. Using the link, or any later password change or reset, SHALL end it.
Every link that can't be used SHALL get the same answer, which SHALL NOT say
why and SHALL NOT reveal any address.

#### Scenario: Used twice
- **WHEN** a link that has already secured the account is confirmed again
- **THEN** it is refused as invalid or expired and nothing changes

#### Scenario: Expired
- **WHEN** a link is confirmed more than seven days after its notice
- **THEN** it is refused and nothing changes

#### Scenario: Password changed since
- **WHEN** the account's password was changed after the notice was sent
- **THEN** the link is refused

#### Scenario: Tampered link
- **WHEN** a link with an altered token is confirmed
- **THEN** it is refused with the same answer as an expired one

### Requirement: Restoring the address keeps addresses unique
If, when the link is confirmed, another account holds the address the notice
was sent to, the system SHALL clear the secured account's email instead of
restoring it, and SHALL still send the password-reset link to the notified
address.

#### Scenario: Old address taken meanwhile
- **WHEN** the link is confirmed after another account registered address A
- **THEN** the secured account has no email, its password and sessions are
  replaced and ended as usual, and the reset link is sent to A

### Requirement: Securing links are rate limited and kept out of logs
The endpoint that accepts these links SHALL have its own rate limit and
SHALL need no sign-in. The link page's address SHALL be redacted in the web
server's access log, as a requested address and as a referer, and the page
SHALL be served with a policy that sends no referer.

#### Scenario: Too many attempts
- **WHEN** one client submits links more often than the limit allows
- **THEN** further attempts are refused with `429`

#### Scenario: Signed out
- **WHEN** the link is confirmed in a browser where nobody is signed in
- **THEN** the account is secured

#### Scenario: Access log
- **WHEN** a link is opened
- **THEN** the access log line shows the path with its token replaced

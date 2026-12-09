# email-verification Specification

## Purpose

Establishes whether an account's email address really reaches its owner, without ever making an unconfirmed address a reason to refuse sign-in or any feature.

## Requirements

### Requirement: A new or changed address is sent a confirmation link
When an account is registered with an email address, or its address is
changed to a new one, the system SHALL send a message with a confirmation
link to that address. The message SHALL be sent only after the change is
saved and off the request, and a failure to send SHALL NOT fail or delay the
registration or the update. An account with no address SHALL be sent nothing.

#### Scenario: Registering with an address
- **WHEN** a user registers with an email address
- **THEN** a confirmation link is sent to it and the account is unverified

#### Scenario: Registering without an address
- **WHEN** a user registers with no email
- **THEN** no message is sent

#### Scenario: Changing the address
- **WHEN** a user changes their email from A to B
- **THEN** a confirmation link is sent to B and the account is unverified

#### Scenario: Mail backend failure
- **WHEN** the mail backend raises an error while sending the link
- **THEN** the registration or update still succeeds and the failure is
  logged

### Requirement: Confirming needs a deliberate action
Opening a confirmation link SHALL show a page that asks the user to confirm,
and the address SHALL be marked verified only when the user does so. Loading
the page SHALL NOT verify anything. Confirming SHALL work whether or not
anyone is signed in on that device.

#### Scenario: Link opened and confirmed
- **WHEN** a user opens their link and presses the confirm button
- **THEN** the account's address is verified and the page says so

#### Scenario: Link only fetched
- **WHEN** the link's page is loaded and the button is not pressed
- **THEN** the address stays unverified

#### Scenario: Confirmed on another device
- **WHEN** the link is opened and confirmed in a browser where nobody is
  signed in
- **THEN** the address is verified

#### Scenario: Confirmed twice
- **WHEN** an already used link is confirmed again while still valid
- **THEN** the page reports success and the address stays verified

### Requirement: A confirmation link is bound to one address and expires
A confirmation link SHALL verify only the address it was sent to, only for
the account it was made for, and only within three days of being sent. Every
link that can't be used SHALL get the same answer, which SHALL NOT say why.

#### Scenario: Expired
- **WHEN** a link is confirmed more than three days after it was sent
- **THEN** it is refused as invalid or expired and nothing changes

#### Scenario: The address changed since
- **WHEN** a link sent to A is confirmed after the account's address was
  changed to B
- **THEN** it is refused and B stays unverified

#### Scenario: Tampered link
- **WHEN** a link with an altered token is confirmed
- **THEN** it is refused with the same answer as an expired one

#### Scenario: Deleted account
- **WHEN** a link is confirmed after its account was deleted
- **THEN** it is refused with the same answer

### Requirement: Changing the address resets verification
Whenever an account's email address changes to a different address,
including to none, the system SHALL mark it unverified in the same update. A
change that only alters letter case SHALL keep the verification state.

#### Scenario: Verified address replaced
- **WHEN** a user with a verified address changes it
- **THEN** the account is unverified

#### Scenario: Case-only change
- **WHEN** a user with a verified address changes only its letter case
- **THEN** the account stays verified

### Requirement: Verification never blocks the account
An unverified account SHALL be able to sign in and use every feature exactly
as a verified one, and accounts created before verification existed SHALL be
unverified and SHALL NOT be sent a message until their owner asks for one.

#### Scenario: Unverified sign-in
- **WHEN** a user with an unverified address signs in
- **THEN** sign-in succeeds and nothing is restricted

#### Scenario: Existing accounts
- **WHEN** verification is deployed
- **THEN** existing accounts are unverified and receive no message

### Requirement: The user can see the state and ask for the link again
The signed-in user's details SHALL say whether their address is verified.
Edit Profile SHALL show that state beside the email and, for an unverified
address, offer to send the link again. Sending again SHALL be rate limited
per user, and SHALL be refused with a reason when the account has no address
or is already verified. Confirming SHALL be rate limited separately.

#### Scenario: State shown
- **WHEN** a user with an unverified address opens Edit Profile
- **THEN** the email is marked Unverified with a "Send again" control

#### Scenario: Send again
- **WHEN** the user presses "Send again"
- **THEN** a new link is sent to the address on the account and the app
  confirms it only after the request succeeds

#### Scenario: Sending too often
- **WHEN** a user asks for the link more often than the limit allows
- **THEN** the request is refused with `429` and the app shows that message

#### Scenario: Nothing to verify
- **WHEN** a user with no address, or a verified one, asks for the link
- **THEN** the request is refused with a reason and no message is sent

#### Scenario: Verified while signed in
- **WHEN** a signed-in user confirms their own address in the same browser
- **THEN** Edit Profile shows Verified without a page reload

### Requirement: Confirmation links stay out of logs and referers
The confirmation page's address SHALL be redacted in the web server's access
log, both as the requested address and as a referer, and the page SHALL be
served with a policy that sends no referer, as password-reset links are.

#### Scenario: Access log
- **WHEN** a confirmation link is opened
- **THEN** the access log line shows the path with its token replaced

#### Scenario: Requests made from the page
- **WHEN** the confirmation page calls the API
- **THEN** the request carries no referer containing the token

### Requirement: A completed password reset verifies the address
A password reset completed through a mailed reset link SHALL mark the
account's current address verified, because the link was mailed to that
address and stops working once the address changes. The check and the flag
update SHALL happen together, so an address change committed during the
reset is never marked verified. An account without an address SHALL stay
unverified. A reset refused for any reason SHALL leave the flag as it was.

#### Scenario: Reset verifies
- **WHEN** an unverified account completes a password reset from its link
- **THEN** the account shows its address as verified

#### Scenario: Invited user is verified by setting a password
- **WHEN** a user invited by mail sets their password from the invite link
- **THEN** their address shows as verified, and no separate confirmation
  mail was needed

#### Scenario: Address changed after the link was sent
- **WHEN** the account's address changes after a reset link was mailed and
  the old link is then used
- **THEN** the reset is refused and the new address stays unverified

#### Scenario: Refused reset changes nothing
- **WHEN** a reset is refused for an invalid token or a password the rules
  reject
- **THEN** the verified flag is unchanged

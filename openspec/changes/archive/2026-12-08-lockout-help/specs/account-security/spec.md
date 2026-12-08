## ADDED Requirements

### Requirement: The owner is told when their username is locked
When failed password attempts for a username reach the per-username limit,
the system SHALL send one message to that account's email address saying that
sign-in is paused after repeated wrong passwords, for how long at most, and
where to reset the password. It SHALL send at most one such message per
failure window, whichever action recorded the failures (sign-in, a profile
update's current password, account deletion). The message SHALL be sent off
the request, and the response SHALL be the same whether or not the username
belongs to an account or the account has an address. A failure to send SHALL
NOT change the response.

#### Scenario: The limit is reached
- **WHEN** the twentieth wrong password within an hour is submitted for the
  username of an account with an email address
- **THEN** one message is sent to that address naming the username and the
  forgot-password page

#### Scenario: Attempts after the limit
- **WHEN** further sign-in attempts are made for that username in the same
  window
- **THEN** no further message is sent

#### Scenario: A new window
- **WHEN** the window has passed and the username reaches the limit again
- **THEN** one new message is sent

#### Scenario: No account or no address
- **WHEN** the limit is reached for a username that has no account, or whose
  account has no email address
- **THEN** no message is sent and the response is the same as for an account
  with an address

#### Scenario: Mail backend failure
- **WHEN** the mail backend raises an error while sending the message
- **THEN** the failure is logged and the sign-in response is unchanged

## MODIFIED Requirements

### Requirement: The owner can create accounts from the server
The server SHALL provide a command that creates an ordinary account under
the same username, email and password rules as registration, whatever the
registration mode. The password SHALL be read from a prompt or from standard
input, never from a command argument, unless the account is created as an
invite, in which case no password is asked for at all.

#### Scenario: Account created while closed
- **WHEN** the mode is closed and the owner runs the command with a new
  username and a valid password
- **THEN** the account exists and can sign in

#### Scenario: Same rules as registration
- **WHEN** the command is given a taken username, an email another account
  uses, or a password registration would refuse
- **THEN** no account is created and the reason is printed

#### Scenario: Password from standard input
- **WHEN** the command is run with the password piped in
- **THEN** the account is created without a prompt

## ADDED Requirements

### Requirement: The owner can invite a user by mail
The account command SHALL offer an invite option that creates the account
with a random password no one is shown and then mails the account's address
a message to set a password, carrying a password-reset link for that
account. The message SHALL state how long the link works and that, once it
has expired, the user can ask for a new one with "Forgot password?" on the
sign-in page using that address. The invite option SHALL require an email
address, SHALL refuse to be combined with a password from standard input,
and SHALL never prompt for a password. The mail SHALL be sent before the
command ends. A failure to send SHALL leave the account created and make the
command exit with an error that says the account exists, names the kind of
failure without the message text, and points to "Forgot password?" as the
way in.

#### Scenario: Invite sent
- **WHEN** the owner runs the command with a new username, an address and
  the invite option, and mail can be sent
- **THEN** the account exists, no password is prompted for or printed, and
  the address receives a message whose link opens the reset-password page
  for that account

#### Scenario: Invited user sets a password
- **WHEN** the invited user opens the link within its lifetime and sets a
  valid password
- **THEN** they can sign in with that password

#### Scenario: Invite without an address
- **WHEN** the invite option is given without an email address
- **THEN** no account is created and the command says an address is needed

#### Scenario: Invite with a piped password
- **WHEN** the invite option is combined with a password from standard input
- **THEN** no account is created and the command says the two can't be
  combined

#### Scenario: Same rules as registration for an invite
- **WHEN** the invite names a taken username or an address another account
  uses
- **THEN** no account is created, no mail is sent, and the reason is printed

#### Scenario: Mail fails
- **WHEN** the account is created but sending the invite fails
- **THEN** the account still exists, and the command exits with an error that
  says so and points to "Forgot password?" with that address

#### Scenario: Expired invite
- **WHEN** the invited user opens the link after its lifetime
- **THEN** the reset page says the link has expired, and "Forgot password?"
  with that address mails a working link

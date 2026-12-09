# registration-modes Specification

## Purpose

Lets the owner of an instance decide whether visitors may create accounts, and makes the app show signed-out visitors the mode that is in force.

## Requirements

### Requirement: Registration can be closed by configuration
The server SHALL read a registration mode from its configuration, either
open or closed, defaulting to open. When closed, it SHALL refuse every
registration request with a `403` and a message saying registration is
closed, without examining the submitted details. A value that is neither
mode SHALL stop the server from starting.

#### Scenario: Open by default
- **WHEN** no mode is configured and a valid registration is submitted
- **THEN** the account is created as before

#### Scenario: Closed
- **WHEN** the mode is closed and a registration is submitted
- **THEN** the answer is `403` saying registration is closed, and no account
  is created

#### Scenario: Closed reveals nothing about existing accounts
- **WHEN** the mode is closed and a registration is submitted with a username
  that is already taken
- **THEN** the answer is the same `403` as for a free username

#### Scenario: Unknown mode
- **WHEN** the configured mode is neither open nor closed
- **THEN** the server refuses to start and names the setting

#### Scenario: Existing accounts keep working
- **WHEN** the mode is changed from open to closed
- **THEN** existing accounts can still sign in

### Requirement: The registration mode is public
The server SHALL answer signed-out clients with the registration mode in
force. The answer SHALL NOT require signing in, SHALL NOT be rate limited and
SHALL contain nothing else about the server or its accounts.

#### Scenario: Asking the mode
- **WHEN** a signed-out client asks for the public configuration
- **THEN** the answer states whether registration is open or closed

#### Scenario: Many visitors behind one address
- **WHEN** the public configuration is requested many hundreds of times from
  one address in a day
- **THEN** every request is answered

### Requirement: Account pages follow the registration mode
When registration is closed, the sign-in page SHALL NOT offer to create an
account, and the register page SHALL show a notice that registration is
closed with a link to sign in, in place of its form. While the mode is
unknown, or could not be read, both pages SHALL behave as when open. A
registration refused as closed SHALL show the server's message.

#### Scenario: Sign-in page when closed
- **WHEN** registration is closed and a visitor opens the sign-in page
- **THEN** no link to register is shown

#### Scenario: Register page when closed
- **WHEN** registration is closed and a visitor opens the register page
- **THEN** the page says registration is closed, links to sign in and shows
  no form

#### Scenario: Mode could not be read
- **WHEN** the public configuration request fails
- **THEN** the sign-in page shows the register link and the register page
  shows its form

#### Scenario: Refused after the form was shown
- **WHEN** the form was shown and the submit is refused because registration
  is closed
- **THEN** the page shows that registration is closed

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

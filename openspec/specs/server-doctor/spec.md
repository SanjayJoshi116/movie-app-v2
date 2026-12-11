# server-doctor Specification

## Purpose

An on-demand command an operator runs to check that a deploy's external services (TMDB, mail) and stored state (encrypted TMDB sessions, cache tables, migrations) actually work with its configuration, without changing anything.

## Requirements

### Requirement: The doctor command checks what startup can't
The system SHALL provide a management command, `doctor`, that runs these checks and prints one line per check with its outcome (ok, warning or failed) and a short reason:
- TMDB accepts the configured API key, answered within a fixed time limit;
- the configured mail backend opens a connection, or, for a backend that sends no mail (console, in-memory), a warning saying so;
- every stored TMDB session decrypts with the configured keys, reported as counts of readable and unreadable sessions;
- every database-backed cache table the configuration uses exists, or, when the configuration uses no database cache, an ok line saying so;
- every migration in the codebase is applied.

A failing check SHALL NOT stop the checks after it.

#### Scenario: Everything works
- **WHEN** an operator runs `doctor` on a deploy whose TMDB key is valid, whose SMTP server accepts the connection, whose sessions all decrypt, whose cache tables exist and whose migrations are applied
- **THEN** it prints five ok lines and exits with status 0

#### Scenario: Wrong TMDB key
- **WHEN** TMDB refuses the configured API key
- **THEN** the TMDB line says the key was refused, the other checks still run, and the command exits with status 1

#### Scenario: TMDB doesn't answer
- **WHEN** TMDB doesn't answer within the time limit or can't be reached
- **THEN** the TMDB line fails naming the error type, and the command finishes the other checks without waiting longer

#### Scenario: A session key was dropped
- **WHEN** 3 of 40 stored TMDB sessions were encrypted with a key no longer in the configured keys
- **THEN** the sessions line fails with "37 readable, 3 unreadable" and suggests restoring the old key or running the key rotation

#### Scenario: Wrong mail password
- **WHEN** the SMTP server refuses the configured login
- **THEN** the mail line fails naming the error type

#### Scenario: Unapplied migration
- **WHEN** the database lacks a migration the code has
- **THEN** the migrations line fails naming how many are unapplied

### Requirement: The doctor command reveals no secret and changes nothing
The `doctor` command SHALL NOT print an API key, password, session id, encryption key or decrypted value, including inside an error message; output SHALL pass through the same redaction as the server logs. It SHALL NOT write to the database, send mail, or call TMDB with a user's session. It SHALL NOT be part of startup, so a TMDB or mail outage never stops a boot.

#### Scenario: Error text carries the API key
- **WHEN** a TMDB request fails with an error whose text contains the request URL and its key
- **THEN** the TMDB line shows only the error type

#### Scenario: Mail check
- **WHEN** the mail check runs against a working SMTP server
- **THEN** a connection is opened and closed, and no message is sent

#### Scenario: Startup with TMDB down
- **WHEN** the backend starts while TMDB is unreachable
- **THEN** startup proceeds as before, because `doctor` is not one of its steps

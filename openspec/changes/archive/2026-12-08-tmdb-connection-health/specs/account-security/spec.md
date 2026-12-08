## ADDED Requirements

### Requirement: A TMDB connection TMDB no longer accepts is marked for reconnect
When TMDB refuses a rating sync because the user's TMDB session is not
accepted, the system SHALL mark that user's connection as needing reconnect
and SHALL keep the stored session. A refusal because of the server's own TMDB
key, any other TMDB error, a timeout, or an unreadable answer SHALL NOT mark
any user's connection. The local rating write SHALL succeed in every case.

#### Scenario: Session refused
- **WHEN** a connected user rates a title and TMDB answers the sync with its
  "session not permitted" error
- **THEN** the rating is saved, the connection is marked as needing
  reconnect, and the stored session is unchanged

#### Scenario: Server key refused
- **WHEN** TMDB answers a rating sync with its "invalid API key" error
- **THEN** the rating is saved and no connection is marked

#### Scenario: TMDB unreachable
- **WHEN** a rating sync times out or fails with a server error
- **THEN** the rating is saved and the connection is not marked

#### Scenario: A late refusal after reconnecting
- **WHEN** a sync that used the previous session is refused after the user
  has already reconnected with a new session
- **THEN** the new connection is not marked

### Requirement: A marked connection makes no further sync calls
While a connection is marked as needing reconnect, the system SHALL NOT send
rating changes to TMDB for that user, and rating writes SHALL still succeed
locally.

#### Scenario: Rating while marked
- **WHEN** a user whose connection is marked rates or unrates a title
- **THEN** the change is saved and no TMDB call is made for it

### Requirement: Reconnecting or disconnecting clears the mark
Completing the TMDB connect flow SHALL clear the mark together with storing
the new session, and disconnecting SHALL clear it together with forgetting
the session.

#### Scenario: Reconnect
- **WHEN** a user with a marked connection completes the connect flow
- **THEN** the connection is no longer marked and the next rating is sent to
  TMDB

#### Scenario: Disconnect
- **WHEN** a user with a marked connection disconnects
- **THEN** the status shows not connected and not needing reconnect

### Requirement: The profile shows a connection that needs reconnecting
The TMDB status SHALL say whether the connection needs reconnecting, and Edit
Profile SHALL show such a connection as needing reconnect, say that new
ratings are not reaching TMDB, and offer to reconnect and to disconnect. It
SHALL NOT show it as plainly connected.

#### Scenario: Marked connection in Edit Profile
- **WHEN** a user whose connection is marked opens Edit Profile
- **THEN** the TMDB section says the connection needs reconnecting and offers
  Reconnect and Disconnect

#### Scenario: Healthy connection
- **WHEN** a connected user whose connection is not marked opens Edit Profile
- **THEN** the TMDB section shows Connected, as before

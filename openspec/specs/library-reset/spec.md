# library-reset Specification

## Purpose

Lets a user empty their whole library in one confirmed step while keeping the account, so a wrong import can be undone and a backup can be restored exactly.

## Requirements

### Requirement: The whole library can be cleared in one step
The system SHALL let a signed-in user remove their watched history,
watchlist, ratings, lists with their items, followed people and episode
progress with a single action, and SHALL report how many entries of each kind
were removed. The clear SHALL apply completely or not at all. It SHALL keep
the account, its profile and photo, its TMDB connection and its sessions.

#### Scenario: Everything is removed
- **WHEN** a user with entries in all six collections clears their library
  with the correct password
- **THEN** all six collections are empty, the response gives the count
  removed from each, and the user is still signed in with the same profile

#### Scenario: A failure leaves the library as it was
- **WHEN** the clear fails partway
- **THEN** no collection has lost any entry

#### Scenario: Other accounts are untouched
- **WHEN** one user clears their library
- **THEN** every other account's entries are unchanged

#### Scenario: An empty library
- **WHEN** a user with no entries clears their library
- **THEN** the request succeeds with every count at zero

### Requirement: Clearing the library requires the account password
The system SHALL refuse the clear without the account's current password.
A wrong password SHALL count toward the per-username failure limit shared
with sign-in, and a username at that limit SHALL be refused with a `429`
that states the wait, before the password is checked.

#### Scenario: Wrong password
- **WHEN** the clear is requested with a wrong password
- **THEN** it is refused, nothing is removed and one failure is counted

#### Scenario: Missing password
- **WHEN** the clear is requested with no password
- **THEN** it is refused and nothing is removed

#### Scenario: At the limit
- **WHEN** the username is at the failure limit and the clear is requested
  with the correct password
- **THEN** the answer is `429` with a `Retry-After`, and nothing is removed

### Requirement: Recommendations follow a clear
After a clear that removed anything, the system SHALL recompute the user's
recommendations once, not once per removed entry.

#### Scenario: One refresh
- **WHEN** a library of 500 watched titles is cleared
- **THEN** one recommendation refresh is scheduled

### Requirement: The app shows the cleared library at once
After a successful clear, the app SHALL show every part of the library as
empty without a page reload, and SHALL say that ratings already sent to a
connected TMDB account remain there. While the clear runs, the dialog that
started it SHALL NOT be closable.

#### Scenario: Pages reflect the clear
- **WHEN** a user clears their library and then opens Watched, Watchlist,
  Lists and Following
- **THEN** each shows its empty state

#### Scenario: Failed clear
- **WHEN** the clear request fails
- **THEN** the app shows the error, clears the typed password and leaves the
  library as shown before

#### Scenario: Dialog held
- **WHEN** a clear is in flight
- **THEN** Edit Profile cannot be closed by its button, Escape or the mask

### Requirement: Clearing the library clears the Didn't finish shelf
Clearing the whole library SHALL remove every shelf title in the same transaction as the other collections, the Danger Zone's description SHALL name the shelf, and the app SHALL show the emptied shelf at once.

#### Scenario: Clear with a shelf
- **WHEN** the user clears the library while 3 titles are on the shelf
- **THEN** the shelf is empty and its page shows the empty state without a reload

### Requirement: Clearing the library clears muted titles
Clearing the whole library SHALL remove every muted title in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name muted titles, and the app SHALL show the emptied muted list at once.

#### Scenario: Clear with mutes
- **WHEN** the user clears the library while 4 titles are muted
- **THEN** no titles are muted afterwards and the summary counts 4 muted titles removed

### Requirement: Clearing the library clears dismissed recommendations
Clearing the whole library SHALL remove every dismissed recommendation in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name titles hidden from For You, and the app SHALL show the emptied hidden list at once.

#### Scenario: Clear with dismissals
- **WHEN** the user clears the library while 4 titles are dismissed
- **THEN** no titles are dismissed afterwards and the summary counts 4 titles hidden from For You removed

### Requirement: Clearing the library removes followed studios
Clearing the whole library SHALL remove every followed studio in the same step, and the Danger Zone text SHALL name followed studios among what is removed. The Following page SHALL show no studios afterwards without a reload.

#### Scenario: Clear
- **WHEN** a user who follows three studios clears their library
- **THEN** they follow no studios and the Following page's Studios section is empty

### Requirement: Clearing the library clears the user's services
Clearing the whole library SHALL remove the user's services in the same transaction as the other collections and report how many were removed. The Danger Zone's description SHALL name them, and the app SHALL show the emptied list at once.

#### Scenario: Clear with services
- **WHEN** a user with 3 services clears their library
- **THEN** no services are saved afterwards and the summary counts 3 services removed

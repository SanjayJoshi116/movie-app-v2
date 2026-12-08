# auth-session Specification

## Purpose

Defines how an authenticated session is kept alive, shared across concurrent requests, revoked, and torn down, so users stay signed in for the full session lifetime and credential changes reliably end other sessions.

## Requirements

### Requirement: Session survives the full refresh-token lifetime
The client SHALL store both the access token and the refresh token returned by every successful token refresh, and SHALL use the most recently issued refresh token for the next refresh. An actively used session SHALL NOT be ended by the refresh mechanism before the refresh-token lifetime expires.

#### Scenario: Multiple consecutive refreshes
- **WHEN** a signed-in user keeps using the app long enough for the access token to expire three times in a row
- **THEN** each expiry is handled by a successful refresh and the user is never redirected to the login page

#### Scenario: Rotated token is persisted
- **WHEN** a token refresh succeeds and the server returns a new refresh token
- **THEN** the stored refresh token is replaced by the new one before any further request is sent

### Requirement: Concurrent unauthorized responses trigger at most one refresh
When several in-flight requests get `401` because the access token expired, the client SHALL perform a single refresh and replay every affected request with the new access token. A `401` for a request that was sent with an access token that has since been replaced SHALL be replayed with the current access token without starting another refresh. A request that was already replayed after a refresh, whether it started the refresh or waited for it, SHALL NOT start another refresh if it gets `401` again: it SHALL fail with that error. The client SHALL end the session only when the server rejects the refresh token itself. If the refresh fails for any other reason (rate limit, server error, timeout, network failure), the affected requests SHALL fail with that error and the user SHALL stay signed in, so a later request can refresh again.

#### Scenario: Burst of expired requests
- **WHEN** five requests are sent with an expired access token and all receive `401`
- **THEN** exactly one refresh request is made and all five original requests are retried with the new token

#### Scenario: Late 401 after refresh completed
- **WHEN** a request sent with the old access token gets its `401` after a refresh has already finished
- **THEN** the request is retried once with the current access token, and no second refresh request is made

#### Scenario: Refresh genuinely fails
- **WHEN** the server rejects the refresh request as unauthorized or invalid (e.g. the refresh token is expired or revoked)
- **THEN** the session is torn down (see "Client teardown removes all account-scoped data") and the user is sent to the login page

#### Scenario: Refresh is rate-limited or the server is unreachable
- **WHEN** the refresh request gets `429`, a `5xx`, times out, or fails with a network error
- **THEN** the original request fails with that error, the stored tokens are kept, the user is not sent to the login page, and the next request that gets `401` attempts a refresh again

#### Scenario: A queued request is rejected again after the refresh
- **WHEN** a request waited for a refresh, was replayed with the new token, and gets `401` again
- **THEN** it fails with that `401`, and no second refresh request is made for it

### Requirement: Credential changes revoke other sessions
When a user changes their password from their profile, or completes a password reset, the system SHALL revoke every refresh token issued for that account before the change. That includes a refresh token rotated by a refresh request that was in flight while the change happened. Access tokens issued before the change SHALL be rejected from the moment the change is saved, not when they expire. After a profile password change, the response SHALL include a new access and refresh token pair, which the client SHALL store so the session that made the change stays signed in. Any profile update that invalidates the current session's tokens as a side effect (for example, the stored password hash being upgraded while the current password is verified) SHALL also return a new token pair, so the session that made the update stays signed in.

#### Scenario: Password reset ends existing sessions
- **WHEN** a user has active sessions on two devices and completes a password reset
- **THEN** each device's next token refresh is rejected and that device is sent to the login page

#### Scenario: Profile password change keeps the current session
- **WHEN** a signed-in user changes their password from the profile dialog
- **THEN** that session stays signed in across subsequent token refreshes, and any other session's next token refresh is rejected

#### Scenario: Non-password profile edits do not revoke
- **WHEN** a user updates only their first or last name
- **THEN** no session is revoked and no new tokens are issued

#### Scenario: Email change while the password hash is upgraded
- **WHEN** a user whose stored password hash uses outdated hasher parameters changes their email (which verifies the current password and upgrades the stored hash)
- **THEN** the response includes a new token pair, and the session that made the change stays signed in across its next requests and refreshes

#### Scenario: Refresh racing a password change
- **WHEN** another device's refresh request passes validation before the password change is saved, and its rotated refresh token is recorded after the revocation ran
- **THEN** the next refresh with that rotated token is rejected, and so is any API request made with the access token returned alongside it

#### Scenario: Other sessions' access tokens stop at once
- **WHEN** a user changes their password while another device holds an unexpired access token
- **THEN** that device's next API request with that access token is rejected as unauthorized

#### Scenario: Tokens from before this rule
- **WHEN** a client presents a refresh or access token issued before password-bound tokens were introduced
- **THEN** the token is rejected as unauthorized and the user is sent to the login page

### Requirement: Logout revokes the session server-side
The system SHALL provide a logout endpoint that accepts a refresh token and revokes it. Possession of the refresh token is the only credential it requires, so logout works even when the access token has already expired. The client SHALL call it on explicit logout. A failure of that call SHALL NOT stop the client from completing logout locally.

#### Scenario: Revoked after logout
- **WHEN** a user logs out and the same refresh token is later submitted for refresh
- **THEN** the refresh is rejected

#### Scenario: Logout while offline
- **WHEN** a user logs out and the logout request fails because the server is unreachable
- **THEN** the user is still signed out locally and sees the logged-out state

#### Scenario: Logout with an expired access token
- **WHEN** a user whose access token has expired logs out
- **THEN** their refresh token is revoked without the client first performing a token refresh

#### Scenario: Logout with an invalid token
- **WHEN** the logout endpoint receives a refresh token that is malformed or already revoked
- **THEN** it responds with a client error (not a server error), and the client still completes local logout

### Requirement: Client teardown removes all account-scoped data
On any logout, explicit or forced by a failed refresh, the client SHALL remove the stored tokens and cached user, all per-tab cached data (cached recommendations, cached search results, list/filter state), and the recent-search history. It SHALL also reset the browse settings held in memory (search term, "include adult", genre picks, and the applied browse filters and sort) to their defaults. A different user who then signs in within the same tab SHALL see none of the previous user's data or settings. This SHALL hold whichever page the user is on when the logout happens. In particular, no page SHALL write account-scoped data back to storage after the teardown has run (for example, while the page unmounts because of the logout).

#### Scenario: Switching accounts in one tab
- **WHEN** user A views their recommendations and searches, logs out, and user B logs in within the same browser tab
- **THEN** user B's recommendations page shows B's data (or a loading state), not A's cached recommendations, and B's recent searches don't include A's queries

#### Scenario: Forced logout clears the same data
- **WHEN** a session is ended because a token refresh failed
- **THEN** the same data is cleared as on an explicit logout

#### Scenario: Logging out from a page that caches its results
- **WHEN** user A is on the recommendations page (or the search results page) and logs out from there, and user B then logs in within the same tab and opens that page
- **THEN** B sees B's own data or a loading state, and no cached recommendations or search results from A are present in session storage after A's logout

#### Scenario: Adult content setting
- **WHEN** user A turns on "include adult" and picks a genre on Movies, signs out, and user B signs in within the same tab and opens Movies
- **THEN** B's results exclude adult titles and have no genre filter

### Requirement: Automatic retries never repeat writes
The authenticated API client SHALL automatically retry a request after a `500` response only when the request method is `GET`, `HEAD`, or `OPTIONS`. Requests with any other method SHALL surface the `500` to the caller without retrying.

#### Scenario: Read hits a transient 500
- **WHEN** a `GET` request receives a `500` and the retry succeeds
- **THEN** the caller receives the successful response

#### Scenario: Create hits a 500
- **WHEN** a `POST` that creates a list receives a `500`
- **THEN** the request is not re-sent and the caller receives the error, so at most one list can have been created

### Requirement: Token refresh is coordinated across tabs
When several tabs of the same browser need a token refresh at the same time, the client SHALL serialize their refresh attempts so that the refresh token is rotated only once. The other tabs SHALL then use the tokens the first one stored. Browsers may propagate storage changes between tabs with a delay, so a waiting tab can still submit the already-rotated token once. A tab whose refresh attempt is rejected SHALL NOT end the session if a different (newer) refresh token has been stored by another tab, either already or within a short grace period. It SHALL use the newly stored tokens instead.

#### Scenario: Two tabs wake up with expired tokens
- **WHEN** two open tabs of the app each send a request with the same expired access token at the same moment (e.g. after the computer wakes from sleep) and both get `401`
- **THEN** the refresh token is rotated exactly once (at most one refresh request succeeds), both tabs' requests are retried successfully with the new access token, and neither tab is sent to the login page

#### Scenario: Rotation reaches the other tab late
- **WHEN** a tab's refresh attempt is rejected because another tab just rotated the token, and that rotation becomes visible to this tab only after the rejection arrives
- **THEN** the tab waits briefly for it, adopts the new tokens, retries its request successfully, and is not sent to the login page

#### Scenario: Refresh token genuinely invalid in every tab
- **WHEN** the stored refresh token has been revoked (e.g. by a password reset) and two tabs both need a refresh
- **THEN** both tabs end the session and go to the login page, as with a single tab

### Requirement: A refresh that finishes after logout does not restore the session
If the user logs out while a token refresh is in flight, the client SHALL NOT store the tokens returned by that refresh. The client SHALL stay signed out.

#### Scenario: Logout during a slow refresh
- **WHEN** a token refresh is in progress and the user clicks Sign Out before the refresh response arrives
- **THEN** after the refresh response arrives, no access or refresh token is present in storage, and later API calls are sent without credentials

### Requirement: Each tab stays bound to the account it shows
A tab SHALL only send authenticated requests as the account it is currently displaying. When another tab of the same browser signs out, the tab SHALL clear its own per-tab cached data and show the signed-out state. When another tab signs in as a different account, the tab SHALL discard all state from the previous account and show the new account. When the stored account is the same user with updated profile data, the tab SHALL show the updated data without discarding state. Until the tab has caught up, any request it tries to send while the stored account differs from the account it displays SHALL fail without reaching the server.

#### Scenario: Other tab switches account
- **WHEN** tabs 1 and 2 both show account A, and tab 1 logs out and signs in as account B
- **THEN** tab 2 stops showing A's library and shows B's data (or a loading state), and nothing tab 2 does after the switch is saved to A

#### Scenario: Write attempted before the tab catches up
- **WHEN** tab 2 still displays account A, the stored session already belongs to account B, and the user clicks "mark watched" in tab 2
- **THEN** no request reaches the server, and B's library is unchanged

#### Scenario: Other tab signs out
- **WHEN** tabs 1 and 2 both show account A and the user signs out in tab 1
- **THEN** tab 2 shows the signed-out state, and its session storage holds no cached data from A

#### Scenario: Same account refreshed or edited elsewhere
- **WHEN** another tab of the same account rotates the tokens or saves a profile edit
- **THEN** this tab stays signed in on its current page, keeps its state, and shows the updated profile data

### Requirement: Token refresh and logout have their own rate limit
Token refresh and logout SHALL be rate-limited under their own limit, not the general anonymous daily limit. The limit SHALL be high enough that many users sharing one public IP address can each refresh hourly all day without being limited. A rate-limited request SHALL be answered with `429`.

#### Scenario: Many users behind one address
- **WHEN** 50 signed-in users behind the same public IP address each refresh their token 24 times in one day
- **THEN** every refresh succeeds

#### Scenario: Anonymous daily limit already used up
- **WHEN** the shared IP address has exhausted the general anonymous request limit for the day
- **THEN** token refresh and logout requests from that address still succeed

#### Scenario: Refresh flood
- **WHEN** one address sends refresh requests faster than the refresh limit allows
- **THEN** the excess requests get `429`

### Requirement: Public-data requests never end the session
A request for public TMDB data that is answered as unauthorized SHALL NOT end the session or send the user to the login page. The client SHALL retry it once without credentials.

#### Scenario: Expired token on a browse page
- **WHEN** a signed-in user's access token has expired and the browse page's TMDB request is answered `401`
- **THEN** the request is retried without credentials and the page loads, and the user stays signed in

### Requirement: Responses for a previous session are discarded
A response to a request made while one account was signed in SHALL NOT change what the app shows after that account has signed out. This applies to the library (watched, watchlist, ratings, lists), followed people, episode progress, the notifications and their error state, imports, profile updates and avatar changes, whether the response is a load or a write, and whether it succeeds or fails. A profile or avatar response SHALL also be ignored when the account it returns is not the one the tab is bound to, and a late profile response SHALL NOT store its tokens.

#### Scenario: Slow notifications poll across an account switch
- **WHEN** user A signs out while A's notifications poll is still in flight, user B signs in in the same tab, and A's response then arrives
- **THEN** B's bell shows only B's notifications and unread count, never A's

#### Scenario: B's library load fails
- **WHEN** user A signs out while A's watched-history load is in flight, user B signs in, A's response arrives, and B's own watched-history load fails
- **THEN** B sees the load error, not A's watched history

#### Scenario: Notifications error state after sign-out
- **WHEN** A's last notifications poll failed and A signs out, then B signs in
- **THEN** B's bell doesn't show A's error until B's own poll has run

#### Scenario: Episode progress saved across an account switch
- **WHEN** user A saves a show's episode progress, signs out before the response arrives, and user B signs in and opens the same show
- **THEN** B sees B's own progress for that show, not A's

#### Scenario: Password change answered after an account switch
- **WHEN** user A saves a new password, signs out before the response arrives, user B signs in in the same tab, and A's response (with A's new tokens) then arrives
- **THEN** the tab stays signed in as B with B's tokens, and no other tab switches to A

#### Scenario: Avatar upload answered after an account switch
- **WHEN** user A uploads a photo, signs out before the response arrives, and user B signs in in the same tab
- **THEN** B's name, email and photo stay B's when A's response arrives

### Requirement: A forced logout returns the user to their page after signing in
When the session ends because a token refresh was rejected, the client SHALL send the user to the sign-in page. After signing in, the user SHALL return to the page they were on, with the same address (path, query and fragment), unless that page is a sign-in, registration or password-reset page. When the session ends on purpose instead (the user signs out, deletes the account, or signs out in another tab), the next sign-in in that tab SHALL go to the default page. A request answered `401` after another tab signed out or switched accounts (the stored account is no longer the one this tab shows) SHALL fail without a forced logout, so the tab follows the other tab's change instead. A user who opens a protected page while signed out SHALL still return to it after signing in.

#### Scenario: Session expires on a list page
- **WHEN** a user is on `/lists/7?sort=title` and a request triggers a token refresh that the server rejects
- **THEN** the user lands on the sign-in page, and after signing in they are on `/lists/7?sort=title`

#### Scenario: Sign out, then someone else signs in
- **WHEN** user A is on `/search?q=something` and signs out, and user B signs in within the same tab
- **THEN** B lands on the default page, not `/search?q=something`

#### Scenario: Signed out in another tab
- **WHEN** user A is on `/lists/7` in one tab and signs out in another tab, and then signs in again in the first tab
- **THEN** the first tab lands on the default page

#### Scenario: A 401 arrives just after another tab signed out
- **WHEN** user A is on `/lists/7` in one tab with a request in flight, signs out in another tab, and the first tab's request is answered `401` before its storage event is handled
- **THEN** the first tab is not reloaded to the sign-in page with `/lists/7` as its return address, and the next sign-in there lands on the default page

#### Scenario: Opening a link while signed out
- **WHEN** a signed-out user opens a link to `/lists/7` and signs in
- **THEN** they land on `/lists/7`

### Requirement: TMDB requests carry only this tab's account, once per token
TMDB proxy requests SHALL carry the access token only while the stored account is the one this tab shows. Once the proxy answers `401` for a token, later TMDB requests SHALL be sent without it until a different token is stored, so an expired token doesn't make every request go out twice.

#### Scenario: Another tab switched accounts
- **WHEN** another tab has signed in as a different account and this tab hasn't reloaded yet
- **THEN** this tab's TMDB requests go out without that account's token

#### Scenario: Expired token while browsing
- **WHEN** the access token has expired and the user opens three detail pages before any other request refreshes it
- **THEN** only the first TMDB request is sent with the expired token; the rest go out once, without it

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

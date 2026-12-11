# cross-tab-sync Specification

## Purpose

Keeps the user's open tabs of the app in step: a library change made in one tab shows up in the others without a manual reload, and nothing ever crosses between accounts.

## Requirements

### Requirement: Library changes reach the user's other tabs
When a change to the user's library succeeds in one tab (watched, watchlist, ratings, Didn't finish, lists and their items, follows, titles hidden from notifications or from For You, episode progress, notifications marked seen, an import, a bulk removal or clearing the library), every other open tab of the app signed in to the same account SHALL show the change without the user reloading the page. Only the names of the changed collections and the account SHALL be sent between tabs, never library data. A change that failed SHALL NOT be announced.

#### Scenario: Marked watched in another tab
- **WHEN** the user has the Watchlist open in tab A and marks one of its titles watched from its detail page in tab B
- **THEN** tab A's Watchlist shows the title as watched within a few seconds, and its watched filter and rate prompt count follow

#### Scenario: Watched add empties the shelf elsewhere
- **WHEN** a title on the Didn't finish shelf is marked watched in tab B
- **THEN** tab A's Didn't finish shelf no longer lists it

#### Scenario: Bell read in one tab
- **WHEN** the user opens the bell in tab B and its unread items are marked seen
- **THEN** tab A's bell badge clears

#### Scenario: Import in one tab
- **WHEN** an import of 1,200 watched titles finishes in tab B
- **THEN** tab A reloads its watched history once, not once per batch

#### Scenario: Failed write
- **WHEN** a write in tab B fails
- **THEN** no other tab reloads because of it

### Requirement: A background reload never disturbs what a tab shows
A tab reloading because of another tab's change SHALL keep showing its current content until the new data arrives, SHALL NOT show a loading placeholder or a load error for that reload, and SHALL apply the result only under the existing rules that keep a newer write in that tab from being undone. A tab that isn't visible SHALL reload only once it is shown again, once for all changes announced meanwhile.

#### Scenario: Page open during the reload
- **WHEN** tab A shows its Watched page and another tab's change starts a background reload
- **THEN** the grid stays on screen, with no skeleton, until the updated list replaces it

#### Scenario: Background reload fails
- **WHEN** tab A's background reload gets an error
- **THEN** tab A keeps its current content and shows no error for it

#### Scenario: Hidden tab
- **WHEN** five changes are announced while tab A is in the background
- **THEN** tab A makes no request until it is shown, then reloads each changed collection once

### Requirement: Tab messages never cross accounts
A tab SHALL ignore a change message unless it is signed in to the same account as the tab that sent it. Signed-out tabs SHALL ignore every message. In a browser without cross-tab messaging, tabs SHALL behave as before, without errors.

#### Scenario: Different account in another window
- **WHEN** tab A is signed in as Alice and a tab signed in as Bob announces a change
- **THEN** tab A makes no request

#### Scenario: Signed out
- **WHEN** a tab on the sign-in page receives a change message
- **THEN** it makes no request

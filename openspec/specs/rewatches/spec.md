# rewatches Specification

## Purpose

Lets a user record that they watched a title again, with when and where, without changing what "watched" means anywhere else in the app.

## Requirements

### Requirement: A watched title can log rewatches
A title the user has marked watched SHALL offer "Log a rewatch" on its detail page and its Watched card. It SHALL open the Mark as Watched dialog, with the same choices of date, time zone handling, runtime and platform, titled for a rewatch. A rewatch SHALL be refused for a title that isn't watched. The first watch, the title's watched status and everything that reads it SHALL stay unchanged. A user SHALL be able to log at most 20,000 rewatches.

#### Scenario: Log a rewatch
- **WHEN** the user watched "Heat" in 2024 and logs a rewatch today on Netflix
- **THEN** "Heat" shows "Watched 2×", its first watch is still the 2024 one, and the rewatch has today's date and Netflix

#### Scenario: Not watched
- **WHEN** a rewatch is sent for a title the user hasn't marked watched
- **THEN** it is refused, and nothing is stored

### Requirement: Viewings are shown with their dates
The detail page and the Watched page SHALL show how many times a title was watched when it has rewatches ("Watched 3×"), and SHALL list every viewing's day, first watch included, each day being the one the viewing was logged in. The earliest viewing SHALL be the one called the first watch, also when it was logged after the title was marked watched. Each rewatch SHALL be removable on its own; the stored watch SHALL be removed only by unmarking the title.

#### Scenario: Three viewings
- **WHEN** a title was watched in 2019 and rewatched in 2022 and 2026
- **THEN** it shows "Watched 3×" and lists the three days

#### Scenario: Remove one rewatch
- **WHEN** the user removes the 2022 rewatch
- **THEN** the title shows "Watched 2×", and the first watch is unchanged

#### Scenario: An older viewing logged later
- **WHEN** the user marks a title watched today and then logs a 2020 viewing
- **THEN** the list calls the 2020 viewing the first watch, and the title's stored watch keeps today's date

### Requirement: Unmarking a title with rewatches asks first
Unmarking a watched title that has rewatches SHALL ask first, saying how many rewatches go with it, and on confirmation SHALL remove the watch and all its rewatches, without Undo. Unmarking a title without rewatches SHALL stay instant with Undo. Removing watched titles in bulk or clearing the watched history SHALL remove their rewatches too, and their confirm SHALL say so, with the number when it is known.

#### Scenario: Unmark with rewatches
- **WHEN** the user unmarks a title with 2 rewatches
- **THEN** the app asks "Also removes 2 rewatches", and on confirmation the title is unwatched with no rewatches left

#### Scenario: Unmark without rewatches
- **WHEN** the user unmarks a title without rewatches
- **THEN** it is unwatched at once, with Undo

### Requirement: Rewatches belong to the account
Rewatches SHALL be visible and changeable only by their owner, SHALL be removed by clearing the library and by deleting the account, SHALL be named in the Danger Zone's description, and SHALL stay in step across open tabs.

#### Scenario: Another tab
- **WHEN** the user logs a rewatch in one tab while the Watched page is open in another
- **THEN** the other tab shows the new count

### Requirement: The Letterboxd export includes rewatches
The Letterboxd export SHALL have one diary row per viewing of a movie, each dated on its day. Every row after the earliest SHALL be marked as a rewatch, and the rating and review SHALL be on the earliest only.

#### Scenario: A rewatched film
- **WHEN** the user exports for Letterboxd a film watched in 2020 and rewatched in 2026
- **THEN** the file has a 2020 row and a 2026 row marked as a rewatch

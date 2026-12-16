# mark-watched Specification

## Purpose

Defines what the Mark as Watched dialog prefills, what the user can edit before confirming, and how it behaves when part of its TMDB data is missing.

## Requirements

### Requirement: Watch runtime is prefilled and editable
The Mark as Watched dialog SHALL let the user edit the runtime in minutes for movies and TV shows, and SHALL accept only whole non-negative numbers or an empty value. For a movie it SHALL be prefilled with the movie's runtime. For a TV show it SHALL be prefilled with the number of episodes times the episode runtime when TMDB provides both as positive numbers, using the latest aired episode's runtime when the show lists no episode runtime. Otherwise the field SHALL be empty. The value the user confirms SHALL be the value recorded.

#### Scenario: Whole series prefill
- **WHEN** the user marks a TV show watched whose TMDB data has 62 episodes and a 47-minute episode runtime
- **THEN** the runtime field shows 2914 and the user can change it before confirming

#### Scenario: Show without episode runtime
- **WHEN** TMDB lists no episode runtime and no latest-episode runtime for a show
- **THEN** the runtime field is empty and editable, and confirming without a value records no runtime

#### Scenario: User correction is kept
- **WHEN** the user changes a prefilled movie runtime from 139 to 150 and confirms
- **THEN** the watch is recorded with 150 minutes

### Requirement: Missing provider data keeps the runtime
When the title's details load but its provider data is missing or malformed, the dialog SHALL still prefill the runtime and SHALL offer only the "Other" platform choice. When the details themselves fail to load, the dialog SHALL stay usable with an empty runtime and the "Other" platform choice.

#### Scenario: Provider part malformed
- **WHEN** the details response has a runtime but no usable watch-provider data
- **THEN** the runtime is prefilled and the platform list contains only "Other"

### Requirement: The dialog holds while saving
While a Mark as Watched save is in flight, the dialog SHALL show it is saving and SHALL NOT close by Cancel, the close button, the mask or Escape, and a second confirm SHALL NOT send a second save. A save that succeeds SHALL close the dialog. A save that fails SHALL show the error and leave the dialog open with the runtime and platform as entered, so the user can retry.

#### Scenario: Slow save
- **WHEN** a user confirms Mark as Watched and the save takes a few seconds
- **THEN** the confirm button shows it is saving, and pressing Escape or Cancel doesn't close the dialog

#### Scenario: Failed save
- **WHEN** the save fails
- **THEN** an error is shown and the dialog stays open with the runtime and platform the user entered

#### Scenario: Success
- **WHEN** the save succeeds
- **THEN** the dialog closes and the title is marked watched

### Requirement: Platform choices follow the user's region
The Mark as Watched platform list SHALL offer the providers TMDB lists for the user's region, falling back to the US when it lists none there. "Other" SHALL always be offered. When the region changes while the dialog is open, only the platform list SHALL follow it: the runtime and anything else the user entered SHALL be kept.

#### Scenario: Region with providers
- **WHEN** a user whose region is India marks a movie watched that streams on Indian services
- **THEN** the platform list offers those services and "Other"

#### Scenario: Region changes while the dialog is open
- **WHEN** the user has typed 95 into the runtime and the region changes (for example, from another tab)
- **THEN** the platform list shows the new region's providers and the runtime still reads 95

### Requirement: Marking several titles watched uses the bulk dialog
Marking a single title watched SHALL keep using the Mark as Watched dialog. Marking a selection of titles watched together SHALL use the bulk dialog instead, which prefills each title's runtime by the same rule as the single dialog (a movie's runtime; for TV, episodes × episode runtime, falling back to the last aired episode's runtime) and records no platform.

#### Scenario: Bulk runtime for a series
- **WHEN** a selected TV show has 20 episodes of 45 minutes
- **THEN** its watched entry records 900 minutes

#### Scenario: Single title unchanged
- **WHEN** the user marks one title watched from its card
- **THEN** the Mark as Watched dialog opens as before

### Requirement: The dialog sets the watch date
Mark as Watched SHALL offer a "Date watched" choice of Today (the default), Yesterday, or a picked calendar date. Dates after the device's today and dates before 1900 SHALL NOT be selectable. Today SHALL log the watch at the moment it is saved. Yesterday or a picked date SHALL log the watch at noon of that day in the device's time zone, with the device's time zone recorded, so the watch's day is the chosen day wherever it is shown.

#### Scenario: Default is today
- **WHEN** the user opens Mark as Watched and confirms without touching the date
- **THEN** the watch is logged at the current time, as before

#### Scenario: Yesterday
- **WHEN** a user whose device is set to `Asia/Kolkata` picks Yesterday on 2026-12-11 and confirms
- **THEN** the entry's watch day is 2026-12-10 and its logged time zone is `Asia/Kolkata`

#### Scenario: A picked date years ago
- **WHEN** the user picks 14-02-2016 and confirms
- **THEN** the Watched page shows 14-02-2016 for that title and the Stats heatmap and monthly activity count it in February 2016

#### Scenario: Future dates can't be picked
- **WHEN** the user opens the date picker
- **THEN** days after the device's today are disabled

### Requirement: The single watched add accepts a past watch time
`POST /api/watched/` SHALL accept an optional `watchedAt`. A value more than 5 minutes ahead of the server's clock, or before 1900-01-01, SHALL be rejected with a 400 that names the field. A missing or null `watchedAt` SHALL be stored as the current time. When the title is already watched, the existing entry SHALL be returned unchanged, whatever `watchedAt` was sent.

#### Scenario: Valid past time
- **WHEN** a client posts a new watched title with `watchedAt` of 2020-05-01T06:30:00Z
- **THEN** the response is 201 and the entry's `watchedAt` is that instant

#### Scenario: Future time
- **WHEN** a client posts a watched title with `watchedAt` one day ahead of the server clock
- **THEN** the response is 400 with an error on `watchedAt` and nothing is stored

#### Scenario: Already watched
- **WHEN** a client posts a title that is already watched with a different `watchedAt`
- **THEN** the response is 200 with the stored entry's original `watchedAt`

### Requirement: The user's services come first in the platform list
The Mark as Watched platform list SHALL offer the user's own services that the region has first, those that have the title before those that don't, then the other providers of the region, then "Other". Each service SHALL appear once. With no services saved, the list SHALL be as before. Nothing SHALL be picked for the user.

#### Scenario: Own service without the title
- **WHEN** a user with Netflix and MUBI saved marks a movie watched that streams on Netflix and Hulu
- **THEN** the list reads Netflix, MUBI, Hulu, Other, with nothing picked

#### Scenario: No services saved
- **WHEN** a user who saved no services opens the dialog
- **THEN** the list holds the region's providers of the title and "Other"

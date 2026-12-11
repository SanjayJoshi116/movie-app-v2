## ADDED Requirements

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

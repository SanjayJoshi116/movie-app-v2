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

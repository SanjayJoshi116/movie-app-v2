# my-services Specification

## Purpose
Lets a user say which streaming services they have, so the app can point at what they can watch without paying more.
## Requirements
### Requirement: The user keeps a list of their services
Edit Profile SHALL let the user pick the streaming services they have from those TMDB lists for their region, for movies and TV together, searchable by name, and remove any of them. The list SHALL be kept with the account, so it is the same on every device. Services known to only rent or sell titles SHALL NOT be offered. A change SHALL show as saved only once the server accepted it, and a failure SHALL be reported and leave the list as it was. Adding or removing one service SHALL NOT change any other, also when the list was changed on another device meanwhile.

#### Scenario: Pick services
- **WHEN** a user whose region is India picks Netflix and Amazon Prime Video
- **THEN** both are in their list, also after signing in on another device

#### Scenario: Changed on another device meanwhile
- **WHEN** a phone shows Netflix only, the user adds Hulu on a laptop, and then picks Prime Video on the phone without reloading
- **THEN** all three are saved, and the phone shows all three

#### Scenario: Stores left out
- **WHEN** a user whose region is the US searches the picker for "Apple TV"
- **THEN** it offers the subscription service and not Apple TV Store

#### Scenario: Save fails
- **WHEN** the request to save fails
- **THEN** an error is shown and the list is as before

#### Scenario: Choices can't be loaded
- **WHEN** TMDB's list of services fails to load
- **THEN** the picker says so with a Retry, and the saved services are still shown and can be removed

### Requirement: Services are matched against the region shown
A saved service SHALL count as the user's only where TMDB lists that service for the region shown. A saved service that the user's region doesn't have SHALL stay in the list, marked as not offered in that region.

#### Scenario: Region changed
- **WHEN** a user with Hulu saved changes their region to Germany
- **THEN** Hulu stays in the list, marked as not offered in Germany, and no title in Germany counts as on their services because of it

### Requirement: A change of services reaches the user's other tabs
A successful change of the services SHALL reach the user's other open tabs under the same rules as every other library change.

#### Scenario: Two tabs
- **WHEN** the user adds a service in tab B while tab A shows a title on that service
- **THEN** tab A marks the service as the user's without a page reload

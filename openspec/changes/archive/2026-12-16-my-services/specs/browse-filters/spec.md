## ADDED Requirements

### Requirement: Browse grids can show only titles on the user's services
The filter panel SHALL offer "On my services" on Movies, TV and Anime. Applied, the grid SHALL list only titles TMDB has on at least one of the user's services in the user's region, combined with every other filter, with no extra request per title. With no services saved, the control SHALL be off, disabled, and say where to add them. When the services or the region change, an active filter SHALL follow. When the services can't be loaded, the grid SHALL show an error with Retry, never unfiltered titles.

#### Scenario: Two services and a genre
- **WHEN** a user with Netflix and Prime Video saved applies "On my services" and "Comedy"
- **THEN** the grid lists comedies that are on either service in their region

#### Scenario: No services saved
- **WHEN** a user without services opens the filter panel
- **THEN** "On my services" can't be turned on, and the panel says to add services in Edit Profile

#### Scenario: Last service removed
- **WHEN** the filter is applied and the user removes their last service
- **THEN** the filter is no longer applied and the grid shows titles without it

#### Scenario: Services can't be loaded
- **WHEN** the filter is applied and the request for the user's services fails
- **THEN** the grid shows an error with Retry

## MODIFIED Requirements

### Requirement: Filters count as active only when a real filter is set
The browse grid SHALL treat filters as active only when at least one of year
range, rating range, language, runtime range, genre or "On my services" has a
value, or a non-default sort is chosen. The adult-content switch on its own and
a default sort SHALL NOT make filters active. While filters are inactive, the
category buttons SHALL select what the grid shows.

#### Scenario: Apply with nothing set
- **WHEN** the user opens the filter panel, changes nothing and presses Apply
- **THEN** the category buttons still change the grid's results

#### Scenario: Reset re-enables categories
- **WHEN** the user applies a year filter and then presses Reset
- **THEN** the category buttons change the grid's results again

#### Scenario: Only "On my services"
- **WHEN** the user applies "On my services" and nothing else
- **THEN** filters are active and the grid shows titles on those services

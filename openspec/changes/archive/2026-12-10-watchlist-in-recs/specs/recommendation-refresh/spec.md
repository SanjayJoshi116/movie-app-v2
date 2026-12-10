## ADDED Requirements

### Requirement: Watchlist changes don't trigger a recommendation refresh
Adding, removing, pinning, bulk-importing or clearing watchlist titles SHALL NOT schedule a recommendation refresh. The watchlist's effect on served sections SHALL apply when they are served; watchlist-seeded sections SHALL reflect the watchlist as of the most recent refresh.

#### Scenario: Add to watchlist
- **WHEN** a user adds a title to the watchlist
- **THEN** no recommendation refresh is scheduled

#### Scenario: Section catches up
- **WHEN** a user adds a title to the watchlist and later marks another title watched
- **THEN** the refresh that the watched change schedules can seed a section from the new watchlist title

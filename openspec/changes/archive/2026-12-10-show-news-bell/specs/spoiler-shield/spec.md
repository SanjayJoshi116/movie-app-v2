## MODIFIED Requirements

### Requirement: The guide opens on the user's current season
When the show page's address names a season (`?season=n`) that the show has, the Episode Guide SHALL open on that season. Otherwise, when the user has episode progress for a show, the Episode Guide SHALL open on the tracked season if the show has it, instead of the first season. Without progress, or when the tracked season isn't in the show's season list, it SHALL open on the first regular season as before. A season value that isn't a whole number or names a season the show doesn't have SHALL be ignored. Changing progress while on the page SHALL NOT switch the season the user is viewing. Opening on a named season SHALL NOT turn the spoiler shield off.

#### Scenario: Tracked mid-show
- **WHEN** a user tracking S03E02 opens the show's page
- **THEN** the Episode Guide shows season 3

#### Scenario: Progress saved while viewing
- **WHEN** the user is viewing season 1 in the guide and presses "Next Episode" to move from S02E10 to S03E01
- **THEN** the guide stays on season 1, and season 3's episodes up to episode 1 are no longer hidden

#### Scenario: Season in the address
- **WHEN** a user tracking S03E02 opens `/tv/<id>?season=4` from a season notification
- **THEN** the Episode Guide shows season 4, with episodes past the user's progress hidden

#### Scenario: Unknown season in the address
- **WHEN** the address says `?season=99` and the show has 5 seasons
- **THEN** the guide opens on the tracked season as if no season were named

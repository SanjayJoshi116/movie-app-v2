## MODIFIED Requirements

### Requirement: Episodes past the user's progress are hidden
When the user has episode progress for a show, has not marked the show as watched, and the "Hide spoilers" preference is on, the Episode Guide SHALL hide the title, still image, overview and score of every special (season 0) and of every regular-season episode that comes after the tracked episode (a later episode in the same season, or any episode in a later season). The tracked episode itself and every regular-season episode before it SHALL be shown as usual. A hidden episode SHALL still show its episode number, air date and runtime, and SHALL be labelled as hidden to avoid spoilers.

#### Scenario: Later episode in the current season
- **WHEN** a user tracking a show at S02E04 opens its Episode Guide on season 2
- **THEN** episodes 1–4 show their titles, and episodes 5 onward show their number, air date and runtime but no title and no score, and are labelled as hidden

#### Scenario: Later season
- **WHEN** a user tracking a show at S02E04 switches the Episode Guide to season 3
- **THEN** every episode of season 3 is hidden

#### Scenario: Earlier season
- **WHEN** a user tracking a show at S02E04 switches the Episode Guide to season 1
- **THEN** every episode of season 1 shows its title, still and overview

#### Scenario: Show not tracked
- **WHEN** a user with no episode progress for a show opens its Episode Guide
- **THEN** no episode is hidden

#### Scenario: Show marked as watched
- **WHEN** a user has marked a show as watched and also has episode progress for it
- **THEN** no episode is hidden

#### Scenario: Specials
- **WHEN** a user tracking a show at S01E02 switches the Episode Guide to Specials
- **THEN** every special is hidden, each with its own control to reveal it

#### Scenario: Specials with the shield not applying
- **WHEN** a user who doesn't track a show, has marked it watched, or has turned "Hide spoilers" off opens its Specials
- **THEN** no special is hidden

### Requirement: Hidden content is absent, not obscured
A hidden episode's title, overview and score SHALL NOT be present in the page, so assistive technology cannot read them, and its still image SHALL NOT be requested.

#### Scenario: Screen reader on a hidden episode
- **WHEN** a screen reader user expands a hidden episode
- **THEN** they hear that the episode is hidden to avoid spoilers and the reveal control, not its title, overview or score

#### Scenario: Still not downloaded
- **WHEN** a hidden episode is expanded
- **THEN** no request is made for that episode's still image

### Requirement: A hidden episode can be revealed
Each hidden episode SHALL offer a control that reveals its title, still, overview and score. The control SHALL name the episode by number (for example "Show details for episode 5"). Revealing one episode SHALL NOT reveal any other. A revealed episode SHALL stay revealed while the user stays on that show's page, including after switching seasons and back.

#### Scenario: Reveal one episode
- **WHEN** a user tracking S02E04 reveals season 2 episode 6
- **THEN** episode 6 shows its title, still, overview and score, and episodes 5 and 7 stay hidden

#### Scenario: Reveal survives a season switch
- **WHEN** the user reveals season 2 episode 6, switches to season 3 and back to season 2
- **THEN** episode 6 is still revealed

#### Scenario: Reveal a special
- **WHEN** a user tracking S02E04 opens Specials and reveals episode 3
- **THEN** that special shows its details, and the other specials stay hidden

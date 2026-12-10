## MODIFIED Requirements

### Requirement: A person's work behind the camera counts
For a follow whose scope is `all`, a followed person's new releases SHALL include titles they worked on in any crew job (directing, writing, producing, composing and every other job), not only titles they acted in. For other scopes, the follow's scope decides which credits count. A title SHALL appear once however many jobs the person had on it. Appearances as themselves on talk shows and news programmes SHALL NOT count as releases.

#### Scenario: Follow a director
- **WHEN** a user follows a director with scope `all` who directed a film released in the last 30 days and has no acting credit on it
- **THEN** that film appears in the user's notifications

#### Scenario: Several jobs on one title
- **WHEN** a followed person directed, wrote and produced the same new film
- **THEN** the film appears once

#### Scenario: Talk-show appearance
- **WHEN** a followed actor appears as themselves on a talk show episode aired this week
- **THEN** the talk show doesn't appear in the notifications

## ADDED Requirements

### Requirement: Notification items say the person's role
Each notification item and each "New from" item SHALL carry the person's role on that title, limited to the roles the follow's scope counts: "as <character>" for acting (or "Acting" when the character is unknown), the crew job name for crew work, several roles joined with commas, at most two named and the rest left out. The bell SHALL show it next to the person's name. A role text SHALL be stored and shown as plain text.

#### Scenario: Director
- **WHEN** a followed person directed a film in the notification window
- **THEN** its item reads "New from <name> · Director"

#### Scenario: Actor with a character
- **WHEN** a followed actor plays "Tyler Durden" in a new film
- **THEN** the item's role reads "as Tyler Durden"

#### Scenario: Several jobs
- **WHEN** the person wrote, directed and produced the title under scope `all`
- **THEN** the role names two of those jobs, not all three

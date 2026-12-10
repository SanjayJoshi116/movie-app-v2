# follow-scopes Specification

## Purpose

Lets a user say which of a followed person's work they care about (everything, acting only, or directing and writing only), so following an actor doesn't bring every title they produced.

## Requirements

### Requirement: Each follow has a scope
Every followed person SHALL have a scope: `all`, `acting` or `directing_writing`. A new follow SHALL start at `all`, and existing follows SHALL read as `all`. The follow list answer SHALL include each follow's scope. A request with any other scope value SHALL be refused with a 400 and change nothing.

#### Scenario: New follow
- **WHEN** the user follows a person
- **THEN** the follow's scope is `all`

#### Scenario: Bad value
- **WHEN** a scope change sends `scope: "producing"`
- **THEN** the server answers 400 and the scope is unchanged

### Requirement: The scope can be changed where follows are managed
The Following page SHALL offer a scope picker on each followed person's card, and a person's page SHALL offer one beside the Follow button while the person is followed. Picking a scope SHALL save it and show the new scope only after the server accepted it; a failure SHALL be reported and leave the previous scope shown. Changing a scope SHALL refresh the notifications soon, as a follow change does.

#### Scenario: Acting only
- **WHEN** the user sets an actor's scope to Acting on the Following page
- **THEN** the picker shows Acting and the bell refreshes

#### Scenario: Save fails
- **WHEN** the scope change request fails
- **THEN** an error is shown and the picker shows the previous scope

### Requirement: The scope decides which of a person's titles count
For a follow with scope `acting`, only titles the person acts in SHALL count as theirs; for `directing_writing`, only titles where they hold a Directing, Writing or Creator credit; for `all`, every title as today. The scope SHALL apply to that person's notifications, to what mark-seen records for them, and to their "New from" section. A title left out for one follow SHALL still appear through another followed person whose scope includes it.

#### Scenario: Actor who produces
- **WHEN** a followed actor with scope `acting` executive-produced a show released this week and acted in nothing new
- **THEN** the show doesn't appear in the notifications or in "New from" that actor

#### Scenario: Director who cameos
- **WHEN** a followed director with scope `directing_writing` has a cameo in a new film they didn't direct or write
- **THEN** that film doesn't appear for them

#### Scenario: Another follow brings it
- **WHEN** a title is out of scope for one followed person but another followed person directed it under scope `all`
- **THEN** the title appears once, for the second person

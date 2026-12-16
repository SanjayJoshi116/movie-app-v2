## ADDED Requirements

### Requirement: Hours Watched says what it leaves out
The Stats answer SHALL include how many of the user's watched titles have no runtime. When there are any, the Hours Watched card SHALL say how many aren't counted, in visible text. Its explanation SHALL say that runtimes come from the user or, when left blank, from TMDB, and that a show's is an estimate from its episode count.

#### Scenario: Some without a runtime
- **WHEN** a user's 100 watched titles include 12 without a runtime
- **THEN** the Hours Watched card shows the hours of the other 88 and says 12 titles aren't counted

#### Scenario: All have one
- **WHEN** every watched title has a runtime
- **THEN** the card says nothing about missing runtimes

## MODIFIED Requirements

### Requirement: Stats says when title details wait for tomorrow's budget
The Stats answer SHALL include how many of the user's watched titles still wait for their TMDB details (genres, original language, release year or runtime missing and not yet answered, or due for a recheck, and not settled as unknown to TMDB), and whether the user's daily budget of background TMDB title fetches is used up for the current day. When at least one title waits and the budget is used up, the Stats page SHALL show a note saying details for that many titles are still being fetched and more will come tomorrow. Otherwise it SHALL show no such note. Answering SHALL NOT call TMDB or spend budget.

#### Scenario: Big import, budget spent
- **WHEN** a user imported 5,000 watched titles, 1,000 have been filled today and the budget is used up
- **THEN** Stats shows its charts from what's filled, and a note that details for 4,000 titles are still being fetched, more tomorrow

#### Scenario: Still filling within budget
- **WHEN** 40 titles wait for details and today's budget isn't used up
- **THEN** no note is shown

#### Scenario: Everything filled
- **WHEN** no watched title waits for details, whatever the budget
- **THEN** no note is shown

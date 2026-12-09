## ADDED Requirements

### Requirement: Stats says when title details wait for tomorrow's budget
The Stats answer SHALL include how many of the user's watched titles still wait for their TMDB details (genres, original language or release year missing, or due for a recheck, and not settled as unknown to TMDB), and whether the user's daily budget of background TMDB title fetches is used up for the current day. When at least one title waits and the budget is used up, the Stats page SHALL show a note saying details for that many titles are still being fetched and more will come tomorrow. Otherwise it SHALL show no such note. Answering SHALL NOT call TMDB or spend budget.

#### Scenario: Big import, budget spent
- **WHEN** a user imported 5,000 watched titles, 1,000 have been filled today and the budget is used up
- **THEN** Stats shows its charts from what's filled, and a note that details for 4,000 titles are still being fetched, more tomorrow

#### Scenario: Still filling within budget
- **WHEN** 40 titles wait for details and today's budget isn't used up
- **THEN** no note is shown

#### Scenario: Everything filled
- **WHEN** no watched title waits for details, whatever the budget
- **THEN** no note is shown

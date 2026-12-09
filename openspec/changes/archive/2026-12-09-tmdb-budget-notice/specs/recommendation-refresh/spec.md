## ADDED Requirements

### Requirement: Recommendations say when titles wait for tomorrow's budget
A stored recommendation result SHALL record how many of the titles it was built from (watched titles and titles rated above 4) had no TMDB details because none could be fetched yet. Both recommendation answers SHALL include that count (0 with no stored result) and whether the user's daily budget of background TMDB title fetches is used up for the current day. When the count is above 0 and the budget is used up, the For You page SHALL show a note saying recommendations use part of the library for now and when the rest come: tomorrow when the count is at most one day's budget, otherwise up to one day's budget each day. Answering SHALL NOT call TMDB or spend budget.

#### Scenario: Library larger than today's budget
- **WHEN** a user imported 3,000 titles today, the metadata backfill and earlier refreshes used up today's budget, and the latest refresh ends with 2,000 of them still without details
- **THEN** the stored result records 2,000 titles without details, and For You shows the note

#### Scenario: Capped but budget left
- **WHEN** a refresh leaves titles without details because of the per-refresh limit, and today's budget isn't used up
- **THEN** no note is shown

#### Scenario: Nothing missing
- **WHEN** every source title has details
- **THEN** no note is shown

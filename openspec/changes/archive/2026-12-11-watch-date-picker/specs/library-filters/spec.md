## MODIFIED Requirements

### Requirement: Newly watched titles appear first
A title marked as watched SHALL appear in the watched list straight away, placed where the server's newest-first order (by watch time) puts it: at the front when logged as Today, and among earlier watches when logged with an earlier date. Home's Recently Watched strip SHALL show it without a reload when it is among the newest watches.

#### Scenario: Mark watched then open Home
- **WHEN** the user has 20 watched movies, marks another movie watched, and opens Movies
- **THEN** that movie is the first poster in Recently Watched

#### Scenario: Marked with an earlier date
- **WHEN** the user's newest watch is from 2026-12-01 and they mark a movie watched with the date 2025-06-15
- **THEN** that movie is listed after every watch newer than 2025-06-15 on the Watched page sorted newest first, without a reload

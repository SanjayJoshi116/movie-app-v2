## ADDED Requirements

### Requirement: Saved TMDB data is announced once
While the TMDB data the app receives is a saved copy (the proxy marks it stale), the app SHALL show a single notice in the app shell saying TMDB can't be reached right now and that saved data, which may be out of date, is shown. While TMDB is reported unavailable with nothing saved, the notice SHALL instead say some pages can't load until TMDB is back. The notice SHALL appear once however many pages or requests are affected, SHALL be announced politely to screen readers, and SHALL disappear when an answer TMDB itself just gave arrives; an answer from a copy that is still fresh SHALL leave it as it is. The user SHALL be able to close it; it SHALL show again only after such an answer and a later stale or unavailable one. Pages SHALL render saved data like any other data.

#### Scenario: Browsing during an outage
- **WHEN** the user opens Movies and then a title while TMDB is down and both answers come back stale
- **THEN** both pages show the saved data, and one notice is shown in the shell

#### Scenario: TMDB recovers
- **WHEN** a later answer comes straight from TMDB
- **THEN** the notice disappears

#### Scenario: A fresh copy during the outage
- **WHEN** the notice is shown and a request is answered from a copy that is still fresh
- **THEN** the notice stays

#### Scenario: Closed by the user
- **WHEN** the user closes the notice and further answers are still stale
- **THEN** the notice stays closed until TMDB has answered fresh and then stale again

#### Scenario: Unavailable with nothing saved
- **WHEN** a request is answered `503` with code `tmdb_unavailable`
- **THEN** the page shows its usual error state with Retry, and the shell's notice says some pages can't load until TMDB is back, not that saved data is shown

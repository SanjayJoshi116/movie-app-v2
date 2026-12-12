## ADDED Requirements

### Requirement: Live checks run weekly in CI
CI SHALL run the live TMDB checks on its weekly schedule and on a manual start, in a job of their own that reads the TMDB key from a repository secret. That job SHALL NOT run on a push or pull request, and no other job SHALL receive the key. When the secret is not set, the job SHALL pass with a notice saying the key is missing instead of failing. A failure's output SHALL NOT contain the key.

#### Scenario: TMDB changes a response shape
- **WHEN** TMDB stops returning a field a shape check relies on
- **THEN** the next weekly run's live job fails, naming the check

#### Scenario: Pull request
- **WHEN** a pull request runs CI
- **THEN** the live job doesn't run and no job can read the key

#### Scenario: Secret not set
- **WHEN** the scheduled run starts and the repository has no TMDB key secret
- **THEN** the live job passes with a notice that the key is missing

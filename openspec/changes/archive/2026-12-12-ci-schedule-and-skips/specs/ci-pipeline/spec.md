## ADDED Requirements

### Requirement: CI runs weekly without a push
CI SHALL run the whole workflow on the main branch once a week on a schedule, and SHALL be startable by hand. A scheduled run SHALL fail the same way a push run would.

#### Scenario: Runner image moves
- **WHEN** a pinned runner image or a base image registry stops serving what the workflow needs, in a week with no commits
- **THEN** the next scheduled run fails and shows which job broke

#### Scenario: Manual start
- **WHEN** the owner starts the workflow by hand on `main`
- **THEN** every job runs, the live TMDB checks included

### Requirement: Documentation-only changes don't run CI
A push or pull request that changes only Markdown files, files under `docs/` or files under `openspec/` SHALL NOT start CI. A change that touches any other file SHALL run every job as before. No test SHALL read a file in those paths.

#### Scenario: Changelog edit
- **WHEN** a push to `main` changes only `CHANGELOG.md` and `ideas.md`
- **THEN** no CI run starts

#### Scenario: Docs plus code
- **WHEN** a pull request changes `README.md` and `src/App.tsx`
- **THEN** every CI job runs

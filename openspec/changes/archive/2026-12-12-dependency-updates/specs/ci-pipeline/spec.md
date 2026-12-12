## ADDED Requirements

### Requirement: Pinned versions are offered for update weekly
The repository SHALL configure automated update pull requests, checked weekly, for every place a version is pinned: workflow actions, Dockerfile and compose base images, npm packages, and the backend's and the Python e2e suite's pip packages. Minor and patch updates of one ecosystem SHALL arrive together in one pull request. Updates the project cannot take (a Node major other than 22, a major of a package held back by the frontend's test runner) SHALL NOT be offered. No update SHALL merge without the owner. An update that needs its paired pin moved too SHALL fail CI through the existing pin checks rather than pass with the pair out of step. The owner MAY pause update pull requests by setting every entry's open pull request limit to zero, keeping the configuration so updates can resume one ecosystem at a time; while paused, no update pull request SHALL be opened.

#### Scenario: Action release
- **WHEN** a pinned action publishes a new patch release
- **THEN** a weekly pull request updates its SHA and version comment together

#### Scenario: Node major
- **WHEN** a Node 24 base image is published
- **THEN** no pull request offers it

#### Scenario: Playwright bump alone
- **WHEN** an update pull request bumps `@playwright/test` but not the pip `playwright` pin
- **THEN** CI fails at the dependency-version check, naming the pin to move with it

#### Scenario: Updates paused
- **WHEN** every entry's open pull request limit is zero
- **THEN** no update pull request is opened, and the configuration still lists every pin location

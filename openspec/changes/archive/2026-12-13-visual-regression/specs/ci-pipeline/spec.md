## ADDED Requirements

### Requirement: CI compares key pages with their stored screenshots
CI SHALL render a fixed set of key pages over mocked data, in both themes and at phone, tablet and desktop widths, and SHALL fail when a page differs from its stored screenshot beyond a small tolerance, keeping the expected, actual and difference images for download. Screenshots SHALL NOT depend on the network, the time of day, animation or the machine's fonts: remote images and fonts are answered locally, motion is reduced and the clock is fixed. Stored screenshots SHALL be made only on CI's runner image, and the owner SHALL be able to regenerate them with a manual run that offers the new images for download without committing them.

#### Scenario: CSS regression
- **WHEN** a pull request removes the gap between poster cards
- **THEN** CI fails at the screenshot check for the grid pages, with the difference image kept

#### Scenario: Theme rule missing its sibling
- **WHEN** a pull request adds a dark-theme rule without its light counterpart and the light page changes
- **THEN** the light-theme screenshot of that page fails

#### Scenario: Intended change
- **WHEN** the owner changes a page's look on purpose
- **THEN** a manual run regenerates the baselines and offers them for download, and committing them makes the check pass

#### Scenario: Developer machine
- **WHEN** a developer runs the TypeScript e2e suite on Windows
- **THEN** the screenshot spec is skipped with a reason, not failed

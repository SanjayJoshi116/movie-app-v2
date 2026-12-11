## ADDED Requirements

### Requirement: CI checks pages and dialogs for accessibility violations
CI SHALL run an automated accessibility rule check on every routed page, over mocked data, in both themes at desktop width and in one theme at phone width. It SHALL also run the check on the rating, mark-as-watched, add-to-list and import dialogs. A violation that isn't listed in the recorded baseline SHALL fail CI. Each baseline entry SHALL name the page, the rule and a reason. An entry that no longer occurs SHALL also fail CI, so it gets removed. The checker SHALL be pinned to an exact version. The check SHALL NOT make any API request beyond the mocks the e2e suite already allows.

#### Scenario: New unlabeled control
- **WHEN** a change adds a form field with no accessible name to a page
- **THEN** the accessibility check fails in CI and names the page, the rule and the element

#### Scenario: Baseline entry fixed
- **WHEN** a recorded violation stops occurring
- **THEN** the check fails until the entry is removed from the baseline

#### Scenario: Dialog without a name
- **WHEN** a change renders one of the checked dialogs without an accessible name
- **THEN** its unit test fails

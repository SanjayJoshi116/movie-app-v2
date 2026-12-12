## ADDED Requirements

### Requirement: CI fails when the shipped bundle outgrows its budget
CI SHALL measure the compressed size of the production bundle it builds, both the entry chunk alone and all scripts and stylesheets together, and SHALL fail when either exceeds its budget. The budgets SHALL be kept in a file in the repository. Every run SHALL report both sizes next to their budgets, passing or not.

#### Scenario: Library pulled into the entry chunk
- **WHEN** a pull request imports a large library from a component every page loads
- **THEN** CI fails at the bundle check, showing the entry chunk's size and its budget

#### Scenario: Within budget
- **WHEN** a pull request leaves both sizes under their budgets
- **THEN** the check passes and the run's summary shows both sizes and budgets

#### Scenario: Deliberate growth
- **WHEN** a pull request raises a budget in the budget file together with the code that needs it
- **THEN** the check passes against the new budget

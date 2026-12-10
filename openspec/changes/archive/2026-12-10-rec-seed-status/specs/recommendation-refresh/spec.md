## ADDED Requirements

### Requirement: An account with nothing to recommend from gets an empty answer and no refresh
Both recommendation endpoints SHALL report the account's seed count with every answer. When the seed count is 0 they SHALL answer ready with no sections, SHALL NOT start a refresh, and SHALL NOT serve sections stored before the seeds were removed.

#### Scenario: New account
- **WHEN** an account with no watched titles and no ratings above 4 opens For You
- **THEN** the answer is ready, with no sections and a seed count of 0, and no refresh starts

#### Scenario: After clearing the library
- **WHEN** an account clears its library and opens For You before any refresh has run
- **THEN** the answer has no sections, even though a result from before the clear is still stored

#### Scenario: Seeds present
- **WHEN** an account has 5 watched titles
- **THEN** each answer reports a seed count of 5, whatever its status

## ADDED Requirements

### Requirement: Clearing the library removes followed studios
Clearing the whole library SHALL remove every followed studio in the same step, and the Danger Zone text SHALL name followed studios among what is removed. The Following page SHALL show no studios afterwards without a reload.

#### Scenario: Clear
- **WHEN** a user who follows three studios clears their library
- **THEN** they follow no studios and the Following page's Studios section is empty

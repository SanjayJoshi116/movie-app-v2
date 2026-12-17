## ADDED Requirements

### Requirement: The IMDb parser is checked with generated inputs
The frontend unit tests SHALL check the IMDb export parser against generated inputs with a fixed seed: whatever the cells hold, a row SHALL either be left out with a reason or give a valid IMDb id, a score from 1 to 10 or none, and a real day or none, and the rows kept and left out SHALL add up to the rows in the file.

#### Scenario: Garbage in one column
- **WHEN** the generator fills the rating and date columns with arbitrary text
- **THEN** the parser raises nothing, and every row it keeps has only values the server accepts

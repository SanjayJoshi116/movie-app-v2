## ADDED Requirements

### Requirement: Lint rejects known convention breaks
The lint step SHALL fail on each of these in the frontend source: a UTC day taken from `toISOString()` by slicing or substring to 10 characters; `navigate(-1)` outside the shared back helper; a direct `api.get` call in the TMDB client outside its shared-request function; a hex color string literal outside the constants, theme and color-rule modules, the Stats page and test files.

#### Scenario: UTC day slice
- **WHEN** a pull request adds `new Date().toISOString().slice(0, 10)` to a page component
- **THEN** the CI run fails at the lint step

#### Scenario: Bare history back
- **WHEN** a pull request adds `navigate(-1)` to a detail page
- **THEN** the CI run fails at the lint step

#### Scenario: Hex color in a component
- **WHEN** a pull request adds `color: "#ff0000"` to a component outside the allowed modules
- **THEN** the CI run fails at the lint step

#### Scenario: Allowed palette
- **WHEN** a color constant is added to `src/constants/ui.ts`
- **THEN** lint passes

### Requirement: Import parsers are checked with generated inputs
The frontend unit tests SHALL check the import parsers against generated inputs with a fixed seed, so a run is repeatable: any table of cells written by the CSV exporter SHALL read back unchanged; shortening text to a character limit SHALL never exceed the limit in code points nor create a lone surrogate; a normalized watched time SHALL be either absent or a real moment no earlier than 1900 and no more than 5 minutes ahead of the clock; an id parser SHALL accept exactly the digit strings from 1 to 2147483647.

#### Scenario: Round trip with awkward cells
- **WHEN** the generator produces cells containing commas, quotes, newlines, a leading `=`, `-` or `'`, and emoji
- **THEN** exporting then parsing returns the same cells

#### Scenario: Repeatable failure
- **WHEN** a property fails in CI
- **THEN** running the same test locally reproduces the same counterexample

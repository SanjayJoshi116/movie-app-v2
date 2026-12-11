## ADDED Requirements

### Requirement: Detail pages link to studios and keywords
Movie and TV detail pages SHALL show the title's production companies (up to 6) and keywords (up to 20) when TMDB lists them, each linking to its company or keyword page. They SHALL come from the detail page's existing single TMDB request. A missing or malformed list SHALL hide only its own row.

#### Scenario: Movie with studios and keywords
- **WHEN** the user opens a movie whose TMDB entry lists two production companies and five keywords
- **THEN** the page shows both companies and the five keywords as links

#### Scenario: No keywords
- **WHEN** TMDB lists no keywords for a title
- **THEN** the Keywords row is not shown and the rest of the page is unaffected

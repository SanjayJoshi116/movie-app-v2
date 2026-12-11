## ADDED Requirements

### Requirement: Library search ignores accents
Every in-app text filter over titles or names already loaded (Watched, Watchlist, a list's items, Lists, Following, For You, the Release Calendar, and the Add to List picker) SHALL match regardless of letter case and accents: a query and a title SHALL match when they are equal after removing diacritics, folding letters that have no decomposition (ø→o, æ→ae, œ→oe, ß→ss, ł→l, đ→d, ı→i), and lower-casing. A query that contains accents SHALL still match the accented title.

#### Scenario: Query without accents
- **WHEN** the Watched page holds "Amélie" and the user searches `amelie`
- **THEN** "Amélie" is listed

#### Scenario: Letter without a decomposition
- **WHEN** the Watchlist holds "Søstrene" and the user searches `sostrene`
- **THEN** "Søstrene" is listed

#### Scenario: Query with accents
- **WHEN** For You shows "Pokémon: The First Movie" and the user filters with `Pokémon`
- **THEN** that title is listed

#### Scenario: No false match
- **WHEN** the Watched page holds "Amélie" and the user searches `amelia`
- **THEN** "Amélie" is not listed

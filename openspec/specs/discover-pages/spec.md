# discover-pages Specification

## Purpose

Defines the company and keyword pages reached from a title's details: their titles through TMDB discover with the app's sorts, Back restoring the page, and saving the loaded results as a list, so a user can go from a film to more from its studio or on its subject.

## Requirements

### Requirement: Company and keyword pages list their titles
The app SHALL provide `/company/:id` and `/keyword/:id`. Each SHALL show the company's or keyword's name (a company's logo when TMDB has one), a Movies / TV choice, a sort choice (Popularity, Rating, Newest, Oldest, Title) and a grid of matching titles that loads more as the user scrolls. Sorting other than Popularity SHALL apply the same minimum-vote rules as the browse pages. An invalid id or a company or keyword TMDB doesn't know SHALL show the not-found state.

#### Scenario: Studio's films
- **WHEN** the user opens a company page for A24 with Movies and Popularity selected
- **THEN** the grid lists A24's films, most popular first, and loads the next page when scrolled to the end

#### Scenario: Switch to TV
- **WHEN** the user switches the company page to TV
- **THEN** the grid lists that company's TV shows and the previous results are not shown meanwhile

#### Scenario: Unknown keyword
- **WHEN** the user opens `/keyword/999999999` and TMDB answers not found
- **THEN** the not-found state is shown

### Requirement: Back to a company or keyword page restores it
After opening a title from a company or keyword page, browser Back and the detail page's Back SHALL return to the same media type, sort, number of loaded pages and scroll position.

#### Scenario: Back after scrolling
- **WHEN** the user scrolls a keyword page to its third page of results, opens a title and goes Back
- **THEN** the keyword page shows the same three pages at the same scroll position

### Requirement: Loaded results can be saved as a list
A company or keyword page SHALL offer saving the titles loaded so far as a new list named after the company or keyword, through the same list tool and report as other list tools.

#### Scenario: Save results
- **WHEN** the user has loaded 40 titles on a keyword page and saves them as a list
- **THEN** a new list named after the keyword holds those 40 titles in the order shown

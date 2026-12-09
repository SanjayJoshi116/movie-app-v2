# taste-seed Specification

## Purpose

Gives a new account a fast start on recommendations: right after sign-up the user rates a few titles they have already seen, and For You is built from those ratings without inventing watch dates.

## Requirements

### Requirement: Sign-up leads to the welcome page
After a successful registration the app SHALL open the welcome page at `/welcome`, replacing the registration page in history. Signing in to an existing account SHALL NOT open it. The page SHALL require a signed-in user like other library pages, SHALL NOT appear in the navigation, and SHALL set its page title.

#### Scenario: New account
- **WHEN** a visitor registers successfully
- **THEN** the welcome page opens, and Back does not return to the registration form

#### Scenario: Returning user
- **WHEN** an existing user signs in
- **THEN** they land where they would today, not on the welcome page

#### Scenario: Signed out
- **WHEN** a signed-out visitor opens `/welcome`
- **THEN** they are sent to sign in, like any other signed-in page

### Requirement: The welcome page offers popular titles to rate
The welcome page SHALL explain that rating titles the user has seen teaches For You what they like and that nothing is marked watched. It SHALL show this week's trending movies and TV shows as a poster grid, each title once. Each title SHALL be a control named with its title that opens the rating dialog; a saved rating SHALL be stored like any other rating and shown on that title's tile, and the tile's name SHALL then include the score. A rated title can be rated again or its rating removed through the same dialog. The page SHALL follow the load states: a loading placeholder, an error with Retry when the titles fail to load, and a message with the way onward when no titles came back.

#### Scenario: Rate a title
- **WHEN** the user opens a title on the welcome page and saves 8
- **THEN** the rating is stored, the title is not added to Watched, and its tile shows 8

#### Scenario: Failed save
- **WHEN** saving a rating fails
- **THEN** the dialog stays open with the entered score and an error is shown, and the tile shows no score

#### Scenario: Titles fail to load
- **WHEN** the trending titles can't be loaded
- **THEN** an error with Retry is shown instead of an empty grid, and the way onward stays available

#### Scenario: Keyboard
- **WHEN** a keyboard user tabs through the grid and presses Enter on a title
- **THEN** the rating dialog opens for that title

### Requirement: The welcome page leads onward
The welcome page SHALL show how many titles were rated on it and SHALL always offer a way onward: to For You once at least one title is rated, and to Movies (worded as skipping) while none is.

#### Scenario: Done after rating
- **WHEN** the user has rated three titles and chooses to continue
- **THEN** For You opens

#### Scenario: Skip
- **WHEN** the user rates nothing and chooses to skip
- **THEN** the Movies page opens

### Requirement: For You's empty state counts ratings and points to the welcome page
For You SHALL treat an account as having something to recommend from when it has watched titles or titles rated above 4. Only an account with neither SHALL see the empty state, which SHALL offer rating a few titles on the welcome page beside browsing to mark titles watched. The line stating what the recommendations are based on SHALL count both watched titles and rated unwatched titles. The page SHALL wait for both the watched and the ratings data before deciding.

#### Scenario: Ratings only
- **WHEN** an account with no watched titles has rated four titles above 4
- **THEN** For You shows its recommendations, not the empty state

#### Scenario: Nothing yet
- **WHEN** an account has no watched titles and no ratings above 4
- **THEN** the empty state is shown with a link to the welcome page

#### Scenario: Ratings still loading
- **WHEN** the watched list has loaded empty but ratings are still loading
- **THEN** the page shows its loading state, not the empty state

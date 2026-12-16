# title-details Specification

## Purpose

Defines which facts a movie or TV detail page shows and how its "Where to Watch" section reports where a title can be streamed, rented or bought.
## Requirements
### Requirement: Numeric facts show only when known
A detail page SHALL show the runtime, number of seasons and number of episodes only when TMDB gives a positive number for them. A missing, zero or non-numeric value SHALL hide that fact, and SHALL NOT render as a bare `0` or any other placeholder digit.

#### Scenario: Unreleased film with runtime 0
- **WHEN** the user opens a movie whose TMDB runtime is `0`
- **THEN** no runtime is shown and no stray `0` appears in the facts row

#### Scenario: Show without an episode count
- **WHEN** the user opens a TV show whose number of episodes is `0` or missing
- **THEN** the episode count is hidden and the season count still shows if it is positive

### Requirement: Where to Watch lists every way to watch in the US
The "Where to Watch" section SHALL list the streaming, free, rent and buy providers of the region it shows (the user's region, or the US as a fallback) under separate headings. "Free" SHALL hold the providers that show the title free or with ads, each once. A heading SHALL appear only when it has at least one provider. When neither the user's region nor the US has a provider of any kind (including when the providers data is missing or malformed), the section SHALL say the title is not available to stream, rent or buy, naming the user's region rather than saying "your region".

#### Scenario: Buy-only title
- **WHEN** a title's only providers in the shown region are under "buy"
- **THEN** the section shows a "Buy" heading with those providers and no empty "Streaming" or "Rent" heading

#### Scenario: No providers anywhere
- **WHEN** TMDB has no entry for the user's region nor for the US
- **THEN** the section says it is not available to stream, rent or buy in the user's region

#### Scenario: Free with ads
- **WHEN** a title is on Tubi with ads and on no other service in the shown region
- **THEN** the section shows a "Free" heading with Tubi

### Requirement: The user's region decides where-to-watch data
The app SHALL have a region preference: by default the region of the device's locale (US when it has none), changeable in Edit Profile, and kept on that device like the theme. Where to Watch and the certification on movie pages SHALL use that region's TMDB data. When TMDB has nothing for that region, they SHALL show the US data instead and name the US as its region; otherwise they SHALL name the user's region.

#### Scenario: Device in India
- **WHEN** a user whose browser locale is `en-IN` opens a movie with Indian streaming providers
- **THEN** Where to Watch lists the Indian providers and names India

#### Scenario: Changed in the profile
- **WHEN** the user picks Germany in Edit Profile
- **THEN** Where to Watch and the certification use German data from then on, on that device

#### Scenario: Nothing for the region
- **WHEN** TMDB has no providers for the user's region but has US providers
- **THEN** the US providers are shown under a label saying they are for the US

### Requirement: Episode tracking only offers episodes a season has
The episode progress editor SHALL NOT cap the episode number at 0. A season TMDB lists with no episodes, or without an episode count, SHALL have no upper bound in the editor and SHALL show no count. "Next Episode" SHALL NOT move to the next season while that season lists no episodes.

#### Scenario: Announced season
- **WHEN** a show lists an upcoming season 5 with 0 episodes and the user edits their progress to season 5
- **THEN** the episode number can't go below 1, "+" raises it, and saving stores a valid episode

#### Scenario: Last aired episode
- **WHEN** a user's progress is the last episode of season 4 and season 5 lists 0 episodes
- **THEN** no "Next Episode" action is offered

### Requirement: Prime Video links work in every region
A Prime Video logo in Where to Watch SHALL link to a Prime Video title search that works in the user's region, not to a single country's Amazon store.

#### Scenario: Region outside the US
- **WHEN** a user with region GB clicks the Prime Video logo for a title
- **THEN** a Prime Video search for that title opens, not an amazon.com US product search

### Requirement: Detail pages link to studios and keywords
Movie and TV detail pages SHALL show the title's production companies (up to 6) and keywords (up to 20) when TMDB lists them, each linking to its company or keyword page. They SHALL come from the detail page's existing single TMDB request. A missing or malformed list SHALL hide only its own row.

#### Scenario: Movie with studios and keywords
- **WHEN** the user opens a movie whose TMDB entry lists two production companies and five keywords
- **THEN** the page shows both companies and the five keywords as links

#### Scenario: No keywords
- **WHEN** TMDB lists no keywords for a title
- **THEN** the Keywords row is not shown and the rest of the page is unaffected

### Requirement: Movie and TV pages offer the same title actions
A movie page and a TV page SHALL show the same title actions in the same order next to the title: watchlist, watched, rate, add to list and "Didn't finish", with the same names, states and dialogs. The rate button SHALL name the kind of title ("Rate this movie", "Rate this show") and show the user's score when rated. Actions that only one kind of title has (a movie's collection link) SHALL follow the shared ones. Marking watched SHALL open the mark-as-watched dialog on both pages, and unmarking SHALL be immediate on both.

#### Scenario: Same row on both pages
- **WHEN** the user opens a movie and then a TV show that are both on the watchlist and unrated
- **THEN** both pages show the filled watchlist button, the watched button, "Rate", "Add to List" and "Didn't finish" in that order

#### Scenario: Movie-only action after the shared ones
- **WHEN** the user opens a movie that belongs to a collection
- **THEN** its "Part of …" link follows the shared actions, and a TV page shows no such link

### Requirement: A detail page shows the user's own take
When the user has rated a title, its movie or TV page SHALL open its Reviews section with a "Your take" card showing the user's score out of 10, their review, the day they rated it (in the device's time zone, `dd-mm-yyyy`), how that score compares with TMDB's, and a button that opens the rating dialog with the stored score and review. The comparison SHALL name TMDB's score to one decimal and the difference between the two scores as shown, and SHALL say when they are equal. It SHALL be left out when TMDB has no votes or no score for the title. A long review SHALL be shortened with a way to read the rest. A rating without a review SHALL show the score and offer to add a review instead of an empty text. The card SHALL be absent for an unrated title. The Reviews section SHALL be shown when either the card or a TMDB review exists, with the card first. The card SHALL follow rating changes made on the page without a reload, and SHALL NOT cause any extra request.

#### Scenario: Rated with a review, TMDB has none
- **WHEN** the user opens a title they rated 8 with a review, and TMDB lists no reviews for it
- **THEN** a Reviews section shows the "Your take" card with 8/10, the review, the rating day and an Edit button

#### Scenario: Edit from the card
- **WHEN** the user presses Edit on the card, changes the score to 9 and saves
- **THEN** the dialog opened with the stored score and review, and after the save the card and the header's Rate button both show 9/10

#### Scenario: Rated without a review
- **WHEN** the user opens a title they rated without writing a review
- **THEN** the card shows the score and an "Add a review" button, with no empty review text

#### Scenario: Unrated
- **WHEN** the user opens a title they haven't rated
- **THEN** no "Your take" card is shown, and the TMDB reviews show as before

#### Scenario: Rating removed
- **WHEN** the user removes their rating from the dialog
- **THEN** the card disappears, and the Reviews section disappears too if TMDB has no reviews

#### Scenario: Higher than TMDB
- **WHEN** the user rated a title 9 and TMDB shows it at 6.8
- **THEN** the card says the rating is 2.2 above TMDB's 6.8

#### Scenario: Equal as shown
- **WHEN** the user rated a title 8 and TMDB's score is 8.04
- **THEN** the card says it is the same as TMDB's 8.0

#### Scenario: No votes yet
- **WHEN** the user rated an unreleased title that TMDB lists with no votes
- **THEN** the card shows the user's score and no comparison

### Requirement: Where to Watch puts the user's services first
Under the Streaming and Free headings, Where to Watch SHALL list the user's services before the others and mark them in a way that doesn't rely on color alone and is read out by a screen reader. Rent and Buy SHALL NOT mark any service. With no services saved, or while they load or can't be loaded, the section SHALL list the providers in their usual order with none marked.

#### Scenario: One of the user's services
- **WHEN** a user with Netflix saved opens a title streaming on Prime Video and Netflix
- **THEN** Netflix comes first under Streaming, marked as theirs

#### Scenario: Services failed to load
- **WHEN** the user's services can't be loaded
- **THEN** Where to Watch lists every provider, none marked, with no error

## ADDED Requirements

### Requirement: A detail page shows the user's own take
When the user has rated a title, its movie or TV page SHALL open its Reviews section with a "Your take" card showing the user's score out of 10, their review, the day they rated it (in the device's time zone, `dd-mm-yyyy`), and a button that opens the rating dialog with the stored score and review. A long review SHALL be shortened with a way to read the rest. A rating without a review SHALL show the score and offer to add a review instead of an empty text. The card SHALL be absent for an unrated title. The Reviews section SHALL be shown when either the card or a TMDB review exists, with the card first. The card SHALL follow rating changes made on the page without a reload, and SHALL NOT cause any extra request.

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

## ADDED Requirements

### Requirement: Rating changes report the same way everywhere
Saving or removing a rating SHALL report with the same message wherever it was done: a detail page, the Watchlist, the welcome page, the Ratings page (its dialog and its row Delete), or any later place that offers the rating dialog. A save SHALL report "Rated {title} {score}/10" and a removal "Removed your rating of {title}", where {title} is the title as shown (a stored blank title shown as "Untitled (#id)"). A message SHALL appear only after the server accepted the change. A failed save or removal SHALL show the server's error, or a fixed fallback when there is none, and SHALL leave the rating dialog open with what the user entered.

#### Scenario: Same message on two pages
- **WHEN** the user rates a title 8 from its detail page, and later rates another title 6 from the Watchlist
- **THEN** the messages read "Rated {first title} 8/10" and "Rated {second title} 6/10"

#### Scenario: Removal from the Ratings page row
- **WHEN** the user confirms Delete on a rating row of the Ratings page
- **THEN** the message reads "Removed your rating of {title}" once the server confirms

#### Scenario: Failed save keeps the dialog
- **WHEN** a save fails on any page that offers the rating dialog
- **THEN** an error is shown and the dialog stays open with the score and review entered

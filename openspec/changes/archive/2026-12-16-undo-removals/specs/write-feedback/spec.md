## ADDED Requirements

### Requirement: Instant removals can be undone
When a button removes a title from the watched history or the watchlist without asking first, the success message SHALL offer Undo for 6 seconds. It SHALL appear only after the server accepted the removal. Undo SHALL put the entry back with what the user had: for a watch its date, the time zone it was logged in, its runtime and platform; for a watchlist entry its added date and its pin. Undo SHALL NOT overwrite an entry that was added again meanwhile, SHALL do nothing once the session that made the removal has ended, and a failed Undo SHALL be reported as an error. Removals that ask for confirmation SHALL keep doing so and SHALL NOT offer Undo.

#### Scenario: Undo an unwatch
- **WHEN** the user unmarks a movie on a poster card that was watched on 2025-03-14 on Netflix, and presses Undo
- **THEN** the movie is watched again, dated 2025-03-14 with Netflix and its runtime, and sits at the same place in the Watched history

#### Scenario: Undo a watchlist removal
- **WHEN** the user removes a pinned title from the watchlist on its detail page and presses Undo
- **THEN** it is back in the watchlist with its earlier added date, and pinned

#### Scenario: Pins filled meanwhile
- **WHEN** the user presses Undo for a pinned title while 50 other titles are pinned
- **THEN** the title is back unpinned and the message says the pin wasn't restored

#### Scenario: Removed again after Undo
- **WHEN** the user undoes a removal and then presses the same button again
- **THEN** the title is removed again

#### Scenario: Added again before Undo
- **WHEN** the user unmarks a title, marks it watched again with another date, and then presses the first message's Undo
- **THEN** the entry with the new date is unchanged

#### Scenario: Signed out
- **WHEN** the user signs out while the message is shown and then presses Undo
- **THEN** nothing is sent

#### Scenario: Two titles with the same name
- **WHEN** the user unmarks the movie Fargo and then, within 6 seconds, the show Fargo
- **THEN** both messages stay, and each Undo puts back its own title

#### Scenario: Removal fails
- **WHEN** the server refuses the removal
- **THEN** an error is shown, the title stays, and no Undo is offered

#### Scenario: Confirmed removal
- **WHEN** the user removes a title on the Watched page and confirms
- **THEN** the message has no Undo

### Requirement: A waiting write ends with its session
A write or clear that is waiting behind another one SHALL NOT be sent once the session that asked for it has ended, in every library collection. The next account's own writes SHALL still be sent.

#### Scenario: Account switch while a write waits
- **WHEN** a user's write waits behind a slow request, they sign out, and another account signs in on the same tab before that request settles
- **THEN** the waiting write is never sent and the other account's library is unchanged

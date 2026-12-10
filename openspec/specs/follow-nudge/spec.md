# follow-nudge Specification

## Purpose

Offers, right after a user rates a title 9 or more on its detail page, to follow the people who made it, so the moment of interest turns into future notifications with one tap.

## Requirements

### Requirement: A high rating offers to follow the title's makers
When a rating of 9 or more is saved on a movie or TV show's detail page, the page SHALL offer to follow people from that title: for a movie its director(s), for a show its creator(s), at most two of them, and the first-billed cast member. People already followed SHALL be left out, and a person SHALL appear once even with several roles. The offer SHALL NOT appear for a rating under 9, when the save fails, when nobody is left to offer, or on pages other than the detail pages.

#### Scenario: Rate a film 9
- **WHEN** the user rates a film 9 on its detail page, follows nobody from it, and the save succeeds
- **THEN** the page offers to follow its director and its lead actor

#### Scenario: Already following the director
- **WHEN** the user rates a film 10 and already follows its director
- **THEN** only the lead actor is offered

#### Scenario: Rating 8
- **WHEN** the user rates a title 8
- **THEN** no offer appears

#### Scenario: Director who also stars
- **WHEN** the film's director is also its first-billed actor
- **THEN** that person is offered once, as the director

### Requirement: The offer never guesses follow state
The offer SHALL list people only once the user's follow list has loaded. While it is loading the offer SHALL show no Follow buttons, and if it failed to load the offer SHALL NOT be shown.

#### Scenario: Follow list fails
- **WHEN** the follow list request fails after a 9 rating
- **THEN** no offer is shown

### Requirement: Following from the offer uses a matching scope
Following a director or creator from the offer SHALL create the follow with scope `directing_writing`; following the lead SHALL use scope `acting`. A followed person SHALL leave the offer only after the follow succeeded; a failure SHALL be reported and keep the person offered. When everyone offered is followed, the offer SHALL disappear.

#### Scenario: Follow the director
- **WHEN** the user taps Follow on the offered director and the request succeeds
- **THEN** the director is followed with scope Directing & writing and leaves the offer

#### Scenario: Follow fails
- **WHEN** the follow request fails
- **THEN** an error is shown and the person is still offered

### Requirement: Declining lasts for the page visit
The offer SHALL have a Not now action that hides it until the user leaves the page. A later 9-or-more save on the same visit SHALL NOT bring it back.

#### Scenario: Not now, then re-rate
- **WHEN** the user picks Not now and then changes the rating from 9 to 10
- **THEN** the offer stays hidden

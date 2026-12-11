# demo-seed Specification

## Purpose

A server command that creates an account with a realistic, recent library from bundled data, so manual checks, screenshots and demos see every page with content instead of its empty state.

## Requirements

### Requirement: The demo seed creates an account with a realistic library
The system SHALL provide a management command, `seed_demo <username>`, that creates an account and fills it with: watched titles spread over the two years before the day it runs, each with a watch time, time zone, runtime and platform; ratings for most watched titles and for a few unwatched ones, some with reviews; a watchlist with some titles pinned; titles on the Didn't finish shelf; several lists with items; followed people with different scopes; and episode progress on a few shows. Every page that shows library data (Watched, Watchlist, lists, Stats, hot takes, the rate page, Following, For You) SHALL have content for the account.

#### Scenario: Seed a new account
- **WHEN** an operator runs `seed_demo demo` and enters a password
- **THEN** the account `demo` exists, can sign in with that password, and its Watched page shows titles watched across the last two years

#### Scenario: Stats has data
- **WHEN** the seeded account opens Stats
- **THEN** totals, the monthly activity, the heatmap, the genre and platform breakdowns and hot takes all show data

#### Scenario: Run again later
- **WHEN** the command seeds another account a month later
- **THEN** that account's watches span the two years before that day

### Requirement: The demo seed follows the account and library rules
The command SHALL create the account under the same rules as registration (username, email and password validation), take the password only from a prompt or standard input, never from an argument, and refuse a username that already exists without changing it. The library SHALL be written through the same validation and bulk paths as a backup restore, so every library limit and value bound holds, and a failure SHALL leave no partly seeded account.

#### Scenario: Existing username
- **WHEN** an operator runs `seed_demo alice` and `alice` exists
- **THEN** the command stops with an error and `alice`'s account and library are unchanged

#### Scenario: Weak password
- **WHEN** the password fails the password rules
- **THEN** the command stops naming the rule, and no account is created

### Requirement: The demo seed makes no TMDB call
The command SHALL take every title's details from bundled data and SHALL NOT call TMDB. It SHALL store those details as the titles' shared details, so filling the account's watched-title metadata needs no TMDB call while they are fresh.

#### Scenario: TMDB unreachable
- **WHEN** the command runs while TMDB can't be reached
- **THEN** the account is seeded in full

#### Scenario: Stats after seeding
- **WHEN** the seeded account opens Stats within the shared details' freshness window
- **THEN** its genres, languages and years are filled without a TMDB request or budget use

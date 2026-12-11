# company-follows Specification

## Purpose

Defines following studios from their company page: following and unfollowing, the Following page's list, and the per-account limit, so a user can hear about new releases from the studios they care about.

## Requirements

### Requirement: A studio can be followed from its company page
A company page SHALL offer Follow when the user doesn't follow that company and Following (which unfollows) when they do. The change SHALL show only after the server accepted it, and a failure SHALL be reported with the button unchanged. While the user's followed studios are loading or failed to load, the button SHALL be disabled rather than claim "not following".

#### Scenario: Follow
- **WHEN** the user activates Follow on A24's company page
- **THEN** the button shows Following once the server confirms, and A24 is listed under Studios on the Following page

#### Scenario: Follows not loaded
- **WHEN** loading the user's followed studios failed
- **THEN** the company page's follow button is disabled

### Requirement: Followed studios are listed and can be unfollowed
The Following page SHALL list followed studios in a Studios section, newest follow first, each linking to its company page and offering Unfollow. A failed load SHALL show an error with Retry, not an empty section.

#### Scenario: Unfollow from Following
- **WHEN** the user unfollows a studio from the Following page
- **THEN** it leaves the Studios section once the server confirms

### Requirement: Studio follows are limited per account
An account SHALL be able to follow at most 200 studios. A follow beyond the limit SHALL be refused with a message naming the limit, and following a studio already followed SHALL succeed without creating a second follow.

#### Scenario: At the limit
- **WHEN** a user who follows 200 studios follows another
- **THEN** the request is refused with a message saying 200 is the limit

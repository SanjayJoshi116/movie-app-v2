# notifications Specification

## Purpose

Defines how the new-release notification bell polls for releases and shows which notifications are unread, so the badge count is consistent everywhere and the user can see what's new before it gets marked as seen.

## Requirements

### Requirement: One shared notification poll per session
An authenticated session SHALL poll for new-release notifications from a single source. Every notification bell shown in the app SHALL display the same unread count and items.

#### Scenario: Sidebar and bottom-nav bells agree
- **WHEN** the app shows notification bells in both the sidebar and the bottom navigation
- **THEN** both show the same unread badge count, and only one poll runs per polling interval

### Requirement: Unread items are visible before they are marked seen
When the user opens the notification dropdown, items that were unread at that moment SHALL be shown as unread for as long as the dropdown stays open. Notifications SHALL be marked seen when the dropdown closes, and the unread badge SHALL then clear.

#### Scenario: Opening the dropdown with unread items
- **WHEN** the user opens the notification dropdown while two items are unread
- **THEN** those two items are visually marked as unread in the open dropdown

#### Scenario: Closing the dropdown
- **WHEN** the user closes the dropdown
- **THEN** the notifications are marked seen and the unread badge clears

### Requirement: Notifications cover every followed person
New-release notifications SHALL consider the recent credits of every person
the user follows, regardless of how many people they follow or when they
followed them. When many followed people have no cached credits, a single
poll MAY cover only some of them, but each poll SHALL cover people not yet
covered, so that every followed person is covered within a bounded number of
consecutive polls.

#### Scenario: Early follow
- **WHEN** a user follows 15 people, and only the first person they followed has a release in the last 30 days
- **THEN** that release appears in their notifications

#### Scenario: Many follows with a cold cache
- **WHEN** a user follows 500 people, none of whose credits are cached, and the notifications endpoint is polled repeatedly
- **THEN** each poll covers people the previous polls didn't, and after a bounded number of polls every followed person's releases can appear

### Requirement: Per-person credit lookups are cached without caching failures
The system SHALL reuse a person's fetched credits for a limited time, so
repeated polls don't refetch every followed person from TMDB. A failed fetch
SHALL NOT be cached: the next poll SHALL try that person again. TMDB
answering that a person doesn't exist is not a failure: that person SHALL be
cached as having no credits, for the same limited time. Cached credits SHALL
be stored apart from the server's rate-limit counters and TMDB proxy entries,
and their storage SHALL be bounded, so that no number of follows or polls can
evict a rate-limit counter.

#### Scenario: Repeated polls
- **WHEN** the notifications endpoint is called twice within a few minutes
- **THEN** the second call makes no TMDB credit requests for people already fetched successfully

#### Scenario: Failed fetch
- **WHEN** fetching one person's credits fails during a poll
- **THEN** the next poll fetches that person's credits again

#### Scenario: Followed person removed from TMDB
- **WHEN** TMDB reports a followed person as not found during a poll
- **THEN** that person shows no new releases, and the next poll within the cache time makes no TMDB request for them

#### Scenario: Credit cache fills up
- **WHEN** enough people's credits are cached to reach the credit cache's size limit
- **THEN** older credit entries are evicted, and no rate-limit counter or proxy entry is lost

### Requirement: Notification popup opens fully on-screen
When the user opens the notification dropdown from any bell, the whole popup SHALL lie inside the viewport. This applies at phone (<768px), tablet (768–991px) and desktop (≥992px) widths, including the desktop sidebar's manually collapsed icon rail. The popup SHALL stay attached to its bell while the page scrolls.

#### Scenario: Desktop sidebar bell
- **WHEN** a signed-in user opens the bell in the sidebar at 1366×768
- **THEN** the popup's left, right, top and bottom edges are all inside the viewport

#### Scenario: Tablet icon-rail bell
- **WHEN** a signed-in user opens the bell in the 64px icon rail at 800px width
- **THEN** the popup's left edge is at or right of the viewport's left edge, and its right edge is inside the viewport

#### Scenario: Phone bottom-nav bell
- **WHEN** a signed-in user opens the bell in the bottom navigation at 375px width
- **THEN** the popup sits above the bottom navigation and fits horizontally inside the viewport

#### Scenario: Popup follows its bell on scroll
- **WHEN** the popup is open on a browse page and the page scrolls
- **THEN** the popup stays anchored to its bell and does not drift or jump

### Requirement: A notifications poll finishes within a bounded time
The notifications endpoint SHALL respond within a fixed time budget that is shorter than the server's request timeout, however many people the user follows and however slow TMDB is. Credits fetched during a poll SHALL be cached as they arrive, so a poll cut short by its budget still saves what it fetched.

#### Scenario: Slow TMDB
- **WHEN** every TMDB credits request takes the full request timeout to answer
- **THEN** the notifications endpoint still responds within its budget, without the server killing the request

#### Scenario: Budget reached mid-batch
- **WHEN** a poll reaches its time budget after some people's credits have arrived
- **THEN** those people's credits are cached, and the next poll doesn't fetch them again

### Requirement: Marking seen is not undone by an earlier poll
After notifications are marked seen, a poll response for a request that started before the mark-seen request finished SHALL NOT bring back the unread badge or unread state. A poll that starts after the mark-seen request finished SHALL be shown as usual. Other notifications in such a response SHALL be shown at once, unread if the server says so.

#### Scenario: Poll in flight while closing the dropdown
- **WHEN** a notifications poll is in flight, the user closes the dropdown (marking items seen), and the poll then responds with those items as unread
- **THEN** the badge stays cleared

#### Scenario: Poll starts while the mark-seen request is in flight
- **WHEN** the user closes the dropdown, a poll starts before the mark-seen request has finished, and the server answers that poll with the items still unread
- **THEN** the badge stays cleared, and anything new in that answer is shown as unread

### Requirement: Notifications follow the user's follows and skip watched titles
Following or unfollowing a person, restoring follows from a backup, changing or removing a show's episode progress, or adding or removing a watched or watchlist title SHALL update the notifications in that tab shortly after the change succeeds, without waiting for the next scheduled check. Several changes in quick succession SHALL lead to one update, not one each. An update SHALL NOT be replaced by the answer to an earlier check that arrives after it. Notifications SHALL NOT include titles the user has already marked watched.

#### Scenario: Follow someone with a new release
- **WHEN** a user follows a person who has a release in the past week
- **THEN** that release appears in the notifications without waiting for the next scheduled check

#### Scenario: Unfollow
- **WHEN** a user unfollows the only person behind a notification
- **THEN** that notification disappears without waiting for the next scheduled check

#### Scenario: Next Episode
- **WHEN** the bell lists a tracked show's latest episode and the user advances their progress to it
- **THEN** that item disappears without waiting for the next scheduled check

#### Scenario: Already watched
- **WHEN** a followed person's new release is a title the user already marked watched
- **THEN** it isn't listed in the notifications

#### Scenario: Follow many people quickly
- **WHEN** a user follows ten people on the People page within a few seconds
- **THEN** the notifications are checked once after the last follow, and the bell doesn't show an error

#### Scenario: Earlier check answers last
- **WHEN** a user follows person A and then person B, and the check started for A answers after the check started for B
- **THEN** the notifications show the result that includes B

#### Scenario: Restored follows
- **WHEN** a user restores a backup that adds followed people, one of whom has a release in the past week
- **THEN** that release appears in the notifications without waiting for the next scheduled check

### Requirement: A followed person without a name is still labelled
A followed person whose stored name is blank (for example from a hand-edited backup) SHALL be shown as "Person <id>" wherever a name is shown: their card, their notifications, and the follow and unfollow messages.

#### Scenario: Blank name in a restored backup
- **WHEN** a restored backup follows person 287 with an empty name, and that person has a release in the past week
- **THEN** the Following page card and the notification both read "Person 287"

### Requirement: A notifications poll's work grows with recent releases, not total credits
A notifications poll SHALL read, for each followed person, only the credits that can fall inside the notification window, not the person's full credit list. The amount of cached data one poll loads SHALL depend on how many recent and upcoming releases the followed people have, not on how many credits they have in total.

#### Scenario: Prolific followed people
- **WHEN** a user follows 1,000 people whose cached credit lists hold hundreds of titles each, and only a few of those titles were released in the last 30 days
- **THEN** a poll loads data for those few recent titles per person, not the full credit lists, and returns the same notifications as before

#### Scenario: A release moves into the window
- **WHEN** a followed person's title is dated tomorrow at the time their credits are cached, and the user polls the next day within the cache lifetime
- **THEN** the title appears as a new release

### Requirement: A person's work behind the camera counts
For a follow whose scope is `all`, a followed person's new releases SHALL include titles they worked on in any crew job (directing, writing, producing, composing and every other job), not only titles they acted in. For other scopes, the follow's scope decides which credits count. A title SHALL appear once however many jobs the person had on it. Appearances as themselves on talk shows and news programmes SHALL NOT count as releases.

#### Scenario: Follow a director
- **WHEN** a user follows a director with scope `all` who directed a film released in the last 30 days and has no acting credit on it
- **THEN** that film appears in the user's notifications

#### Scenario: Several jobs on one title
- **WHEN** a followed person directed, wrote and produced the same new film
- **THEN** the film appears once

#### Scenario: Talk-show appearance
- **WHEN** a followed actor appears as themselves on a talk show episode aired this week
- **THEN** the talk show doesn't appear in the notifications

### Requirement: Unread means not seen at the last mark-seen
Marking notifications seen SHALL remember the notifications the user was shown (the ones the app had on screen, which it names in the request), in addition to every notification remembered by earlier mark-seens. On later polls, a notification SHALL be unread exactly when it isn't remembered, whatever its release date. A notification the user had when they marked seen SHALL stay read, even if that person's credits couldn't be looked up at the time of a later mark-seen. A notification the app didn't show SHALL NOT be marked seen by it, even when another poll has made it available since. A request that names none (from an app version before this rule) SHALL remember the ones a poll would return at that moment. A user who hasn't marked notifications seen since this rule took effect SHALL keep the previous rule (unread when released after the last mark-seen day) until their next mark-seen. The remembered set SHALL be bounded, keeping the most recently remembered notifications.

#### Scenario: Title added late with a past date
- **WHEN** a user marks notifications seen, and the next day TMDB adds a followed person's film released five days ago
- **THEN** that film is unread and counts toward the badge

#### Scenario: Seen item stays read
- **WHEN** a user marks notifications seen while a film is in their list
- **THEN** that film is read on every later poll

#### Scenario: Seen item stays read while its person's credits are unavailable
- **WHEN** a user marks a followed person's film seen, that person's cached credits expire and can't be fetched again before the user marks notifications seen a second time, and the person's credits are fetched later
- **THEN** the film is still read

#### Scenario: Notification beyond the shown list
- **WHEN** a user has more notifications in the window than a poll returns and marks notifications seen, and a shown notification later leaves the list so an older one moves into it
- **THEN** the older notification is unread

#### Scenario: News that became available while the list was open
- **WHEN** another poll looks up a followed person's new film after the list on screen was loaded, and the user closes the dropdown
- **THEN** that film is unread on the next poll

#### Scenario: New follow
- **WHEN** a user follows someone whose film came out two weeks ago, after having marked notifications seen
- **THEN** that film appears unread

#### Scenario: Release appears later the same day
- **WHEN** a user marks notifications seen in the morning, and later that day a followed person's credits gain a title released that day
- **THEN** that title is unread and counts toward the unread badge

### Requirement: Malformed TMDB credits never fail a poll
A person's TMDB credits that are malformed (a credit without a usable id, type or title, genres that aren't a list, a missing or non-numeric score) SHALL NOT make the notifications poll or the followed-people recommendations fail. Unusable credits SHALL be left out, a missing or non-numeric score SHALL be shown as 0, and an answer that can't be read at all SHALL count as a failed fetch for that person (not cached, retried on the next call).

#### Scenario: Credit with a null score
- **WHEN** a followed person's new film comes back from TMDB with a null score
- **THEN** the film appears in their "New from" section with a score of 0 and the Recommendations page renders

#### Scenario: Unreadable credits answer
- **WHEN** TMDB answers one followed person's credits request with a body whose credit list isn't a list
- **THEN** the poll succeeds with the other people's releases, and the next poll fetches that person again

#### Scenario: Credit without a title
- **WHEN** a followed person's credit has no title or name
- **THEN** it appears in neither the notifications nor the "New from" section

### Requirement: Credits fetched after the deadline still count
Credits for a followed person that arrive after the request that asked for them has responded SHALL still be cached, so a TMDB slower than the request's budget doesn't make every poll start over. They SHALL be served by a later poll or recommendations call without a new TMDB request for that person.

#### Scenario: TMDB slower than the budget
- **WHEN** a person's credits take longer than the poll's budget to arrive, and the poll responds without them
- **THEN** a poll after they arrived shows that person's releases without fetching their credits again

### Requirement: A person's cached credits are evicted together
When the credit cache reaches its size limit, a person's new-work list and recent summary SHALL be evicted together, so eviction doesn't remove one kind of entry for everyone before the other.

#### Scenario: Credit cache over its limit
- **WHEN** the credit cache passes its size limit and culls entries
- **THEN** every person left in the cache has both entries, and every person removed has neither

### Requirement: Hidden tabs don't poll for notifications
An authenticated tab SHALL poll for notifications on its interval only while the page is visible. While the page is hidden, no interval poll and no follow-change refresh SHALL be sent. When the page becomes visible again after missing at least one poll or refresh, it SHALL poll once immediately and then resume the interval from that poll. A tab that is visible when it signs in SHALL poll at once as before. Signing out while hidden SHALL clear the bell as before.

#### Scenario: Tab in the background
- **WHEN** a signed-in tab stays hidden for 10 minutes
- **THEN** it sends no notifications request during that time

#### Scenario: Back to the tab
- **WHEN** a tab that was hidden past its poll time becomes visible
- **THEN** it sends one notifications request right away and the next one 3 minutes later

#### Scenario: Quick tab switch
- **WHEN** a tab is hidden and shown again before its next poll falls due and no follow changed meanwhile
- **THEN** it sends no extra request and keeps its existing schedule

#### Scenario: Follow changed while hidden
- **WHEN** the user follows someone in a tab that then becomes hidden before the follow-change refresh runs
- **THEN** the refresh is sent when the tab becomes visible again, as one request

### Requirement: Notification items say the person's role
Each notification item and each "New from" item SHALL carry the person's role on that title, limited to the roles the follow's scope counts: "as <character>" for acting (or "Acting" when the character is unknown), the crew job name for crew work, several roles joined with commas, at most two named and the rest left out. The bell SHALL show it next to the person's name. A role text SHALL be stored and shown as plain text.

#### Scenario: Director
- **WHEN** a followed person directed a film in the notification window
- **THEN** its item reads "New from <name> · Director"

#### Scenario: Actor with a character
- **WHEN** a followed actor plays "Tyler Durden" in a new film
- **THEN** the item's role reads "as Tyler Durden"

#### Scenario: Several jobs
- **WHEN** the person wrote, directed and produced the title under scope `all`
- **THEN** the role names two of those jobs, not all three

### Requirement: The bell tells about new episodes of tracked shows
For each show the user has episode progress on and has not marked watched, the notifications SHALL include a new-episode item when the show's latest aired episode comes after the user's progress (by season, then episode) and aired within the last 30 days of the device's today. The item SHALL name the show and the episode by season and episode number only, never the episode's title or overview, SHALL be dated the episode's air date, and SHALL link to the show's page opened on that episode's season. Only the latest aired episode SHALL be reported per show. A show the user is level with or ahead of SHALL produce no item.

#### Scenario: New episode out
- **WHEN** a user at S03E03 of a show whose latest aired episode is S03E04, aired 2 days ago
- **THEN** the bell shows "<Show>: S3E4 is out", linking to the show page on season 3

#### Scenario: Caught up
- **WHEN** the user's progress is S03E04 and that is the latest aired episode
- **THEN** no new-episode item is shown for that show

#### Scenario: Long behind, nothing recent
- **WHEN** the user is at S01E05 and the show's latest episode aired 200 days ago
- **THEN** no new-episode item is shown

#### Scenario: Watched show
- **WHEN** the show is in the Watched history
- **THEN** no show item is shown for it

### Requirement: The bell tells when a tracked show's next season is dated
For each tracked, unwatched show whose next scheduled episode is the first episode of a season and is dated on or after the device's today, the notifications SHALL include a season item naming the show, the season number and the start date. It SHALL link to the show's page opened on that season, also when that page is already open. It SHALL disappear once that date has passed. At most the 5 season items starting soonest SHALL be shown, watchlist shows' included, so upcoming seasons don't displace titles already out. A special (season 0) SHALL NOT produce a season item or a new-episode item.

#### Scenario: Season announced
- **WHEN** TMDB lists S04E01 of a tracked show for a date next month
- **THEN** the bell shows "<Show>: Season 4 starts <date>"

#### Scenario: Many upcoming seasons
- **WHEN** 40 tracked shows have a dated next season and another show aired a new episode two days ago
- **THEN** the bell shows the 5 seasons starting soonest and the new episode

#### Scenario: Upcoming special
- **WHEN** a tracked show's next scheduled episode is S00E01
- **THEN** no season item is shown

#### Scenario: Mid-season next episode
- **WHEN** the next scheduled episode is S03E05
- **THEN** no season item is shown

### Requirement: Show news has its own unread state
Each show item SHALL be unread until the next mark-seen after it first appears, like a release item. A newer episode of the same show SHALL be a new unread item. Marking seen SHALL record show items from saved show facts only, without calling TMDB.

#### Scenario: Next week's episode
- **WHEN** the user marked "S3E4 is out" seen and S3E5 airs
- **THEN** "S3E5 is out" appears as unread

### Requirement: Show facts are fetched within the poll's existing budget
Show facts SHALL be fetched during the notifications poll, at most 20 uncached shows per poll, among the 500 most recently updated tracked shows, and SHALL share the poll's single time budget with person credit fetches, so the poll's total time bound does not grow. Fetched facts SHALL be saved for every user for a fixed time; a failed fetch SHALL NOT be saved (the next poll retries) and a show TMDB doesn't know SHALL be saved as having no news. A poll cut short by its budget SHALL keep what it fetched.

#### Scenario: Many tracked shows, cold cache
- **WHEN** a user tracks 60 shows with nothing saved
- **THEN** one poll fetches at most 20 of them and still responds within the notifications budget

#### Scenario: Shared facts
- **WHEN** two users track the same show and one user's poll saved its facts
- **THEN** the other user's poll uses them without calling TMDB

#### Scenario: TMDB fails
- **WHEN** the show-details call fails
- **THEN** nothing is saved for that show and the next poll tries again

### Requirement: The bell tells about new releases from followed studios
The notifications poll SHALL include, for each followed studio, its movies and TV shows released from 32 days before to 2 days after the device's today, labelled with the studio's name. Titles the user has watched or hidden from notifications SHALL be left out, and a title already shown for a followed person SHALL appear once. Studio items SHALL follow the bell's unread rules: an item shown when the user marked the bell seen SHALL not be unread again.

#### Scenario: New film from a followed studio
- **WHEN** the user follows A24 and A24 released a film 3 days ago that the user hasn't watched
- **THEN** the bell lists that film as "From A24"

#### Scenario: Same title from a person and a studio
- **WHEN** a followed director's new film is also from a followed studio
- **THEN** the bell lists the film once

### Requirement: Studio news fits the existing poll budget
Studio lookups SHALL run within the same poll deadline as person credits and show facts, so a poll's total time limit is unchanged. Each studio's releases SHALL be fetched with at most one TMDB request per media type, cached for 6 hours, and at most 10 uncached studios SHALL be fetched per poll. A failed lookup SHALL NOT be cached and SHALL NOT fail the poll, and a lookup that finishes after the deadline SHALL be used by the next poll.

#### Scenario: Many followed studios
- **WHEN** a user follows 50 studios, none cached
- **THEN** one poll fetches at most 10 of them, answers within the usual time limit, and later polls fetch the rest

#### Scenario: TMDB failure
- **WHEN** TMDB fails for one studio during a poll
- **THEN** the poll still answers with every other item, and that studio is fetched again on the next poll

### Requirement: The bell tells when a watchlist movie is out digitally
For each movie on the user's watchlist that isn't watched or hidden from notifications, the notifications SHALL include an item when its digital release day for the user's region (`watchlist-facts`) is within the last 30 days of the device's today, not in the future, and not before the day the movie was added to the watchlist. The item SHALL name the movie and say it is out to watch at home, SHALL say so when the date is the US one, and SHALL link to the movie's page. It SHALL be unread until the next mark-seen after it first appears.

#### Scenario: Out this week
- **WHEN** a movie added two months ago had its digital release in the user's region 2 days ago
- **THEN** the bell shows it as out to watch at home, linking to its page

#### Scenario: Added after its release
- **WHEN** the user adds a movie whose digital release was 10 days ago
- **THEN** no item is shown for it

#### Scenario: Also from a followed person
- **WHEN** a watchlist movie by a followed director was released in cinemas and digitally within the last 30 days
- **THEN** the bell shows both the director's release and the digital release, each with its own unread state

#### Scenario: Watched
- **WHEN** the movie is in the Watched history
- **THEN** no digital release item is shown for it

### Requirement: The bell tells when a watchlist show starts a season
For each show on the user's watchlist that isn't watched or hidden from notifications and whose next scheduled episode is the first of a season dated on or after the device's today, the notifications SHALL include a season item like the one for tracked shows. A show that is both tracked and on the watchlist SHALL have one item.

#### Scenario: New show
- **WHEN** a watchlist show's first season starts next week
- **THEN** the bell shows "<Show>: Season 1 starts <date>"

#### Scenario: Tracked too
- **WHEN** the user also tracks episodes of that show
- **THEN** one season item is shown

### Requirement: Watchlist news fits the existing poll budget
Facts for watchlist titles SHALL be fetched within the poll's existing time limit, after people, tracked shows and studios, at most 10 uncached titles per poll, among 200 unwatched titles of the watchlist, pinned ones first and then the most recently added. A failure SHALL NOT fail the poll. Marking seen SHALL record watchlist items from saved facts only, without calling TMDB.

#### Scenario: Large watchlist, nothing saved
- **WHEN** a user with 400 watchlist titles and no saved facts polls
- **THEN** at most 10 titles are fetched and the poll answers within its usual limit

#### Scenario: Mark seen
- **WHEN** the user marks the bell seen while a digital release is shown
- **THEN** the next poll shows it as read, and marking seen made no TMDB request

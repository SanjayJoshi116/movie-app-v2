# accessibility Specification

## Purpose

Makes the app usable without a mouse and understandable to assistive technology: every control that opens content can be reached and activated from the keyboard, every icon-only control has a name, and keyboard focus is always visible in both themes.
## Requirements
### Requirement: Cards that open a page are keyboard-reachable links
Every poster card or thumbnail that opens a detail, person or list page SHALL be
reachable with Tab, SHALL open its page when Enter is pressed, and SHALL be
exposed to assistive technology as a link with the title, person's or list's name as
its accessible name. Opening it with a modifier click (Ctrl/Cmd-click or
middle-click) SHALL open the page in a new tab. This applies to the
Movies, TV and Anime browse grid cards, the recommendation, similar and credit
grids, cast cards, the Home "Recently Watched" strip, Calendar release cards,
person cards, library item cards, Search's movie and TV result cards, the
Recommendations and Following pages' recommendation cards, and the Lists page's
list cards. The Home and Anime hero's "View Details" control and each item in
the notification dropdown SHALL also be links to the title's page. There are no
exceptions. Opening a browse grid card or the hero with a plain click or Enter
SHALL still save the browse state that Back restores.

#### Scenario: Keyboard opens a similar title
- **WHEN** a keyboard user on a movie's detail page tabs to a card in "Similar" and presses Enter
- **THEN** that title's detail page opens

#### Scenario: Screen reader name
- **WHEN** a screen reader reaches a cast card for "Brad Pitt"
- **THEN** it is announced as a link named "Brad Pitt"

#### Scenario: Open in new tab
- **WHEN** the user Ctrl-clicks a Calendar release card
- **THEN** the title's detail page opens in a new tab and the current page stays put

#### Scenario: Open a list from the keyboard
- **WHEN** a keyboard user on the Lists page tabs to a list and presses Enter
- **THEN** that list's page opens

#### Scenario: Search result in a new tab
- **WHEN** the user Ctrl-clicks a movie in Search results
- **THEN** the movie's detail page opens in a new tab and the search stays put

#### Scenario: Browse card in a new tab
- **WHEN** the user middle-clicks a movie poster in the Movies grid
- **THEN** the movie's detail page opens in a new tab and the grid keeps its loaded pages and scroll position

#### Scenario: Browse card from the keyboard
- **WHEN** a keyboard user tabs to a TV show's poster on the TV page and presses Enter
- **THEN** the show's detail page opens, and Back returns to the TV page with the same category and scroll position

#### Scenario: Notification item is a link
- **WHEN** a screen reader reaches an item in the open notification dropdown
- **THEN** it is announced as a link to that title's page

### Requirement: Cards with their own buttons keep them separate
On a card that also contains buttons (follow, mark watched, remove), the card's
link SHALL NOT contain those buttons, and activating a button SHALL NOT also
open the card's page. Clicking the rest of the card with the mouse SHALL keep
working as it does today.

#### Scenario: Follow from a person card
- **WHEN** a keyboard user tabs past a person card's poster link to its Follow button and presses Enter
- **THEN** the person is followed and no navigation happens

### Requirement: Icon-only buttons have accessible names
Every button that shows only an icon SHALL have an accessible name that
describes its action. This includes the TV detail page's episode-progress
controls (remove progress, previous/next season, previous/next episode).

#### Scenario: Episode stepper
- **WHEN** a screen reader user edits episode progress on a TV show
- **THEN** the stepper buttons are announced as "Previous season", "Next season", "Previous episode" and "Next episode"

### Requirement: Keyboard focus is visible in both themes
A card link that has keyboard focus SHALL show a visible focus indicator that
contrasts with the background in both light and dark themes. Mouse clicks SHALL
NOT leave a focus ring behind.

#### Scenario: Tab in light theme
- **WHEN** a keyboard user tabs onto a card in light theme
- **THEN** a clearly visible outline surrounds the card

### Requirement: Account controls are keyboard-reachable and named
The control that opens the profile dialog and the Sign Out control SHALL be reachable with Tab at every screen size, SHALL activate with Enter or Space, and SHALL have the accessible names "Edit profile" and "Sign out".

#### Scenario: Open the profile dialog from the keyboard on desktop
- **WHEN** a keyboard user on a desktop-width screen tabs to their avatar in the sidebar and presses Enter
- **THEN** the profile dialog opens

#### Scenario: Sign Out is announced
- **WHEN** a screen reader reaches the sidebar's sign-out icon button
- **THEN** it is announced as "Sign out"

### Requirement: The activity heatmap is keyboard-readable
The Stats activity heatmap SHALL be reachable with a single Tab stop. While it has focus, the arrow keys SHALL move between days following the grid (columns are weeks and rows are weekdays, so Up/Down move one day and Left/Right one week), staying within the shown days, and the focused day's date and count SHALL be shown visibly and announced to assistive technology. Leaving the heatmap with Tab SHALL NOT require passing through each day.

#### Scenario: Reading a day from the keyboard
- **WHEN** a keyboard user tabs to the heatmap and presses Up
- **THEN** the previous day is highlighted and its date and count are shown and announced

#### Scenario: Tabbing past
- **WHEN** a keyboard user tabs into the heatmap and presses Tab again
- **THEN** focus moves to the next control after the heatmap

### Requirement: Form controls have accessible names
Every input, number field, select and switch in the filter drawer and the Add to List dialog SHALL have an accessible name that matches its visible label. In the Add to List dialog, each list SHALL be a checkbox named after the list, toggled with a click on its row or with Space, and not a clickable row that holds an unnamed checkbox.

#### Scenario: Filter drawer year field
- **WHEN** a screen reader user moves to the drawer's first year field
- **THEN** it is announced with its label ("From"), and the label is linked to it

#### Scenario: Adult content switch
- **WHEN** a screen reader user reaches the drawer's adult content switch
- **THEN** it is announced as "Include Adult Content" with its on/off state

#### Scenario: Add to List from the keyboard
- **WHEN** a keyboard user tabs to the checkbox for the list "Favorites" in the Add to List dialog and presses Space
- **THEN** it is announced as "Favorites", and the title is added to that list

### Requirement: Element ids are unique on the page
No two elements on a page SHALL share an `id`, including after the phone Search drawer has been opened.

#### Scenario: Phone search drawer
- **WHEN** a phone user opens the Search drawer from the bottom nav
- **THEN** the page has at most one element with each search box id

### Requirement: Search result cards match the browse cards
Movie and TV result cards on the Search page SHALL offer the same controls as the Movies and TV browse cards, including the watchlist button, and each control's accessible name SHALL include the title it acts on.

#### Scenario: Watchlist from search results
- **WHEN** a user searches Movies for "Fight Club"
- **THEN** the result card has a watchlist button, and its controls are announced with "Fight Club" in their names

### Requirement: Motion follows the reduce-motion setting
When the device asks for reduced motion, the app SHALL NOT animate page transitions, card hover lift or scale, the sidebar's entrance, the Stats count-up, the Stats charts' entrance or the title marquee, and scrolls the app starts itself (going to the top on a page change, jumping to a date) SHALL jump instead of scrolling smoothly: content SHALL appear in its final state at once. With motion allowed, those animations SHALL stay as they are.

#### Scenario: Reduced motion
- **WHEN** a user whose device asks for reduced motion opens Stats
- **THEN** the stat numbers show their final values immediately, the charts appear fully drawn, and changing pages doesn't animate

#### Scenario: Hover with reduced motion
- **WHEN** that user hovers a poster card or a long card title
- **THEN** the card doesn't lift or scale and the title doesn't scroll

#### Scenario: Page change with reduced motion
- **WHEN** that user is scrolled down on Watched or the Watchlist and picks another page
- **THEN** the view jumps to the top without a smooth scroll

#### Scenario: Motion allowed
- **WHEN** a user whose device doesn't ask for reduced motion opens Stats
- **THEN** the numbers count up and the charts animate in as before

### Requirement: Each page has its own title, and navigation is announced
Every page SHALL set the document title to its name followed by "CINE DB" (for example "Watchlist · CINE DB"). Movie, TV and person pages SHALL use the title's or person's name once loaded, and SHALL keep the generic title ("Movie", "TV Show", "Person") when the loaded record has no name. When such a page can't show its subject, its title SHALL name what the page shows instead: "Page Not Found" for an address whose id isn't valid, the page's not-found heading (for example "Movie not found") when the subject doesn't exist, and the page's error heading (for example "Failed to load movie details") when loading failed. A request that succeeds without giving a record SHALL count as a failed load: the page SHALL show its error state with Retry and SHALL be titled with its error heading. When the address changes to another id of the same kind of page, the page SHALL NOT report the previous subject's name or show the previous subject's content for the new address. After an in-app navigation, assistive technology SHALL be told the new page's title through a polite live announcement, without moving focus or changing the scroll position. The announcement SHALL be the title the new page settles on: never the previous page's title, and on a page that loads a name, the loaded name (or the not-found or error title once loading has settled without it), not the generic title shown while it loads. The first page load of the app SHALL NOT be announced.

#### Scenario: Two tabs
- **WHEN** a user has Watched open in one tab and a movie page in another
- **THEN** the tabs read "Watched · CINE DB" and "<movie title> · CINE DB"

#### Scenario: Screen reader navigation
- **WHEN** a screen reader user follows a link from Movies to My Lists
- **THEN** "My Lists · CINE DB" is announced

#### Scenario: Slow detail page
- **WHEN** a screen reader user opens a movie whose details take 3 seconds to load
- **THEN** "<movie title> · CINE DB" is announced once they load, and "Movie · CINE DB" is not announced

#### Scenario: Slow page code
- **WHEN** a screen reader user navigates from the Watchlist to a page whose code is still downloading
- **THEN** nothing is announced until that page shows, and "Watchlist · CINE DB" is not announced

#### Scenario: Detail page fails to load
- **WHEN** a screen reader user opens a movie whose details fail to load
- **THEN** the tab reads "Failed to load movie details · CINE DB", that title is announced, and "Movie · CINE DB" is not announced

#### Scenario: Request succeeds without a record
- **WHEN** a user opens a person page and the person request answers `200` with an empty body
- **THEN** the page shows "Failed to load this person" with Retry, and the tab reads "Failed to load this person · CINE DB", not "Person · CINE DB"

#### Scenario: Subject doesn't exist
- **WHEN** a screen reader user opens a TV show id that TMDB answers with 404
- **THEN** the tab reads "TV show not found · CINE DB" and that title is announced

#### Scenario: Invalid id in the address
- **WHEN** a user opens `/person/abc`
- **THEN** the tab reads "Page Not Found · CINE DB", not "Person · CINE DB", and after an in-app navigation that title is announced

#### Scenario: Loaded record without a name
- **WHEN** a movie loads and TMDB gives it an empty title
- **THEN** the page shows the movie and the tab reads "Movie · CINE DB", not the error heading

#### Scenario: From one person to another
- **WHEN** a user on Brad Pitt's page follows a link to another person's page
- **THEN** "Brad Pitt · CINE DB" is never reported for the new address, and Brad Pitt's details aren't shown there while the new person loads

#### Scenario: First load
- **WHEN** a user opens the app at any address, in development or production
- **THEN** no navigation is announced

#### Scenario: Restored scroll kept
- **WHEN** a user goes Back to a browse page whose scroll position is restored
- **THEN** the announcement doesn't move focus or scroll

### Requirement: Card action buttons name their title
On every title card, each action button's accessible name SHALL include the title it acts on (for example "Remove from watchlist: Dune"), on the Watchlist, Watched and list pages as on the browse, search and For You cards.

#### Scenario: Watchlist card
- **WHEN** a screen reader user moves through the buttons on Watchlist cards
- **THEN** each button is announced with its action and its card's title

### Requirement: Navigation entries are links
Every entry in the sidebar and the phone bottom navigation (including its "More" drawer) SHALL be a link to its page: a plain click or Enter SHALL navigate within the app, and Ctrl/Cmd-click or middle-click SHALL open the page in a new tab.

#### Scenario: Open Stats in a new tab
- **WHEN** a user Ctrl-clicks Stats in the sidebar
- **THEN** Stats opens in a new tab and the current page stays

#### Scenario: Plain click
- **WHEN** a user clicks Watched in the bottom navigation
- **THEN** the app shows Watched without reloading

### Requirement: Password fields declare their purpose
Every password field SHALL say what it holds for password managers: the current-password fields (sign-in, the profile's "Current Password", account deletion) as `current-password`, and every new-password field as `new-password`.

#### Scenario: Profile dialog
- **WHEN** a user's password manager fills the Edit Profile dialog
- **THEN** it fills only "Current Password", never "New Password" or "Confirm Password"

### Requirement: Truncated card titles stay readable
A card title too long for its card SHALL end in an ellipsis, with the full title available as its tooltip text and to assistive technology. It SHALL be re-measured when the card's width changes. With motion allowed, hovering it MAY scroll it into view.

#### Scenario: Touch user
- **WHEN** a touch user sees a card whose title is cut off
- **THEN** the cut is marked with an ellipsis

#### Scenario: Card widens
- **WHEN** the window widens so the full title fits
- **THEN** the ellipsis disappears

### Requirement: The list page is titled with its state
A list page SHALL be titled with the list's name once it loads. When the list doesn't exist it SHALL be titled with its not-found heading ("List not found"), and when the lists failed to load, with its error heading ("Couldn't load your lists"), not the generic "List".

#### Scenario: Unknown list
- **WHEN** a user opens `/lists/999999` and their lists loaded without it
- **THEN** the tab reads "List not found · CINE DB"

#### Scenario: Lists failed to load
- **WHEN** loading the user's lists fails on a list page
- **THEN** the tab reads "Couldn't load your lists · CINE DB"

### Requirement: A page has one main landmark
Every page SHALL have exactly one `main` landmark. Regions inside it that need a name SHALL use a labelled section, not another `main`.

#### Scenario: Movies grid
- **WHEN** a screen reader user lists the landmarks on /movies
- **THEN** there is one main landmark, and the results are a region named "Movie results" inside it

### Requirement: A navigation to a page with the same title is announced
After an in-app navigation, the new page's title SHALL be announced even when it is identical to the previously announced title.

#### Scenario: Two films with one name
- **WHEN** a screen reader user on "Dune" (2021) opens "Dune" (1984) from its recommendations
- **THEN** "Dune · CINE DB" is announced again

### Requirement: Shortened titles stay readable after the font loads
A title cut short with an ellipsis SHALL offer its full text (tooltip and hover scroll), including when it only overflows once the app's web font has loaded.

#### Scenario: Font swaps in after the cards render
- **WHEN** a card's title fits in the fallback font but overflows once Poppins loads
- **THEN** the title carries the full text as its tooltip

### Requirement: State stays visible in Windows contrast themes
When the operating system forces its own colors (a Windows contrast theme), every control whose state the app shows SHALL still show that state: the picked stars of a rating, the selected navigation entry, the active tab, a switch's on or off position, the chosen option of a radio group or segmented control, the selected category of a browse page, and the filled part of a progress or password-strength bar. Poster cards and dialogs SHALL keep a visible edge. Keyboard focus SHALL stay visible. Outside forced colors, nothing SHALL change.

#### Scenario: Rating dialog
- **WHEN** a user in a contrast theme picks 7 in the rating dialog
- **THEN** the first seven stars are visibly marked and the other three are not

#### Scenario: Navigation and tabs
- **WHEN** a user in a contrast theme is on the Watchlist with the sidebar shown, and opens a page with tabs
- **THEN** the Watchlist entry is marked as selected, and the active tab is marked

#### Scenario: Switches and choices
- **WHEN** a user in a contrast theme opens the filter drawer and the Mark as Watched dialog
- **THEN** each switch shows whether it is on, and the chosen option of each choice group is marked

#### Scenario: Cards keep their edges
- **WHEN** a user in a contrast theme browses a poster grid
- **THEN** each card has a visible border separating it from the page and its neighbors

#### Scenario: No change otherwise
- **WHEN** the system does not force colors
- **THEN** the pages look as they did before this change in both themes

### Requirement: Arrow keys move through poster grids
In every poster grid (browse, search, company and keyword pages, People, the library pages and the grids on detail, person and collection pages), when focus is on a card or one of its buttons, the arrow keys SHALL move focus to a neighboring card's link: Left and Right to the previous and next card in reading order, Up and Down to the card in the row above or below that is closest horizontally, Home and End to the first and last card loaded. At an edge the key SHALL do nothing. A moved-to card SHALL be scrolled into view (smoothly unless the user asked for reduced motion). Tab and Shift+Tab SHALL keep their current order. The keys SHALL do nothing while focus is in a text field or inside a dialog, drawer or menu, or with Ctrl, Alt or Meta held.

#### Scenario: Down to the next row
- **WHEN** focus is on the second card of a row and the user presses Down
- **THEN** focus moves to the card below it in the next row

#### Scenario: Last card of a row
- **WHEN** focus is on the last card of a row and the user presses Right
- **THEN** focus moves to the first card of the next row

#### Scenario: Typing in the search box
- **WHEN** focus is in the search field and the user presses Down
- **THEN** focus stays in the field and the grid is unaffected

### Requirement: Card keys act on the focused browse card
When focus is on a browse or search poster card (or one of its buttons), `w` SHALL do what the card's watchlist button does and `m` SHALL do what its watched button does when that button marks (opening the Mark as Watched dialog), and both SHALL report the same messages. `m` SHALL do nothing on a title already watched: unmarking deletes the watch's date, zone, runtime and platform, so it stays a click. The keys SHALL do nothing when no such card has focus, while typing, inside a dialog, drawer or menu, or with a modifier key held.

#### Scenario: Add to watchlist by key
- **WHEN** a browse card for a title not on the watchlist has focus and the user presses `w`
- **THEN** the title is added to the watchlist with the usual message, and focus stays on the card

#### Scenario: Mark watched by key
- **WHEN** a browse card for an unwatched title has focus and the user presses `m`
- **THEN** the Mark as Watched dialog opens for that title

#### Scenario: m never unmarks
- **WHEN** a browse card for a watched title has focus and the user presses `m`
- **THEN** nothing happens and the title stays watched

#### Scenario: No card focused
- **WHEN** focus is on the page body and the user presses `w`
- **THEN** nothing happens

### Requirement: The key list is one keypress away
Pressing `?` outside a text field, dialog, drawer or menu SHALL open a dialog listing the grid keys, the rate page's keys and the keys that work anywhere. Escape or its close button SHALL close it and return focus where it was.

#### Scenario: Open and close
- **WHEN** a card has focus and the user presses `?`, then Escape
- **THEN** the key list opens, then closes with focus back on the card

#### Scenario: Keys that work anywhere
- **WHEN** the user opens the list
- **THEN** it names `/` for search and `?` for the list itself

### Requirement: A key moves to the search box
Pressing `/` outside a text field, dialog, popover, drawer or menu SHALL move focus to the sidebar's search box, select the text in it, and SHALL NOT type the character. With Ctrl, Alt or Meta held, or when the search box isn't shown (a phone, the collapsed sidebar), the key SHALL be left to the browser.

#### Scenario: From a page
- **WHEN** a user on Movies at desktop width presses `/`
- **THEN** the sidebar's search box has focus and its text has no `/` added

#### Scenario: While typing
- **WHEN** the user types `/` in a filter, a review or the search box itself
- **THEN** the character is typed and focus doesn't move

#### Scenario: Search box not shown
- **WHEN** the search box is hidden and the user presses `/`
- **THEN** focus doesn't move

### Requirement: Choices in selects and filter chips work with assistive technology
The options of an open select SHALL be exposed as options with their selected state. The genre chips in the filter drawer SHALL be buttons that say whether they are pressed, reachable with Tab and switched with Enter or Space.

#### Scenario: Open select
- **WHEN** a screen reader user opens any select
- **THEN** each choice is announced as an option, and the chosen one as selected

#### Scenario: Genre by keyboard
- **WHEN** a keyboard user tabs to a genre chip and presses Space
- **THEN** the genre is picked and announced as pressed

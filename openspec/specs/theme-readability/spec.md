# theme-readability Specification

## Purpose

Makes page text and UI chrome readable in both the light and dark themes, so switching theme never leaves labels, legends or tooltips washed out against the background.

## Requirements

### Requirement: Stats page is readable in both themes
The Stats page SHALL render its stat-card labels and suffixes, heatmap month
and legend labels, empty heatmap cells, chart and heatmap tooltips, and poster
captions in colors derived from the active theme. In light mode, none of these
SHALL be drawn as white or near-white text or fills on the light background. In
dark mode, they SHALL look as they did before this change.

#### Scenario: Light mode labels
- **WHEN** a user with watched titles opens Stats in light mode
- **THEN** the stat-card labels, heatmap "Less"/"More" legend and month labels are dark text that is clearly readable on the light background

#### Scenario: Light mode empty heatmap cells
- **WHEN** the heatmap shows days with no activity in light mode
- **THEN** those cells are visible as a light gray grid, not invisible white-on-white

#### Scenario: Tooltip in light mode
- **WHEN** the user hovers a chart point or heatmap cell in light mode
- **THEN** the tooltip's background and text follow the light theme and are readable

#### Scenario: Dark mode unchanged
- **WHEN** a user opens Stats in dark mode
- **THEN** labels, legend, cells and tooltips look the same as before this change

### Requirement: Icons, captions and placeholders follow the active theme
The idle watched and watchlist icons on title cards, detail pages, Search, Watchlist and For You SHALL use the theme's accent in dark mode and the theme's text color in light mode, and the watchlist icon of a title in the watchlist SHALL use the same "in watchlist" color everywhere, detail pages included. Empty-state icons, muted card captions, filter chip borders and the no-poster placeholder SHALL take their colors from the active theme, so each is readable on that theme's background. The detail page's backdrop fade SHALL blend into the active theme's background. Text drawn on a fill that is the same in both themes (a gold badge, an avatar color) MAY keep a fixed color that contrasts with that fill.

#### Scenario: Light mode card icons
- **WHEN** a user in light mode views a movie card they haven't watched or added
- **THEN** its watched and watchlist icons use the light theme's text color, not pure black

#### Scenario: Light mode empty state
- **WHEN** a user in light mode sees an empty search, Calendar or For You result
- **THEN** the empty-state icon uses a muted color from the light theme, not a fixed light gray

#### Scenario: Missing poster in light mode
- **WHEN** a title without a poster is shown in light mode
- **THEN** its placeholder uses a light fill and readable text from the light theme, not a dark navy block

#### Scenario: Detail page watchlist icon
- **WHEN** a user in light mode opens a movie that isn't in their watchlist, then adds it
- **THEN** the icon first uses the light theme's text color, then the same "in watchlist" color as on title cards

#### Scenario: Detail backdrop in light mode
- **WHEN** a user in light mode opens a movie with a backdrop image
- **THEN** the backdrop fades into the light background, not into dark navy

### Requirement: Secondary text meets AA contrast in both themes
Secondary and tertiary text (descriptions, captions, form hints, muted labels) SHALL have at least 4.5:1 contrast against every page, card and popup background of the active theme, in light and dark mode. Placeholders and disabled text are exempt. Icons that carry meaning SHALL keep at least 3:1.

#### Scenario: Light mode caption
- **WHEN** a user in light mode reads a card caption or a form hint in the profile dialog
- **THEN** its contrast with the background is at least 4.5:1

#### Scenario: Dark mode caption
- **WHEN** a user in dark mode reads the same caption
- **THEN** its contrast with the background is at least 4.5:1

### Requirement: Sidebar wordmark is readable in both themes
The sidebar's "CINE DB" wordmark, and the single-letter mark shown in the collapsed icon rail, SHALL use the brand gold in the dark theme and a darker brass in the light theme, and SHALL measure at least 4.5:1 against the sidebar background in each theme. Showing the wordmark SHALL NOT make the sidebar taller than its visible area at a 1366×768 viewport on any page.

#### Scenario: Light theme sidebar
- **WHEN** a signed-in user in light mode views any page at desktop width
- **THEN** the sidebar wordmark measures at least 4.5:1 against the sidebar background

#### Scenario: Dark theme sidebar
- **WHEN** a signed-in user in dark mode views any page at desktop width
- **THEN** the sidebar wordmark is gold and measures at least 4.5:1 against the sidebar background

#### Scenario: Collapsed rail
- **WHEN** the sidebar is shown as the icon rail, in either theme
- **THEN** the single-letter mark measures at least 4.5:1 against the sidebar background

#### Scenario: Sidebar fits at 1366×768
- **WHEN** a signed-in user opens a browse page (Movies, TV or Anime) at 1366×768
- **THEN** the sidebar shows no scrollbar of its own

### Requirement: Primary buttons and links are readable in both themes
Text on a primary (gold) button SHALL be dark and measure at least 4.5:1 against the button. Text links SHALL use the brand gold in the dark theme and the darker brass in the light theme instead of a default blue, and SHALL measure at least 4.5:1 against the background behind them. This SHALL hold on every page, signed in or not.

#### Scenario: Primary button text
- **WHEN** a page shows an enabled primary button, in either theme
- **THEN** its label is dark text that measures at least 4.5:1 against the gold button

#### Scenario: Links in light mode
- **WHEN** a page shows a text link in light mode
- **THEN** the link is brass, not blue, and measures at least 4.5:1 against its background

#### Scenario: Links in dark mode
- **WHEN** a page shows a text link in dark mode
- **THEN** the link is gold, not blue, and measures at least 4.5:1 against its background

### Requirement: Controls in the accent color are readable in both themes
The text of default buttons (at rest, on hover and pressed), tabs, page numbers, radio buttons, picked days in a date picker, gold tags and the navigation's count badges SHALL measure at least 4.5:1 against what is behind it, in both themes.

#### Scenario: Hover in light mode
- **WHEN** a user in light mode hovers a default button
- **THEN** its text measures at least 4.5:1 against the button

#### Scenario: Selected tab in light mode
- **WHEN** a user in light mode opens Edit Profile
- **THEN** the selected tab's label measures at least 4.5:1 against the dialog

### Requirement: The page opens in the chosen theme
The page background and text SHALL be in the theme the device resolves to (the saved Dark or Light, or for System the device's current light/dark setting) from the first paint, before the app has rendered. A device that resolves to dark SHALL NOT see a light page while the app loads, and one that resolves to light SHALL NOT see a dark page.

#### Scenario: Reload in dark mode
- **WHEN** a user whose saved theme is dark reloads any page
- **THEN** the page background is dark from the first paint of the app, with no light flash before it

#### Scenario: System on a light device
- **WHEN** a device that never chose a theme, set to light at the system level, opens the app
- **THEN** the page is light from the first paint, with no dark flash before it

#### Scenario: Saved choice wins over the device
- **WHEN** a user whose saved theme is dark opens the app on a device set to light
- **THEN** the page is dark from the first paint

### Requirement: Browser UI follows the active theme
The browser's own UI colors SHALL follow the active theme: the mobile address bar color (`theme-color`), native form controls and popups (`color-scheme`), and scrollbars in browsers that don't support the WebKit scrollbar styles.

#### Scenario: Light theme on a phone
- **WHEN** a user switches to the light theme on a mobile browser
- **THEN** the address bar uses the light theme's background color, not navy

#### Scenario: Dark theme in Firefox
- **WHEN** a user with the dark theme opens a long page in Firefox
- **THEN** the page scrollbar uses dark colors

### Requirement: The theme can follow the device
The theme choice SHALL offer Dark, Light and System. System SHALL follow the device's light/dark setting and SHALL change the open page when that setting changes, without a reload. A device that has never chosen a theme SHALL use System; a device that saved Dark or Light SHALL keep it. The choice SHALL stay a device preference: kept on that device across sign-out and sign-in, not sent to the server.

#### Scenario: Device switches while the page is open
- **WHEN** the choice is System and the device switches from dark to light
- **THEN** the page, its dialogs and the browser's address bar color switch to light without a reload

#### Scenario: New device
- **WHEN** a device with no saved theme opens the app
- **THEN** the theme choice shows System selected and the page follows the device

#### Scenario: Existing choice kept
- **WHEN** a device that saved Light before this change opens the app
- **THEN** the page is light and the choice shows Light, whatever the device setting

### Requirement: The theme can be chosen on every screen size
The theme choice SHALL be reachable on phones, tablets and desktops, and SHALL show which of Dark, Light and System is selected. On the sidebar it SHALL take the place of the current theme button, adding no row to the sidebar. Every option SHALL be keyboard-reachable and named for screen readers.

#### Scenario: Phone
- **WHEN** a phone user opens the bottom nav's More drawer
- **THEN** it offers Dark, Light and System with the current choice selected, and picking one applies it at once

#### Scenario: Desktop sidebar
- **WHEN** a desktop user opens the sidebar footer's theme control
- **THEN** it offers Dark, Light and System, and the sidebar is no taller than before

# app-identity Specification

## Purpose

Makes the browser tab, search snippet and installed-app (PWA) metadata identify the app as CINE DB instead of the Create React App template it was generated from.

## Requirements

### Requirement: Installed app is named CINE DB
The web app manifest SHALL name the app "CINE DB" in both its short and full
name. It SHALL NOT contain Create React App template names.

#### Scenario: Install as an app
- **WHEN** a user installs the site as an app from the browser
- **THEN** the install prompt and the installed app show "CINE DB", not "React App"

### Requirement: Page metadata describes the app
The HTML page SHALL carry a meta description that describes CINE DB. It SHALL
NOT contain the Create React App template description or template comments.

#### Scenario: Page source
- **WHEN** the served `index.html` is inspected
- **THEN** its meta description mentions tracking movies and TV shows, and it doesn't contain "create-react-app"

### Requirement: App icons show CINE DB branding
The browser-tab favicon, the Apple touch icon and every icon listed in the web app manifest SHALL show CINE DB branding. They SHALL NOT be the Create React App default React logo. Each icon file SHALL match the pixel size the manifest declares for it.

#### Scenario: Browser tab
- **WHEN** the app is opened in a browser
- **THEN** the tab's favicon is the CINE DB icon, not the React logo

#### Scenario: Install as an app
- **WHEN** a user installs the site as an app, or adds it to a phone home screen
- **THEN** the launcher icon is the CINE DB icon at the declared 192×192 or 512×512 size

### Requirement: Browser tab is titled CINE DB
The HTML page's title SHALL be "CINE DB", written the same way as the manifest's app name.

#### Scenario: Open the app
- **WHEN** a user opens the app in a browser tab
- **THEN** the tab reads "CINE DB", not "CineDB" or "React App"

### Requirement: Titles can be shared to the installed app
Where the platform supports it, the installed app SHALL be offered as a target when another app shares text or a link. The shared text SHALL be handled as if the user had searched for it: a title link in it opens that title or searches for it as a pasted link does, other text shows search results. A signed-out user SHALL get there after signing in. When a shared link opens a title, Back SHALL NOT return to the shared address.

#### Scenario: Share from IMDb
- **WHEN** the user shares a movie from the IMDb app, as a sentence with its link, to CINE DB
- **THEN** that movie's page opens

#### Scenario: Link without text
- **WHEN** the sharing app passes only a link and no text
- **THEN** the link is handled the same way

#### Scenario: Signed out
- **WHEN** a signed-out user shares an IMDb movie link to the app and signs in
- **THEN** the movie's page opens

#### Scenario: Plain text
- **WHEN** the user shares the text "Severance"
- **THEN** the search results for "Severance" are shown

### Requirement: The installed app has shortcuts
The manifest SHALL offer shortcuts to Search, Watchlist and Rate, each opening that page.

#### Scenario: Long press on the icon
- **WHEN** an Android user holds the app's icon and picks Watchlist
- **THEN** the app opens on the Watchlist

### Requirement: The icon fills the platform's shape
The manifest SHALL include icons made for platforms that crop icons to a shape, at 192×192 and 512×512, whose mark stays whole inside the platform's safe area, beside the existing icons.

#### Scenario: Round icons
- **WHEN** the app is installed on a phone that shows round icons
- **THEN** the icon fills the circle and the mark isn't cut off

### Requirement: An update keeps the installed app
Changes to the manifest SHALL keep the app's identity, so an app installed before an update is updated rather than installed a second time.

#### Scenario: Installed before this change
- **WHEN** a user who installed the app earlier opens it after the browser has picked up the update
- **THEN** it is still one installed app, now with the shortcuts

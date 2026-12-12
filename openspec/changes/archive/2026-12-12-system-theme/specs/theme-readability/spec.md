## MODIFIED Requirements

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

## ADDED Requirements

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

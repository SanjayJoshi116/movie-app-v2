## Why

The app can be put on a phone's home screen, but without an icon made for Android's icon shapes and without shortcuts, and sharing a title from the IMDb app means copying its link by hand. Searching for a pasted link already opens the title (0.52.0), so a share target needs little more than the manifest (ideas.md 31).

## What Changes

- The manifest gets an id, a scope, icons that fill Android's icon shapes, and shortcuts to Search, Watchlist and Rate.
- The installed app appears in Android's share menu: sharing a title from IMDb or TMDB opens it here, and one from Letterboxd or JustWatch searches for it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-identity`: icons for Android, shortcuts and the share target.

## Impact

- `public/manifest.json`, two new icon files, a small fallback in `SearchPage.tsx`. No backend change, no service worker.
- Works only for an app installed over HTTPS (`docker-compose.tls.yml`). Safari on iOS has no share target.
- Builds on `paste-link`.

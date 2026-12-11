## Context

The four pages' empty branches are antd `Empty` blocks with one description and at most one button (Watched, Watchlist: Browse; Lists: the page header has Create and Import; Stats: none). The import dialogs are self-contained components (`CSVUploadModal`, `TmdbImportModal`, `CSVImportAllModal`, `CSVListImportModal`) with `open`/`onClose` and an optional `onBusyChange`, today mounted from Edit Profile and the Lists page. TMDB connection status is `getTMDBAuthStatus()` → `{ connected, needsReconnect }`, read today by Edit Profile only. For You's empty state already links `/welcome`.

## Goals / Non-Goals

**Goals:** every empty library page offers its one-click starts; same layout across pages.

**Non-Goals:** a guided tour, an onboarding checklist, changes to `/welcome`, the Following/Didn't finish/Calendar empty states, the TMDB connect flow itself (it stays in Edit Profile; the empty state only offers the import once connected).

## Decisions

- **`StartEmpty({ icon, description, actions })`** renders `Empty` with the actions as a wrapping `Space` of buttons (primary first), so phones wrap instead of overflowing. Icons keep the current per-page colors.
- **Dialogs mounted only while open** (`{open && <CSVUploadModal open … />}`), like `SaveAsListDialog`, so a page that never opens them pays nothing, and the lazy follow/mute fetches aren't started.
- **TMDB status through a small `useTmdbConnected(enabled)` hook**: one request when enabled (the page is empty and loaded), the session check before applying, `true` only for `connected && !needsReconnect`. No caching beyond the component; an empty page is rare.
- **After an import the page needs nothing extra**: the import dialogs already reload the library contexts they wrote.
- **Lists' collection hint is text**, not a link: there's no page listing collections yet. When `collection-pages` lands it can link there.

## Risks / Trade-offs

- [More e2e mocks: empty-state tests now call `tmdb-auth/status/`] → mock it once in the base fixtures only if more than the new tests hit it; otherwise per test.
- [An import dialog opened from a page and Edit Profile at once] → impossible in practice (both are modal); each instance holds its own run.

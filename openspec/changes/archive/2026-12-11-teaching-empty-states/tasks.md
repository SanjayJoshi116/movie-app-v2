## 1. Shared

- [x] 1.1 (test written, not run yet) `src/components/StartEmpty.tsx` (Empty + wrapping action buttons) with a test
- [x] 1.2 (test written, not run yet) `useTmdbConnected(enabled)` hook (one status request when enabled, session check, connected and not needing reconnect); test

## 2. Pages

- [x] 2.1 Watched empty: Browse movies, Import from CSV (`CSVUploadModal`), Import from TMDB when connected (`TmdbImportModal`)
- [x] 2.2 Watchlist empty: Browse popular, Import from TMDB when connected, Restore a backup (`CSVImportAllModal`)
- [x] 2.3 Lists empty: Create a list, Import a list from CSV, collection hint text
- [x] 2.4 (closing the import dialog reloads the stats) Stats empty: Rate titles (`/welcome`), Import from CSV, Browse movies
- [x] 2.5 Dialogs mounted only while open; empty branch still only after a successful load

## 3. Tests and docs

- [x] 3.1 (written: `TeachingEmptyStates.test.tsx`, `StartEmpty.test.tsx`; old-copy assertions in Jest/e2e updated; base e2e mocks answer `tmdb-auth/status/`; passed 2026-12-11) Jest per page: actions present, TMDB entry only when connected, hidden on status failure, dialog opens in place
- [x] 3.2 (written: `e2e/teaching-empty-states.spec.ts`; passed 2026-12-11) E2E (TS): Watched empty → CSV import → titles listed; phone layout wraps without overflow
- [x] 3.3 (typecheck and lint pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files
- [x] 3.4 CLAUDE.md "Load and write feedback": empty CTA through `StartEmpty`

## 1. Reload once on missing page code

- [x] 1.1 `src/utils/lazyPage.ts`: `lazyPage(loader)` over `React.lazy`, chunk-error detection (`ChunkLoadError` name, `/Loading (CSS )?chunk/` message), the `cinedb_chunk_reload` sessionStorage marker with a 60 s window, reload and a never-settling promise, rethrow otherwise.
- [x] 1.2 Switch every `lazy(() => import(...))` in `App.tsx` to `lazyPage`.
- [x] 1.3 Jest: a chunk error reloads once and writes the marker; a second within 60 s rethrows; an older marker reloads again; a non-chunk error rethrows without a reload.

## 2. New-version notice

- [x] 2.1 `src/utils/appVersion.ts`: read the running `/static/js/` script set; `fetchServedScripts()` (`GET /`, `cache: "no-store"`, `DOMParser`), empty set = failed check; `isNewVersion(running, served)` as a set comparison.
- [x] 2.2 `UpdateNotice` in the shell: checks on focus and on becoming visible, open ≥ 10 min and last check ≥ 10 min ago, never while hidden; `role="status"` bar with Reload and Later; Later hides it until a different script set. Fits above `BottomNav` on phones, follows both themes, no hardcoded colors.
- [x] 2.3 Jest: same set → no notice; different set → notice; Later then the same set → hidden; a failed or script-less answer → nothing; no check before 10 min or while hidden.

## 3. Checks and docs

- [x] 3.1 e2e `e2e/app-updates.spec.ts`: a page chunk routed to 404 → one reload, then the route's error state with no second reload; with `page.clock`, a routed `/` naming another script → the notice, Reload reloads. No unmocked app API call.
- [x] 3.2 `npm run typecheck`, `npm run lint`, and the Jest tests of the changed files.
- [x] 3.3 CLAUDE.md (pages load through `lazyPage`; the version check compares scripts, so keep `INLINE_RUNTIME_CHUNK=false` and `index.html` `no-cache`), README, features.txt.

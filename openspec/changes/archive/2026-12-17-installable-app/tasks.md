## 1. Manifest

- [x] 1.1 `id`, `scope` and `start_url` as `/`, shortcuts, `share_target`
- [x] 1.2 `maskable192.png` and `maskable512.png` rendered from `icon.svg` with the mark in the safe area

## 2. Search page

- [x] 2.1 Use the `url` parameter when `q` is empty, and drop it from the address

## 3. Tests

- [x] 3.1 Manifest: required fields, every icon file exists at its declared size, shortcut and share paths are real routes
- [x] 3.2 `SearchPage.links.test.tsx`: link in a sentence through `q`, link through `url`, both given
- [x] 3.3 Signed out: the shared address survives signing in

## 4. Docs and checks

- [x] 4.1 `CHANGELOG.md`, `README.md` (installing, HTTPS, Android only for sharing), `docs/ARCHITECTURE.md` (icon rendering), `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 4.2 Changed tests, `npm run typecheck`, `npm run lint`
- [ ] 4.3 By hand, before archiving: install on a real Android phone over HTTPS and share a title from the IMDb app

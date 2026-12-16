## 1. Shield

- [x] 1.1 `spoilerShield.ts`: season 0 is hidden when there is progress; comment updated
- [x] 1.2 `EpisodeGuide.tsx`: no score tag on a hidden row

## 2. Tests

- [x] 2.1 `spoilerShield.test.ts`: specials with and without progress
- [x] 2.2 `EpisodeGuide.test.tsx`: a hidden row has no score in the page and gains it on reveal; specials hidden while tracking, shown when not tracked, watched or switched off; revealing one special leaves the others hidden

## 3. Docs and checks

- [x] 3.1 `CLAUDE_HISTORY.md` (Spoiler shield), `README.md` if it describes specials, `CHANGELOG.md`, `ideas.md` 1a
- [x] 3.2 Changed Jest files, `npm run typecheck`, `npm run lint`

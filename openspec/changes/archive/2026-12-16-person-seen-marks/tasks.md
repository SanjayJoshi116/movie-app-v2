## 1. Credits

- [x] 1.1 `personCredits.ts`: `mergeCrew` items keep `jobs`; `seenCount()` over id and date pairs with the device's today
- [x] 1.2 `PersonPage.tsx`: "Seen" in the subtitles of all three tabs, the count line in Movies and, for directed films, in Crew, all gated on the loaded watched history

## 2. Tests

- [x] 2.1 `personCredits.test.ts`: counted once, undated and future left out, only "Director" counts as directing, none directed
- [x] 2.2 Person page Jest: marks in each tab, both lines, no marks or counts while loading or failed, 0 of N, TV without a count
- [x] 2.3 `e2e/axe.spec.ts`: the person page's mocks gain credits, one of them watched, so the scan covers the cards

## 3. Docs and checks

- [x] 3.1 `README.md` features, `CHANGELOG.md`, `ideas.md` 8
- [x] 3.2 Changed Jest files, `npm run typecheck`, `npm run lint`

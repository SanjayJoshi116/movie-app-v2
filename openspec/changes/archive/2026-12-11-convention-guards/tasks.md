## 1. Lint rules

- [x] 1.1 Move `eslintConfig` from `package.json` to `.eslintrc.js` unchanged (react-app, react-app/jest, the e2e override); confirm `npm run lint` output is identical (delete `.eslintcache` first)
- [x] 1.2 Add the four `no-restricted-syntax` selectors for `src/**` with messages naming `localISODate`, `goBack`, `sharedGet`, the color constants/`theme.useToken()`; overrides for `goBack.ts`, the allowed color modules and `src/**/__tests__/**` / `*.test.*`, and the tmdb.ts-only `api.get` rule with a commented disable at `sharedGet`'s call
- [x] 1.3 Prove each rule: a scratch file per rule fails lint with the message, then delete it; `npm run lint` passes on the tree

## 2. Property tests

- [x] 2.1 Add `fast-check` exact (3.23.2: 4.x's `main` is an ES module, which Jest 27 can't load) to devDependencies; `npm install`
- [x] 2.2 `src/utils/__tests__/csvProperties.test.ts` with a fixed global seed: CSV round trip, `cutChars`, `normalizeWatchedAt` (frozen clock), `parseId`
- [x] 2.3 (counterexample was a test-setup bug, not the parser: CRA's resetMocks emptied the beforeAll Date.now mock; mocked in beforeEach now, passed 2026-12-11) Fix any counterexample in `csvParse.ts`/`export.ts` (with a regression example test), or narrow the generator with a comment when the input can't occur
- [x] 2.4 (passed 2026-12-11) Run the new test and `csvParse.test.ts`, `csvNeutralize.test.ts`, `csvBom.test.ts`

## 3. Docs

- [x] 3.1 CLAUDE.md "Verification": the config lives in `.eslintrc.js`; name the four lint-enforced rules where their conventions are described; note the property test beside the CSV rules

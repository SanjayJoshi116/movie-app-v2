## Context

ESLint 8.57 with `react-app` configs, run by `npm run lint` over `src` and `e2e` with `--max-warnings=0`; the config lives in `package.json`'s `eslintConfig` (JSON, one e2e override turning off three Jest rules). Checked 2026-12-11: no `toISOString().slice(0, 10)` in `src/` (four in `e2e/` fixtures, which stay allowed), `navigate(-1)` only in `goBack.ts`, `api.get` only inside `sharedGet`, hex literals only in the allowed modules and test files. Jest runs through `react-scripts test` (Jest 27). Parsers: `csvParse.ts` (`parseCSV`, `cutChars`, `parseId`, `normalizeWatchedAt`), `export.ts` (`buildCSVString` with formula escape and BOM).

## Goals / Non-Goals

**Goals:** the four rules fail lint with a message naming the helper to use; the four properties run in every `npm test`/CI run, deterministic.

**Non-Goals:** a custom ESLint plugin; rules for `fontSize` and `sessionStorage.setItem`; hex colors in CSS files; property tests for the backend.

## Decisions

- **`no-restricted-syntax` with AST selectors**, each with a `message` naming the replacement. Selectors:
  - `CallExpression[callee.property.name=/^(slice|substring)$/][callee.object.callee.property.name='toISOString'][arguments.length=2][arguments.1.value=10]`
  - `CallExpression[callee.name='navigate'][arguments.0.type='UnaryExpression'][arguments.0.operator='-'][arguments.0.argument.value=1]`
  - `CallExpression[callee.object.name='api'][callee.property.name='get']` (tmdb.ts only)
  - `Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]` and the same on `TemplateElement[value.raw=…]`
  Alternative: a local plugin with real rules — rejected, more code to keep than four selectors.
- **`.eslintrc.js` instead of `package.json`.** An override's `no-restricted-syntax` replaces the base list, so the allowed-modules override and the tmdb.ts override must restate the other selectors; JS lets them share constants. `package.json`'s `eslintConfig` is removed so there is one source (ESLint would use `.eslintrc.js` first anyway). The e2e override moves over unchanged, and `e2e/` gets none of the four rules.
- **`goBack.ts` and `sharedGet`'s one call** use an override (goBack) and a single `eslint-disable-next-line no-restricted-syntax -- <reason>` (sharedGet), since the tmdb rule targets the rest of the same file.
- **fast-check, exact pin.** Latest is 4.x (engines node ≥ 12.17). If Jest 27's resolver can't load 4.x's package exports, pin the last 3.x instead; either way exact. `fc.configureGlobal({ seed: <constant>, numRuns: 300 })` at the top of the test file, so CI and local runs are the same; a failure prints the seed and path.
- **Properties, and their honest bounds.** Round trip uses fixed header names (headers aren't escaped and come from code) and at least two columns, so a row can never be a blank line; cells are `fc.string({ unit: "grapheme" })` plus a constant pool of hostile values. `cutChars` checks code-point length and that the output's lone surrogates are a subset of the input's (a lone one already in the input isn't the cutter's doing). `normalizeWatchedAt` runs with a frozen `Date.now`. `parseId` is checked against a reference predicate over digit strings, numbers around the bounds and non-digit noise. A counterexample is fixed in the parser, unless it shows an input the app never produces, in which case the generator is narrowed with a comment saying why.

## Risks / Trade-offs

- [A selector misses a variant (`slice(0,10)` on a variable holding the ISO string)] → the rules catch the pattern reviews found; the rest stays a review item.
- [Properties find a real bug and grow the change] → that is the point; fix it here, keep the fix minimal.
- [Generated runs slow the unit tests] → 300 runs per property on pure string functions is well under a second.

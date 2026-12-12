## 1. Report

- [x] 1.1 `src/constants/app.ts`: `APP_VERSION` from `REACT_APP_VERSION`, `"dev"` when unset.
- [x] 1.2 `src/utils/crashReport.ts`: route pattern from the pathname and `useParams()` values (`:name`, splat `*`, no query or hash, first segment only on an unmatched mailed-link path), the four-line report with the message cut at 300 characters and `?…` for query strings.
- [x] 1.3 Jest: `/movie/550` → `/movie/:id`; `/reset-password/abc/def` → `/reset-password/:uid/:token` with neither value in the text; a message with `?request_token=x` loses the token; long messages are cut.

## 2. Error screen

- [x] 2.1 `DefaultErrorFallback` as a function component: inside a router, Go back (`goBack`, fallback `/home`), Copy details and Refresh; outside, Refresh only.
- [x] 2.2 Copy details: `navigator.clipboard.writeText` then a "Details copied" toast; on failure or no clipboard, a labelled read-only text area with the report selected.
- [x] 2.3 Jest: a throwing route shows the three actions; Go back navigates to `from` or `/home`; Copy writes the report; a rejected clipboard shows the text area; the root boundary still renders without a router.
- [x] 2.4 Add the error screen (open state, inside a route) to `dialogsAxe.test.tsx`'s pattern or its own Jest axe check.

## 3. Build and docs

- [x] 3.1 `Dockerfile.frontend`: set `REACT_APP_VERSION` from `package.json` for `npm run build`; same in CI's build step; `test_compose_config.py` checks the Dockerfile line.
- [x] 3.2 `npm run typecheck`, `npm run lint`, the Jest tests of the changed files, `test_compose_config.py`.
- [x] 3.3 CLAUDE.md (Route guard and boundaries: the fallback's actions, the report's no-address-values rule, `APP_VERSION`), README, features.txt.

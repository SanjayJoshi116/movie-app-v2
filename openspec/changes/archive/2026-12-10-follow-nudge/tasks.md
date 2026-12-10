## 1. Prerequisite and helper

- [x] 1.1 Confirm `follow-role-scopes` is applied (follow `POST` accepts `scope`); `followPerson` and `FollowedPeopleContext.follow` take an optional scope
- [x] 1.2 `src/utils/followNudge.ts` `nudgeCandidates(kind, details)` with Jest tests (directors cap 2, creators, lead, dedupe director-who-stars, empty credits)

## 2. UI

- [x] 2.1 `FollowNudge` component: waits for the follow list (no buttons while loading, hidden on error), filters followed people, per-person Follow with scope, Not now, hides when empty
- [x] 2.2 `MovieDetails.tsx` and `TVShowDetails.tsx`: open the nudge after a successful save of 9 or more; page-local dismissed flag
- [x] 2.3 Jest: shown after 9, not after 8 or a failed save, already-followed filtered, follow success removes / failure keeps, error hides, Not now persists through a re-rate

## 3. e2e and docs

- [x] 3.1 TS e2e: rate a movie 9, follow its director from the offer (mocks followed-people list and POST; asserts the scope sent) — CI runs it
- [x] 3.2 ideas.md 132 status; run typecheck, lint, changed Jest files

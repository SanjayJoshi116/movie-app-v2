## Why

Rating a title 9 or 10 is the moment a user is most likely to want more from the people who made it, but following them means scrolling to the cast, opening a person page and pressing Follow. The detail page already loaded the director(s), the show's creators and the lead (ideas.md 132). This is the light, in-the-moment version of "faces you keep seeing" (22), with no library-wide analysis.

## What Changes

- After a rating of **9 or more** is saved on a movie or TV detail page, the page offers to follow up to three people from that title who aren't followed yet: the director(s) (movies) or creator(s) (TV), at most two, plus the lead (first-billed cast member).
- One tap per person. A director or creator is followed with scope **Directing & writing**, the lead with scope **Acting** (from `follow-role-scopes`), so the nudge brings the work that earned the rating, not everything they touch.
- The offer shows only people not already followed, waits for the follow list to load (it never offers Follow over an unknown state), hides when nobody is left, and has a **Not now** that hides it for the page visit.
- Not on the rate page (`/watched/rate`), the welcome page or any card: they have no credits loaded.
- No new request: credits come from the detail answer already loaded; the follow list loads lazily only when the offer first appears.

## Capabilities

### New Capabilities
- `follow-nudge`: the offer to follow a highly rated title's makers from its detail page.

### Modified Capabilities
<!-- none -->

## Impact

- Frontend only: a `FollowNudge` component (mounted by `MovieDetails.tsx` and `TVShowDetails.tsx` after a qualifying save), a pure `nudgeCandidates()` helper in `src/utils/`, `FollowedPeopleContext.follow` gains an optional scope argument (sent in the follow `POST`, which `follow-role-scopes` adds).
- Depends on `follow-role-scopes` (scope on follow). No backend change beyond it.
- e2e: a detail-page test rates 9 and follows the director; the followed-people mock already exists in the base fixtures for pages that use it, but the detail page doesn't fetch it until the offer mounts, so the test adds that mock.

## Why

Each For You section is computed once per 12 hours and shows the same 12 titles until the next refresh, though most sections scan 20 to 80 candidates to pick them (ideas.md 142). Users who don't fancy today's 12 have no way to see more short of waiting, and a card that leaves the page (a dismissal from `dismiss-recommendations`) leaves a hole.

## What Changes

- Each stored For You and personalized section keeps up to 36 titles: the 12 it shows first, then a reserve of up to 24 it scanned but didn't show. No extra compute or TMDB call: the candidates are already fetched.
- A section with more than 12 titles offers **Show others**, which shows its next 12 (wrapping to the first 12 after the last), entirely on the page.
- Served sections never share a title: a reserve title that another section shows first, or that an earlier section's reserve holds, is dropped when served.
- When a card leaves a section (dismissed, or removed when served because it went on the watchlist), the next reserve title takes its place.
- Search and type filters on For You apply to the whole stored section, then show 12 at a time.

## Capabilities

### New Capabilities

### Modified Capabilities
- `recommendation-sections`: sections carry a reserve, can rotate, and stay disjoint when served; the reservation rule now covers what is reserved for showing versus held back.

## Impact

- Backend: `recommendations.py` (`filter_new` returns shown + reserve, cluster sections keep 36 scored, `_add_or_merge_section` merges heads and tails separately, `_serve_sections` de-duplicates reserves); stored row size about 3× (tens of KB); older rows with 12 items stay valid. Tests.
- Frontend: `SectionRow` shows a 12-item window with a Show others button (named for its section), window state per section key for the visit; filter counts read the filtered whole; Jest.
- e2e: For You mocks with more than 12 items in a section for one rotation test (TS).
- Apply after `dismiss-recommendations` (and so after `watchlist-in-recs`), whose serve-time filter and dismissal gap this builds on.

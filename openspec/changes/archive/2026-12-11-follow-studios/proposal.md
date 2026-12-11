## Why

People can be followed and their new work reaches the bell, but many users follow studios rather than people ("anything new from A24 or Ghibli"). With company pages in place (`company-keyword-pages`), the company page is the natural place to follow from (ideas.md F3, idea 49, moved in from B4; its backend half is B4 work).

## What Changes

- **Follow a studio** from its company page (Follow / Following button). Followed studios are a second followed type with their own model, limit (200 per user), API, backup file and cache. The person pipeline (`FollowedPerson`, `person:v4` keys, scopes) is not reused, because it is person-shaped.
- **News in the bell:** the notifications poll adds "From <studio>" items: the studio's movies and TV shows released from 32 days ago to 2 days ahead (the people summary's window), skipping watched and muted titles and titles already in the bell from a person. One TMDB discover call per media type per studio, cached 6 h in its own cache alias; at most 10 uncached studios per poll; fetched on the existing pool under the **same** poll deadline, so the notifications budget and its pin are unchanged. Fetches that finish late are kept for the next poll, like credits and show news.
- **Unread state** works like the rest of the bell: mark-seen records the studio items the poll shows (from the cache only).
- **Following page:** a "Studios" section listing followed studios with Unfollow, linking to each company page.
- **Data:** the backup gains `followed_studios.csv` (restored after `followed.csv`, through the comparison like every section), clearing the library removes followed studios, the Danger Zone text names them, cross-tab sync announces their writes.

## Capabilities

### New Capabilities

- `company-follows`: following studios and managing those follows.

### Modified Capabilities

- `notifications`: the bell includes new releases from followed studios, within the existing poll budget.
- `data-backup`: the backup carries followed studios.
- `library-reset`: clearing the library removes followed studios.

## Impact

- Backend: `FollowedCompany` model + migration (constraints and index in `Meta`), `library_limits` entry, `company_views.py` (list/create/delete/bulk), `company_news.py` (fetch, clean, cache, late results), `notifications_views.py` (items, mark-seen), `clear_library`, `settings.py` cache alias `company_news` (LocMem under DEBUG, `DatabaseCache` table `company_news_cache`; `createcachetable` and `doctor` pick it up from `CACHES`), `backend/conftest.py` (clear the alias and late results), tests.
- Frontend: `FollowedCompaniesProvider` (lazy, like followed people), company page Follow button, Following page section, notification item label, backup/diff/restore, clear-library reload, `crossTabSync` table + `CrossTabSync` map, `userApi` functions, DTO types.
- Depends on `company-keyword-pages` (the company page). Live TMDB check for the discover calls with date windows.

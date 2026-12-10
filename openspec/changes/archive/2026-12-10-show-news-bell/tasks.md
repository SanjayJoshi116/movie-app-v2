## 1. Backend: show facts

- [x] 1.1 `settings.py` `show_status` cache alias (dev LocMem own `LOCATION`, prod `DatabaseCache` `show_status_cache`); `backend/conftest.py` clears it
- [x] 1.2 `show_news.py`: key, cleaned `_fetch_show` (HTTP only, type checks), `cached_shows`, `fetch_shows(ids, deadline, max_fetch=20)` on `FOLLOWED_POOL`, late results, 404 cached as `{}`, failures not cached
- [x] 1.3 Tests: cleaning of malformed answers, 404 settles, failure retried, cap 20, deadline respected, late result cached next call, shared across users

## 2. Backend: poll and mark-seen

- [x] 2.1 `_fetch_followed_people_credits` accepts an absolute `deadline`; the poll computes one deadline for people then shows; `test_notifications` budget pin unchanged and still passing
- [x] 2.2 Tracked-show selection (500 most recent, minus watched); `_show_items` (episode + season rules); merge with releases, `kind` on every item, shared `MAX_ITEMS`
- [x] 2.3 Mark-seen records show keys from cache only
- [x] 2.4 Tests: episode item rules (ahead, level, 30-day window, watched), season item rules (e1 only, today or later), unread per episode, mark-seen records them, poll stays within budget with slow person and show fetches; `test_tmdb_live` shape check for `/tv/{id}` fields

## 3. Frontend

- [x] 3.1 Types: `NewReleaseNotification.kind/season/episode`; `test_e2e_mock_shapes` sync
- [x] 3.2 `NotificationBell`: episode and season item text (numbers only), `CardLink` to `/tv/<id>?season=<n>`
- [x] 3.3 `TVDetailPage` reads `?season` via `parseIntParam`; `EpisodeGuide` `initialSeason` honoured in its one-time pick when the show has it
- [x] 3.4 Jest: bell kinds render and link; guide opens on `?season`, ignores unknown or bad values, shield stays on

## 4. e2e and docs

- [x] 4.1 e2e mocks (TS + Python): items gain `kind: "release"`; TS e2e: a season item opens the TV page on that season — CI runs it
- [x] 4.2 CLAUDE.md (notifications: show news, shared deadline, `show_status` alias), ideas.md 136 (and 50, 201) status
- [x] 4.3 Run typecheck, lint, changed Jest files, backend pytest + ruff, live TMDB checks

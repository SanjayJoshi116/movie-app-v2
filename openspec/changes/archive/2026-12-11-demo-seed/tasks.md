## 1. Data

- [x] 1.1 Write a throwaway `verify_demo_data.py` that builds `backend/userdata/demo_library.json` from live TMDB (about 200 titles across movies/TV, languages and decades, with id, type, title, poster path, score, genre ids, language, year, runtime, top cast; about 10 people; 5 shows with season/episode counts); hand-check it, then delete the script

## 2. Command

- [x] 2.1 Extract `create_account`'s account creation (serializer, locked email check, password prompt / `--password-stdin`) into a helper both commands use
- [x] 2.2 Add `seed_demo.py`: refuse an existing username, create the account, build each collection's body from the data file with `random.Random(--seed)` and dates relative to today, call the bulk views through `APIRequestFactory` + `force_authenticate` in restore order, all in one transaction; raise on a non-2xx answer
- [x] 2.3 Upsert `TMDBMediaCache` rows for the seeded titles through `media_cache.store_details`, skipping fresh rows

## 3. Tests

- [x] 3.1 `test_seed_demo.py`: seeds every collection with plausible counts and two-year spread; no TMDB call (session request patched to fail); existing username refused and unchanged; weak password creates nothing; a failing bulk write rolls back the account; cache rows written so `backfill_entries` copies with no fetch; same seed gives the same titles
- [x] 3.2 `test_create_account` still passes after the helper extraction; `ruff check backend/`

## 4. Docs

- [x] 4.1 README (Testing: seed a demo account), CLAUDE.md Verification (use `seed_demo` instead of an empty throwaway account for pages that need data), `docs/ARCHITECTURE.md` (why bundled data and bulk views)

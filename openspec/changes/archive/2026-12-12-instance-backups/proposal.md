## Why

The in-app backup saves one user's library as CSV files. Nothing saves the instance: accounts, passwords, sessions, follows, every user's data and their profile photos live only in the `pgdata` and `media_data` volumes, and a lost disk or a bad migration loses all of it (idea 76, part 2, with 239).

## What Changes

- A `backup` service in `docker-compose.yml`, built on the same pinned PostgreSQL image, dumps the database (`pg_dump`, custom format) and archives the uploaded photos on an interval (default every 24 hours), keeping a set number of copies (default 7) in a `backups` volume, oldest removed first. A plain shell loop: no scheduler, no new image.
- A one-shot backup on demand, and a documented restore (stop the backend, restore the dump and the photos, start it), both as single commands in the README.
- A restore drill in CI on the compose stack: seed, back up, wipe the database volume, restore, and check the seeded account signs in with its library intact.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `container-deployment`: added: the stack backs up its database and uploads on a schedule, and a backup restores.
- `ci-pipeline`: added: CI restores a backup on the running stack.

## Impact

- `docker-compose.yml` (`backup` service, `backups` volume), `backup/backup.sh` and `backup/restore.sh` mounted read-only into it; `test_compose_config.py` (pinned image equal to the db's, only `.env.db` as its env file, media mounted read-only).
- `ci.yml` `docker` job: the drill after the stack check. Depends on `compose-stack-smoke`.
- The backups volume sits on the same disk as the data: the README says to copy it off the host (and how).

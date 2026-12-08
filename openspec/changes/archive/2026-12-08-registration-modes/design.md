## Context

See proposal.md for motivation. Checked in the code on 2026-12-07:

- `register` is `AllowAny` under `RegisterThrottle` (5/min per IP) and validates through `RegisterSerializer`, with the email re-checked under an advisory lock.
- There is no Django admin and no account-creating command; `createsuperuser` would set flags that mean nothing here.
- The frontend is built once into the image; `REACT_APP_*` values are fixed at build time.
- Settings read env vars at import; a new one must be in `backend/.env.example` (`test_app_config.py`), and enumerated values should fail closed like `_env_bool`.
- Both e2e suites answer an unmocked app API call with `501` and fail the test.

## Goals / Non-Goals

**Goals:** close registration with one env var and a restart; the UI tells the truth without a rebuild; the owner can still add accounts.

**Non-Goals:** invite codes, a single-user mode with no sign-in, an owner role or an in-app user manager, removing existing accounts when the mode changes.

## Decisions

1. **Run-time config endpoint, not a build flag.** `GET /api/auth/config/` returns the mode from settings. A build-time flag would need a new frontend image to change it, and the two could disagree. Alternative: probe `register` with an empty body and read `403`; rejected because it spends the register throttle and overloads an error.
2. **The config view is unauthenticated and unthrottled**, like `health`: it is a constant, it is asked on every sign-in page load, and the shared anon bucket (300/day per IP) would run dry behind one NAT. It reads nothing from the request and touches no database.
3. **`register` answers `403` first when closed**, before the serializer, so a closed server reveals nothing about taken usernames or emails. The throttle still runs. Message: "Registration is closed on this server."
4. **`REGISTRATION` is parsed strictly**: case-insensitive `open`/`closed`, blank means `open`, anything else raises `ImproperlyConfigured`. A typo must not silently leave the door open or shut.
5. **`create_account` reuses `RegisterSerializer` and the locked email check**, so the command can't create an account registration would refuse. Arguments: `username`, `--email`. The password is read from a prompt twice, or from standard input with `--password-stdin` for scripted use; never from an argument, which would land in shell history and process lists.
6. **Frontend reads the config once per page load** through `publicApi`, sharing one request between the two pages' mounts. Until it answers, and if it fails, the pages render as open: hiding the link on a failed read would lock people out of a working open server, while showing it on a closed one costs one refused submit with a clear message.
7. **The register page keeps its route when closed** and shows a notice inside `AuthStage`, so a bookmarked `/register` explains itself. A `403` from a submit (config read failed, or the mode changed) shows the server's message.

## Risks / Trade-offs

- [The config endpoint tells anyone the server's mode] → That is its purpose; the register endpoint reveals the same on one request.
- [An owner closes registration before creating their own account] → The command works in closed mode; the README's deploy steps say to create accounts with it.
- [Every signed-out page load adds one request] → It is a constant answer with no database work.

## Migration Plan

Default is `open`, so deploying changes nothing. To close: set `REGISTRATION=closed` in the backend env and restart the backend container. To reopen, unset it and restart.

## MODIFIED Requirements

### Requirement: CI builds the production images
CI SHALL build the backend and frontend production images on every run, and SHALL fail when either build fails. CI SHALL start the built frontend image and fail unless its web server sends the security headers, revalidates the entry page, returns 404 for a missing static asset, serves a hashed asset compressed with a long-lived cache, and sends `no-referrer` for the password-reset and TMDB-callback pages. CI SHALL also run the backend's deployment checks inside the built backend image, with debug mode off and placeholder production settings, and fail when they report an error or the code it ships can't load. CI SHALL then start the built images together as the compose stack (database, backend, web server) with generated placeholder secrets and debug mode off, and SHALL fail unless every service becomes healthy and, through the web server alone, an account can register, sign in, add a watchlist title and read it back, with the API's responses carrying the security headers and no compression.

#### Scenario: Broken Dockerfile
- **WHEN** a pull request changes a Dockerfile so the image no longer builds
- **THEN** the CI run fails at the image build step

#### Scenario: Web server configuration that won't load
- **WHEN** a pull request leaves `nginx.conf` with a directive nginx rejects
- **THEN** the CI run fails when it starts the frontend image

#### Scenario: Runtime code imports a file the image leaves out
- **WHEN** a pull request makes application code import a test or development-only module that the backend image excludes
- **THEN** the CI run fails at the backend image check

#### Scenario: Setting that fails only in production mode
- **WHEN** a pull request adds a setting that raises a configuration error only with debug mode off
- **THEN** the CI run fails at the backend image check

#### Scenario: Entrypoint step out of order
- **WHEN** a pull request makes the backend's entrypoint start the server before the cache table exists
- **THEN** the CI run fails at the stack check, naming the request that failed

#### Scenario: Proxy loses the API
- **WHEN** a pull request changes `nginx.conf` so `/api/` no longer reaches the backend
- **THEN** the CI run fails at the stack check

## ADDED Requirements

### Requirement: CI checks that the backend upgrades an existing database
CI SHALL build the backend image from the commit a change starts from (a pull request's base, or the previous commit for a push), run it on an empty database, and fill that database with a demo library. CI SHALL then start the new backend image on the same database and fail unless it migrates and becomes healthy, the stack check passes, and the demo account still signs in with its library's counts unchanged. When there is no previous commit to build, CI SHALL skip this check and say so in the job's log.

#### Scenario: Migration that fails on existing rows
- **WHEN** a pull request adds a migration that runs on an empty database but fails on rows the previous version wrote
- **THEN** the CI run fails at the upgrade check

#### Scenario: Migration that loses data
- **WHEN** a pull request adds a migration that deletes rows of an existing library
- **THEN** the CI run fails because the demo account's counts changed

#### Scenario: No schema change
- **WHEN** a pull request changes only frontend code
- **THEN** the upgrade check passes

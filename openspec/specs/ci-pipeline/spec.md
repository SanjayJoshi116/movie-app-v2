# ci-pipeline Specification

## Purpose

Defines what a green CI run guarantees for every push and pull request to
`main`: which checks run, and what makes each one fail, so a passing pipeline
means the code compiles, lints clean, has in-sync migrations, and passes every
test suite the project maintains.

## Requirements

### Requirement: CI fails on type errors in app and e2e code
CI SHALL typecheck the frontend application code and the TypeScript e2e specs,
and SHALL fail when either has a type error.

#### Scenario: Type error in a spec
- **WHEN** a pull request introduces a type error in `e2e/movies.spec.ts`
- **THEN** the CI run fails at the typecheck step

### Requirement: CI fails on any lint warning
CI SHALL run the project's ESLint configuration over the frontend source and the TypeScript e2e specs, and SHALL fail on any error or warning in either.

#### Scenario: Unused import
- **WHEN** a pull request leaves an unused import in a page component
- **THEN** the CI run fails at the lint step

#### Scenario: Lint problem in an e2e spec
- **WHEN** a pull request leaves an unused variable in `e2e/stats.spec.ts`
- **THEN** the CI run fails at the lint step

### Requirement: CI fails when models and migrations are out of sync
CI SHALL fail when the Django models contain a change that has no migration.

#### Scenario: Model field added without a migration
- **WHEN** a pull request adds a field to a model but no migration
- **THEN** the CI run fails at the migration check step

### Requirement: CI runs both end-to-end suites
CI SHALL run the Python Playwright suite and the TypeScript Playwright suite
(desktop and mobile projects) against the frontend with all API calls mocked.
CI SHALL fail when any test in either suite fails. A failed test SHALL NOT be re-run
into a pass. The suites SHALL NOT depend on a developer-machine path or tool to start.

#### Scenario: TypeScript e2e regression
- **WHEN** a pull request breaks the login form so a TypeScript e2e test fails
- **THEN** the CI run fails at the TypeScript e2e step

#### Scenario: Fresh runner
- **WHEN** CI starts the TypeScript e2e suite on a clean Linux runner
- **THEN** the frontend starts without any Windows path or port-killing tool

#### Scenario: Flaky test
- **WHEN** a TypeScript e2e test fails on its first attempt and would pass on a second
- **THEN** the CI run fails, and the failure's trace is kept for download

### Requirement: CI uses a supported Node.js release
Every CI job that installs Node.js SHALL use a Node.js release that is within
its upstream support window.

#### Scenario: Node version in CI
- **WHEN** any CI job sets up Node.js
- **THEN** it uses an active or maintenance LTS release, not an end-of-life one

### Requirement: CI build environment carries no unused secrets
The frontend build step SHALL NOT receive secrets the build does not read.

#### Scenario: TMDB key
- **WHEN** CI builds the frontend bundle
- **THEN** no TMDB API key is passed to that step

### Requirement: Lint tools are pinned
Every lint tool CI runs SHALL be installed at a pinned version, so a new upstream release can't fail CI on unchanged code.

#### Scenario: New linter release
- **WHEN** a new ruff version with extra rules is published
- **THEN** CI keeps using the pinned version until the pin is changed on purpose

### Requirement: CI builds the bundle that ships
CI's production build SHALL use the same build settings as the production image, including the setting that keeps the runtime chunk out of inline scripts for the content security policy.

#### Scenario: Inline script regression
- **WHEN** a change makes the production build emit an inline script
- **THEN** the CI build produces the same output the image would, so the CSP-breaking bundle is the one under test

### Requirement: The project declares its Node.js version
The repository SHALL declare the Node.js major version it is built and tested with, matching CI and the production image, so local setups and tooling pick the same release.

#### Scenario: Fresh checkout
- **WHEN** a developer runs a version manager or `npm install` in a fresh checkout
- **THEN** the declared version is Node.js 22, the same as CI and the frontend image

### Requirement: CI runs the frontend unit tests
CI SHALL run the frontend unit test suite and SHALL fail when any test fails or when the suite finds no tests at all.

#### Scenario: Test discovery broken
- **WHEN** a configuration change makes the unit test runner find zero test files
- **THEN** the CI run fails at the unit test step instead of passing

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

### Requirement: Every tool and action CI runs is pinned
Every tool CI installs or runs SHALL come from a pinned version recorded in the repository: npm tools through the lockfile, Python packages through a constraints file, third-party actions by commit SHA, service containers by exact version and content digest, and the Node.js and Python runtimes by exact version, equal to the versions the production images use. The Playwright version used by the Python e2e suite SHALL equal the one used by the TypeScript e2e suite, and CI SHALL fail when they differ. The backend test suite SHALL fail when a CI service image lacks a digest or a runtime version differs from its image's.

#### Scenario: New release of a helper tool
- **WHEN** a new version of the tool CI uses to wait for the dev server is published
- **THEN** CI keeps using the locked version

#### Scenario: Playwright versions drift
- **WHEN** a pull request bumps `@playwright/test` in `package.json` without bumping the Python `playwright` pin
- **THEN** CI fails, naming both versions

#### Scenario: A moved action tag
- **WHEN** an action's version tag is moved to a different commit upstream
- **THEN** CI still runs the commit it was pinned to

#### Scenario: Database image republished upstream
- **WHEN** a new Postgres 15 image is published under the same minor tag
- **THEN** CI's backend job keeps using the image it was pinned to

#### Scenario: Runtime drifts from the image
- **WHEN** a pull request bumps the Node.js version in `Dockerfile.frontend` but not in the workflow
- **THEN** the backend test suite fails, naming both versions

### Requirement: The workflow token is read-only
The CI workflow SHALL grant its `GITHUB_TOKEN` read access to repository contents only, unless a job declares a wider permission it needs.

#### Scenario: Default permissions
- **WHEN** a CI job runs
- **THEN** its token can read the repository and cannot write to it

### Requirement: A failed Python e2e run leaves its traces
When the Python e2e job fails, CI SHALL upload the Playwright traces of the failed tests as a run artifact, as the TypeScript e2e job does.

#### Scenario: One failing Python e2e test
- **WHEN** a Python e2e test fails in CI
- **THEN** the run has an artifact with that test's trace

### Requirement: Every CI job has a time cap
Every CI job SHALL declare a time limit a few minutes above its normal run time, so a hung step fails that job instead of holding a runner for hours.

#### Scenario: A test hangs
- **WHEN** a unit test in the frontend or backend job blocks forever
- **THEN** the job fails at its time limit, not after GitHub's six-hour default

### Requirement: Lint rejects known convention breaks
The lint step SHALL fail on each of these in the frontend source: a UTC day taken from `toISOString()` by slicing or substring to 10 characters; `navigate(-1)` outside the shared back helper; a direct `api.get` call in the TMDB client outside its shared-request function; a hex color string literal outside the constants, theme and color-rule modules, the Stats page and test files.

#### Scenario: UTC day slice
- **WHEN** a pull request adds `new Date().toISOString().slice(0, 10)` to a page component
- **THEN** the CI run fails at the lint step

#### Scenario: Bare history back
- **WHEN** a pull request adds `navigate(-1)` to a detail page
- **THEN** the CI run fails at the lint step

#### Scenario: Hex color in a component
- **WHEN** a pull request adds `color: "#ff0000"` to a component outside the allowed modules
- **THEN** the CI run fails at the lint step

#### Scenario: Allowed palette
- **WHEN** a color constant is added to `src/constants/ui.ts`
- **THEN** lint passes

### Requirement: Import parsers are checked with generated inputs
The frontend unit tests SHALL check the import parsers against generated inputs with a fixed seed, so a run is repeatable: any table of cells written by the CSV exporter SHALL read back unchanged; shortening text to a character limit SHALL never exceed the limit in code points nor create a lone surrogate; a normalized watched time SHALL be either absent or a real moment no earlier than 1900 and no more than 5 minutes ahead of the clock; an id parser SHALL accept exactly the digit strings from 1 to 2147483647.

#### Scenario: Round trip with awkward cells
- **WHEN** the generator produces cells containing commas, quotes, newlines, a leading `=`, `-` or `'`, and emoji
- **THEN** exporting then parsing returns the same cells

#### Scenario: Repeatable failure
- **WHEN** a property fails in CI
- **THEN** running the same test locally reproduces the same counterexample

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

### Requirement: CI runs weekly without a push
CI SHALL run the whole workflow on the main branch once a week on a schedule, and SHALL be startable by hand. A scheduled run SHALL fail the same way a push run would.

#### Scenario: Runner image moves
- **WHEN** a pinned runner image or a base image registry stops serving what the workflow needs, in a week with no commits
- **THEN** the next scheduled run fails and shows which job broke

#### Scenario: Manual start
- **WHEN** the owner starts the workflow by hand on `main`
- **THEN** every job runs, the live TMDB checks included

### Requirement: Documentation-only changes don't run CI
A push or pull request that changes only Markdown files, files under `docs/` or files under `openspec/` SHALL NOT start CI. A change that touches any other file SHALL run every job as before. No test SHALL read a file in those paths.

#### Scenario: Changelog edit
- **WHEN** a push to `main` changes only `CHANGELOG.md` and `ideas.md`
- **THEN** no CI run starts

#### Scenario: Docs plus code
- **WHEN** a pull request changes `README.md` and `src/App.tsx`
- **THEN** every CI job runs

### Requirement: CI restores a backup on the running stack
On the compose stack it starts, CI SHALL seed an account's library, take a backup with the backup service, empty the database, restore that backup, and fail unless the backend becomes healthy again and the account signs in with the same library counts.

#### Scenario: Backup format breaks
- **WHEN** a pull request changes the backup script so its dump can't be restored
- **THEN** the CI run fails at the restore drill

#### Scenario: Restore works
- **WHEN** the drill restores the backup it just took
- **THEN** the seeded account's counts match and the step passes

### Requirement: CI checks pages and dialogs for accessibility violations
CI SHALL run an automated accessibility rule check on every routed page, over mocked data, in both themes at desktop width and in one theme at phone width. It SHALL also run the check on the rating, mark-as-watched, add-to-list and import dialogs. A violation that isn't listed in the recorded baseline SHALL fail CI. Each baseline entry SHALL name the page, the rule and a reason. An entry that no longer occurs SHALL also fail CI, so it gets removed. The checker SHALL be pinned to an exact version. The check SHALL NOT make any API request beyond the mocks the e2e suite already allows.

#### Scenario: New unlabeled control
- **WHEN** a change adds a form field with no accessible name to a page
- **THEN** the accessibility check fails in CI and names the page, the rule and the element

#### Scenario: Baseline entry fixed
- **WHEN** a recorded violation stops occurring
- **THEN** the check fails until the entry is removed from the baseline

#### Scenario: Dialog without a name
- **WHEN** a change renders one of the checked dialogs without an accessible name
- **THEN** its unit test fails

### Requirement: Pinned versions are offered for update weekly
The repository SHALL configure automated update pull requests, checked weekly, for every place a version is pinned: workflow actions, Dockerfile and compose base images, npm packages, and the backend's and the Python e2e suite's pip packages. Minor and patch updates of one ecosystem SHALL arrive together in one pull request. Updates the project cannot take (a Node major other than 22, a major of a package held back by the frontend's test runner) SHALL NOT be offered. No update SHALL merge without the owner. An update that needs its paired pin moved too SHALL fail CI through the existing pin checks rather than pass with the pair out of step. The owner MAY pause update pull requests by setting every entry's open pull request limit to zero, keeping the configuration so updates can resume one ecosystem at a time; while paused, no update pull request SHALL be opened.

#### Scenario: Action release
- **WHEN** a pinned action publishes a new patch release
- **THEN** a weekly pull request updates its SHA and version comment together

#### Scenario: Node major
- **WHEN** a Node 24 base image is published
- **THEN** no pull request offers it

#### Scenario: Playwright bump alone
- **WHEN** an update pull request bumps `@playwright/test` but not the pip `playwright` pin
- **THEN** CI fails at the dependency-version check, naming the pin to move with it

#### Scenario: Updates paused
- **WHEN** every entry's open pull request limit is zero
- **THEN** no update pull request is opened, and the configuration still lists every pin location

### Requirement: CI fails when the shipped bundle outgrows its budget
CI SHALL measure the compressed size of the production bundle it builds, both the entry chunk alone and all scripts and stylesheets together, and SHALL fail when either exceeds its budget. The budgets SHALL be kept in a file in the repository. Every run SHALL report both sizes next to their budgets, passing or not.

#### Scenario: Library pulled into the entry chunk
- **WHEN** a pull request imports a large library from a component every page loads
- **THEN** CI fails at the bundle check, showing the entry chunk's size and its budget

#### Scenario: Within budget
- **WHEN** a pull request leaves both sizes under their budgets
- **THEN** the check passes and the run's summary shows both sizes and budgets

#### Scenario: Deliberate growth
- **WHEN** a pull request raises a budget in the budget file together with the code that needs it
- **THEN** the check passes against the new budget

### Requirement: CI scans for known vulnerabilities
CI SHALL check the backend's pinned Python packages, the frontend's runtime packages and both built images against public vulnerability databases on every run, with each scanner pinned to an exact version. Every finding SHALL be listed in the run's summary. A finding of high or critical severity SHALL fail CI unless an allowlist file in the repository names it with a reason and a review date that hasn't passed. An allowlist entry whose review date has passed SHALL fail CI. Packages used only to build or test the frontend SHALL NOT count as runtime packages.

#### Scenario: New critical advisory
- **WHEN** an advisory rated critical is published for a pinned backend package
- **THEN** the next CI run fails, naming the package, the advisory and the fixed version if there is one

#### Scenario: Accepted finding
- **WHEN** a high finding is listed in the allowlist with a reason and a future review date
- **THEN** the run lists it in the summary as accepted and passes

#### Scenario: Review date passes
- **WHEN** an allowlist entry's review date is in the past
- **THEN** the run fails and names the entry to review

#### Scenario: Build tool advisory
- **WHEN** an advisory affects only a package the frontend uses to build, not one the browser bundle contains
- **THEN** the runtime check does not count it

### Requirement: CI compares key pages with their stored screenshots
CI SHALL render a fixed set of key pages over mocked data, in both themes and at phone, tablet and desktop widths, and SHALL fail when a page differs from its stored screenshot beyond a small tolerance, keeping the expected, actual and difference images for download. Screenshots SHALL NOT depend on the network, the time of day, animation or the machine's fonts: remote images and fonts are answered locally, motion is reduced and the clock is fixed. Stored screenshots SHALL be made only on CI's runner image, and the owner SHALL be able to regenerate them with a manual run that offers the new images for download without committing them.

#### Scenario: CSS regression
- **WHEN** a pull request removes the gap between poster cards
- **THEN** CI fails at the screenshot check for the grid pages, with the difference image kept

#### Scenario: Theme rule missing its sibling
- **WHEN** a pull request adds a dark-theme rule without its light counterpart and the light page changes
- **THEN** the light-theme screenshot of that page fails

#### Scenario: Intended change
- **WHEN** the owner changes a page's look on purpose
- **THEN** a manual run regenerates the baselines and offers them for download, and committing them makes the check pass

#### Scenario: Developer machine
- **WHEN** a developer runs the TypeScript e2e suite on Windows
- **THEN** the screenshot spec is skipped with a reason, not failed

### Requirement: The IMDb parser is checked with generated inputs
The frontend unit tests SHALL check the IMDb export parser against generated inputs with a fixed seed: whatever the cells hold, a row SHALL either be left out with a reason or give a valid IMDb id, a score from 1 to 10 or none, and a real day or none, and the rows kept and left out SHALL add up to the rows in the file.

#### Scenario: Garbage in one column
- **WHEN** the generator fills the rating and date columns with arbitrary text
- **THEN** the parser raises nothing, and every row it keeps has only values the server accepts

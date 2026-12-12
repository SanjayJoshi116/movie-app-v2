"""container-deployment static checks on docker-compose.yml, the Dockerfiles and
backend/.dockerignore.

Docker isn't on the dev machine; CI's docker job builds the real stack. The
compose file is read as text (no YAML parser in the backend deps), scoped to
the `db:` service block, the same way test_nginx_conf reads nginx.conf.
"""
import re
from fnmatch import fnmatch
from pathlib import Path

from django.test import SimpleTestCase

REPO = Path(__file__).resolve().parents[3]


def _block(text, name):
    """The lines of one compose service or ci.yml job: the two-space-indented
    key `name:` up to the next one."""
    m = re.search(rf"^  {name}:\n((?:(?:    .*)?\n)*)", text, re.M)
    assert m, f"block {name} not found"
    return m.group(1)


def _strip_comments(text):
    return "\n".join(line.split("#", 1)[0].rstrip() for line in text.splitlines()) + "\n"


class DatabaseServiceSecretsTests(SimpleTestCase):
    def setUp(self):
        compose = _strip_comments((REPO / "docker-compose.yml").read_text(encoding="utf-8"))
        self.db = _block(compose, "db")

    def test_reads_only_its_own_env_file(self):
        self.assertEqual(re.findall(r"\.env[\w.]*", self.db), [".env.db"])
        self.assertRegex(self.db, r"(?m)^    env_file: \.env\.db$")

    def test_environment_names_only_postgres_settings(self):
        env = re.search(r"^    environment:\n((?:      .*\n)+)", self.db, re.M)
        self.assertIsNotNone(env)
        keys = re.findall(r"^      (\w+):", env.group(1), re.M)
        self.assertTrue(keys)
        for key in keys:
            with self.subTest(key=key):
                self.assertTrue(key.startswith("POSTGRES_"), key)


class BackendHealthcheckTests(SimpleTestCase):
    def test_start_period_covers_a_long_migration(self):
        compose = _strip_comments((REPO / "docker-compose.yml").read_text(encoding="utf-8"))
        backend = _block(compose, "backend")
        seconds = int(re.search(r"^      start_period: (\d+)s$", backend, re.M).group(1))
        self.assertGreaterEqual(seconds, 300)


class BackendWorkersTests(SimpleTestCase):
    def test_passes_web_workers_with_default_three(self):
        compose = _strip_comments((REPO / "docker-compose.yml").read_text(encoding="utf-8"))
        backend = _block(compose, "backend")
        self.assertRegex(backend, r'(?m)^      WEB_WORKERS: "\$\{WEB_WORKERS:-3\}"$')


class BackendDockerignoreTests(SimpleTestCase):
    """fnmatch approximates Docker's matcher; the names here avoid its edge cases."""

    def setUp(self):
        lines = (REPO / "backend" / ".dockerignore").read_text(encoding="utf-8").splitlines()
        self.rules = [line.strip() for line in lines if line.strip() and not line.startswith("#")]

    def _excluded(self, name):
        excluded = False
        for rule in self.rules:  # last match wins, `!` re-includes
            negate = rule.startswith("!")
            if fnmatch(name, rule.lstrip("!")):
                excluded = not negate
        return excluded

    def test_stray_env_copies_are_excluded(self):
        for name in (".env", ".env.local", ".env.docker", ".env.docker.bak", "x.env.bak"):
            with self.subTest(name=name):
                self.assertTrue(self._excluded(name))

    def test_committed_examples_are_kept(self):
        for name in (".env.example", ".env.db.example"):
            with self.subTest(name=name):
                self.assertFalse(self._excluded(name))


    def test_tests_and_dev_files_are_excluded(self):
        for name in ("userdata/tests/", "conftest.py", "pytest.ini", "pytest_dev_env.py",
                     "requirements-test.txt", "start.py"):
            with self.subTest(name=name):
                self.assertTrue(self._excluded(name))

    def test_runtime_files_are_kept(self):
        for name in ("manage.py", "docker-entrypoint.sh", "requirements.txt", "constraints.txt"):
            with self.subTest(name=name):
                self.assertFalse(self._excluded(name))


# An image named by exact version and digest.
PINNED_IMAGE = r"^[\w./-]+:\d[\w.-]*@sha256:[0-9a-f]{64}$"
# A third-party action pinned to a commit SHA.
PINNED_ACTION = r"^[\w.-]+/[\w.-]+@[0-9a-f]{40}$"
# ci.yml with comments stripped, read once for every CI test below.
CI = _strip_comments((REPO / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8"))


class PinnedBaseImageTests(SimpleTestCase):
    """Every base image is named by exact version and digest."""

    def test_every_from_and_image_has_a_digest(self):
        refs = []
        for path in ("Dockerfile.frontend", "backend/Dockerfile"):
            refs += re.findall(r"^FROM\s+(\S+)", (REPO / path).read_text(encoding="utf-8"), re.M)
        refs += re.findall(r"^\s+image:\s+(\S+)", (REPO / "docker-compose.yml").read_text(encoding="utf-8"), re.M)
        self.assertGreaterEqual(len(refs), 5)
        for ref in refs:
            with self.subTest(image=ref):
                self.assertRegex(ref, PINNED_IMAGE)


class CiPinnedLikeTheImagesTests(SimpleTestCase):
    """ci-pipeline: CI's service images are pinned, and its runtimes are the
    versions the production images use."""

    def setUp(self):
        self.ci = CI

    def _image_version(self, dockerfile, name):
        text = (REPO / dockerfile).read_text(encoding="utf-8")
        return re.search(rf"^FROM\s+{name}:(\d+\.\d+\.\d+)", text, re.M).group(1)

    def test_every_service_image_has_a_digest(self):
        refs = re.findall(r"^\s+image:\s+(\S+)", self.ci, re.M)
        self.assertGreaterEqual(len(refs), 1)
        for ref in refs:
            with self.subTest(image=ref):
                self.assertRegex(ref, PINNED_IMAGE)

    def test_postgres_service_is_compose_db_image(self):
        compose = _strip_comments((REPO / "docker-compose.yml").read_text(encoding="utf-8"))
        db_image = re.search(r"(?m)^\s+image:\s+(\S+)", _block(compose, "db")).group(1)
        ci_images = re.findall(r"(?m)^\s+image:\s+(postgres\S+)", self.ci)
        self.assertTrue(ci_images)
        self.assertEqual(set(ci_images), {db_image})

    def test_runtimes_match_the_images(self):
        for key, dockerfile, name in (
            ("node-version", "Dockerfile.frontend", "node"),
            ("python-version", "backend/Dockerfile", "python"),
        ):
            expected = self._image_version(dockerfile, name)
            found = re.findall(rf"^\s+{key}:\s+\"?([^\"\s]+)\"?$", self.ci, re.M)
            self.assertTrue(found, key)
            for version in found:
                with self.subTest(key=key, version=version):
                    self.assertEqual(version, expected, f"ci.yml {key} {version} != {dockerfile} {expected}")


class FrontendImageNpmConfigTests(SimpleTestCase):
    """container-deployment: the image installs with the repository's .npmrc."""

    def test_image_copies_npmrc_and_restates_no_option(self):
        dockerfile = _strip_comments((REPO / "Dockerfile.frontend").read_text(encoding="utf-8"))
        self.assertRegex(dockerfile, r"(?m)^COPY\s+[^\n]*\.npmrc[^\n]*\./$")
        self.assertRegex(dockerfile, r"(?m)^RUN npm ci$")
        self.assertNotIn("--legacy-peer-deps", dockerfile)
        ignored = (REPO / ".dockerignore").read_text(encoding="utf-8").splitlines()
        self.assertNotIn(".npmrc", [line.strip() for line in ignored])

    def test_image_builds_with_the_repository_lint_config(self):
        # Without .eslintrc.js CRA lints with its bare base config (no
        # react-hooks plugin), and every exhaustive-deps disable comment fails
        # the build as an unknown rule.
        dockerfile = _strip_comments((REPO / "Dockerfile.frontend").read_text(encoding="utf-8"))
        self.assertRegex(dockerfile, r"(?m)^COPY\s+[^\n]*\.eslintrc\.js[^\n]*\./$")
        ignored = (REPO / ".dockerignore").read_text(encoding="utf-8").splitlines()
        self.assertNotIn(".eslintrc.js", [line.strip() for line in ignored])

    def test_image_build_names_the_app_version(self):
        # crash-screen-actions: the crash report names the version, read from
        # package.json at build time (CRA bundles only REACT_APP_* values).
        dockerfile = _strip_comments((REPO / "Dockerfile.frontend").read_text(encoding="utf-8"))
        self.assertRegex(
            dockerfile,
            r"""(?m)^RUN REACT_APP_VERSION="\$\(node -p "require\('\./package\.json'\)\.version"\)" npm run build$""",
        )


class CiStackOverrideTests(SimpleTestCase):
    """compose-stack-smoke: CI runs the real docker-compose.yml with a small
    override that swaps in the images the docker job built, and nothing else
    of its own."""

    CI_TAGS = {"cinedb-backend:ci", "cinedb-frontend:ci", "${CINEDB_BACKEND_IMAGE:-cinedb-backend:ci}"}

    def setUp(self):
        self.override = _strip_comments((REPO / ".github" / "ci" / "compose.ci.yml").read_text(encoding="utf-8"))
        self.compose = _strip_comments((REPO / "docker-compose.yml").read_text(encoding="utf-8"))
        self.ci = CI

    @staticmethod
    def _services(text):
        block = re.search(r"^services:\n((?:(?: .*)?\n)*)", text, re.M).group(1)
        return set(re.findall(r"^  ([\w-]+):", block, re.M))

    def test_names_only_compose_services(self):
        overridden = self._services(self.override)
        self.assertEqual(overridden, {"backend", "frontend"})
        self.assertLessEqual(overridden, self._services(self.compose))

    def test_adds_only_the_ci_image_tags(self):
        images = re.findall(r"^\s+image:\s+(\S+)", self.override, re.M)
        self.assertEqual(len(images), 2)
        for image in images:
            with self.subTest(image=image):
                self.assertIn(image, self.CI_TAGS)

    def test_builds_nothing_and_keeps_compose_pins(self):
        # No build, volume, port or top-level key of its own: compose's db
        # image, volumes and healthchecks are what runs.
        for key in ("build:", "volumes:", "ports:", "healthcheck:", "env_file:"):
            with self.subTest(key=key):
                self.assertNotIn(key, self.override)
        self.assertEqual(re.findall(r"^(\w[\w-]*):", self.override, re.M), ["services"])

    def test_docker_job_runs_the_stack_with_no_build(self):
        job = _block(self.ci, "docker")
        self.assertRegex(job, r"(?m)^    timeout-minutes: \d+$")
        self.assertRegex(job, r"(?m)^      COMPOSE_FILE: docker-compose\.yml:\.github/ci/compose\.ci\.yml$")
        self.assertIn("up -d --no-build --wait", job)
        self.assertIn("smoke-stack.sh check", job)
        self.assertIn("seed_demo", job)
        self.assertNotRegex(job, r"docker compose[^\n]* build")


class CiScheduleAndLiveTmdbTests(SimpleTestCase):
    """ci-schedule-and-skips: a weekly run, docs-only pushes skipped, and the
    TMDB key readable only by the live job, which never runs on a push or PR."""

    def setUp(self):
        self.ci = CI
        self.live = _block(self.ci, "live-tmdb")

    def test_weekly_schedule_and_manual_start(self):
        self.assertRegex(self.ci, r'(?m)^  schedule:\n    - cron: "17 6 \* \* 1"$')
        self.assertRegex(self.ci, r"(?m)^  workflow_dispatch:")

    def test_docs_only_changes_are_skipped_on_push_and_pr(self):
        ignore = 'paths-ignore: ["**/*.md", "docs/**", "openspec/**"]'
        self.assertEqual(self.ci.count(ignore), 2)

    def test_key_secret_only_in_the_live_job(self):
        # Workflow expressions only (`${{ secrets.X }}`); Python's `secrets`
        # module in run steps is not a repository secret.
        secrets_used = re.findall(r"\$\{\{\s*secrets\.(\w+)", self.ci)
        self.assertEqual(set(secrets_used), {"TMDB_API_KEY"})
        self.assertEqual(len(re.findall(r"secrets\.TMDB_API_KEY", self.live)), len(secrets_used))
        self.assertIn("TMDB_API_KEY: ${{ secrets.TMDB_API_KEY }}", self.live)

    def test_live_job_runs_only_on_schedule_or_by_hand(self):
        cond = re.search(r"(?m)^    if: (.+)$", self.live).group(1)
        events = set(re.findall(r"github\.event_name == '([\w-]+)'", cond))
        self.assertEqual(events, {"schedule", "workflow_dispatch"})
        self.assertNotIn("!=", cond)
        self.assertIn("RUN_LIVE_TMDB", self.live)
        self.assertIn("-m live_tmdb", self.live)

    def test_live_job_is_capped_pinned_and_passes_without_the_key(self):
        self.assertRegex(self.live, r"(?m)^    timeout-minutes: \d+$")
        for ref in re.findall(r"uses:\s+(\S+)", self.live):
            with self.subTest(action=ref):
                self.assertRegex(ref, PINNED_ACTION)
        self.assertIn("::notice::", self.live)


class VulnerabilityScanTests(SimpleTestCase):
    """vulnerability-scans: pinned scanners, react-scripts kept off the runtime
    list, and the image build still installing it."""

    def setUp(self):
        self.ci = CI

    def test_trivy_runs_from_an_image_pinned_by_digest(self):
        refs = re.findall(r"(aquasec/trivy\S*)", self.ci)
        self.assertGreaterEqual(len(refs), 1)
        for ref in refs:
            with self.subTest(image=ref):
                self.assertRegex(ref, PINNED_IMAGE)

    def test_trivy_scans_saved_archives_without_the_docker_socket(self):
        self.assertNotIn("docker.sock", self.ci)
        self.assertIn("docker save", self.ci)
        self.assertRegex(self.ci, r"--input \S+\.tar")

    def test_pip_audit_is_pinned_exactly(self):
        lines = [
            line.strip() for line in (REPO / "backend" / "requirements-audit.txt").read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.startswith("#")
        ]
        self.assertEqual(len(lines), 1)
        self.assertRegex(lines[0], r"^pip-audit==\d+\.\d+\.\d+$")

    def test_security_job_is_capped_and_gated(self):
        job = _block(self.ci, "security")
        self.assertRegex(job, r"(?m)^    timeout-minutes: \d+$")
        self.assertIn("pip-audit -r backend/constraints.txt --no-deps", job)
        self.assertIn("npm audit --omit=dev --json", job)
        self.assertIn("vuln_gate.py", job)
        for ref in re.findall(r"uses:\s+(\S+)", job):
            with self.subTest(action=ref):
                self.assertRegex(ref, PINNED_ACTION)

    def test_react_scripts_is_a_dev_dependency(self):
        import json

        pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
        self.assertNotIn("react-scripts", pkg["dependencies"])
        self.assertIn("react-scripts", pkg["devDependencies"])

    def test_image_build_installs_dev_dependencies(self):
        # react-scripts builds the bundle, so the image's install must keep
        # dev dependencies (no --omit=dev / --production).
        dockerfile = _strip_comments((REPO / "Dockerfile.frontend").read_text(encoding="utf-8"))
        installs = re.findall(r"(?m)^RUN npm (?:ci|install)\b.*$", dockerfile)
        self.assertTrue(installs)
        for line in installs:
            with self.subTest(line=line):
                self.assertNotRegex(line, r"--omit[= ]dev|--production|--only[= ]prod")

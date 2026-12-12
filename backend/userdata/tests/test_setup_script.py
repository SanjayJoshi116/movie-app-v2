"""deploy-setup-kit: scripts/setup.py writes settings the backend accepts with
DEBUG off, refuses to overwrite, and prints no generated secret."""
import json
import subprocess
import sys
from pathlib import Path
from unittest import TestCase

from userdata.tests.test_settings_fail_closed import PROBE, _import_settings

REPO = Path(__file__).resolve().parents[3]
SCRIPT = REPO / "scripts" / "setup.py"
ANSWERS = {
    "host": "cinedb.example.com",
    "tls": True,
    "tmdb_api_key": "test-only-tmdb-key",
    "mail": {"backend": "smtp", "host": "smtp.example.com", "port": "587", "user": "mailer", "password": "mail-pass-1"},
    "registration": "closed",
}


def _run(root, answers=ANSWERS):
    answers_file = Path(root) / "answers.json"
    answers_file.write_text(json.dumps(answers), encoding="utf-8")
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--non-interactive", "--answers", str(answers_file), "--root", str(root)],
        capture_output=True, text=True, timeout=60,
    )


def _env_file(path):
    """Read as Compose does for these files: a single-quoted value is literal."""
    values = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            key, _, value = line.partition("=")
            if len(value) >= 2 and value[0] == value[-1] == "'":
                value = value[1:-1]
            values[key] = value
    return values


class SetupScriptTests(TestCase):
    def setUp(self):
        import tempfile

        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def test_written_settings_pass_the_production_checks_and_stay_off_screen(self):
        res = _run(self.root)
        self.assertEqual(res.returncode, 0, res.stderr)
        env = _env_file(self.root / ".env.docker")
        self.assertEqual(env["DEBUG"], "False")
        self.assertEqual(env["ALLOWED_HOSTS"], "cinedb.example.com,localhost")
        self.assertEqual(env["FRONTEND_URL"], "https://cinedb.example.com")
        self.assertEqual(env["REGISTRATION"], "closed")
        self.assertNotIn("POSTGRES_PASSWORD", env)
        self.assertEqual(set(_env_file(self.root / ".env.db")), {"POSTGRES_PASSWORD"})
        self.assertEqual(_env_file(self.root / ".env"), {"SITE_HOST": "cinedb.example.com"})
        # Nothing generated or given secretly reaches the screen.
        secrets = [env["SECRET_KEY"], env["TMDB_SESSION_KEYS"], env["TMDB_API_KEY"], env["EMAIL_HOST_PASSWORD"],
                   _env_file(self.root / ".env.db")["POSTGRES_PASSWORD"]]
        for value in secrets:
            self.assertNotIn(value, res.stdout + res.stderr)
        # The real settings, DEBUG off, with exactly what the script wrote.
        probe = _import_settings(PROBE, **env)
        self.assertEqual(probe.returncode, 0, probe.stderr)
        self.assertEqual(probe.stdout.strip(), "False ['cinedb.example.com', 'localhost']")

    def test_console_mail_without_tls(self):
        res = _run(self.root, {**ANSWERS, "tls": False, "mail": {"backend": "console"}})
        self.assertEqual(res.returncode, 0, res.stderr)
        env = _env_file(self.root / ".env.docker")
        self.assertEqual(env["FRONTEND_URL"], "http://cinedb.example.com")
        self.assertEqual(env["EMAIL_BACKEND"], "django.core.mail.backends.console.EmailBackend")
        self.assertEqual(_import_settings(PROBE, **env).returncode, 0)

    def test_typed_values_are_quoted_so_compose_reads_them_literally(self):
        mail = {**ANSWERS["mail"], "password": "pa$word #1"}
        res = _run(self.root, {**ANSWERS, "mail": mail})
        self.assertEqual(res.returncode, 0, res.stderr)
        lines = (self.root / ".env.docker").read_text(encoding="utf-8").splitlines()
        self.assertIn("EMAIL_HOST_PASSWORD='pa$word #1'", lines)
        self.assertIn("TMDB_API_KEY='test-only-tmdb-key'", lines)

    def test_a_second_run_changes_nothing(self):
        self.assertEqual(_run(self.root).returncode, 0)
        before = (self.root / ".env.docker").read_bytes()
        res = _run(self.root)
        self.assertEqual(res.returncode, 1)
        self.assertIn(".env.docker already exists", res.stderr)
        self.assertEqual((self.root / ".env.docker").read_bytes(), before)

    def test_bad_answers_write_nothing(self):
        bad_answers = (
            {**ANSWERS, "host": "localhost"}, {**ANSWERS, "tmdb_api_key": ""}, {**ANSWERS, "registration": "maybe"},
            {**ANSWERS, "mail": {**ANSWERS["mail"], "password": "it's"}},
        )
        for bad in bad_answers:
            with self.subTest(answers=bad):
                res = _run(self.root, bad)
                self.assertEqual(res.returncode, 1)
                self.assertFalse((self.root / ".env.docker").exists())
                self.assertFalse((self.root / ".env.db").exists())

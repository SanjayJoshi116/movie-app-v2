"""server-doctor: `manage.py doctor` checks TMDB, mail, stored sessions, cache
tables and migrations, prints one redacted line each, changes nothing, and
exits 1 when any check failed."""
import base64
import json
import smtplib
import threading
from contextlib import ExitStack
from io import StringIO
from unittest.mock import patch

import requests
from cryptography.fernet import Fernet
from django.contrib.auth.models import User
from django.core.management import call_command
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from userdata import tmdb_client
from userdata.models import TMDBProfile

API_KEY = "doctor-test-api-key-0123456789"
SESSION = "0123456789abcdef0123456789abcdef01234567"
SMTP = "django.core.mail.backends.smtp.EmailBackend"
SMTP_CLASS = "django.core.mail.backends.smtp.smtplib.SMTP"


def tmdb_response(status, body):
    r = requests.Response()
    r.status_code = status
    r._content = json.dumps(body).encode()
    r.url = f"https://api.tmdb.org/3/configuration?api_key={API_KEY}"
    return r


def tmdb_ok(*args, **kwargs):
    return tmdb_response(200, {"images": {}})


@override_settings(TMDB_API_KEY=API_KEY, EMAIL_BACKEND=SMTP)
class DoctorTests(TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.tmdb = self.stack.enter_context(patch.object(tmdb_client._session, "request", side_effect=tmdb_ok))
        self.smtp = self.stack.enter_context(patch(SMTP_CLASS))

    def run_doctor(self):
        """(exit status, stdout + stderr)."""
        out, err = StringIO(), StringIO()
        try:
            call_command("doctor", stdout=out, stderr=err)
            status = 0
        except SystemExit as exc:
            status = exc.code
        return status, out.getvalue() + err.getvalue()

    def test_everything_works(self):
        status, output = self.run_doctor()
        self.assertEqual(status, 0, output)
        self.assertEqual(output.count("[ok]"), 5, output)
        self.assertIn("no database caches configured", output)
        self.smtp.return_value.sendmail.assert_not_called()
        self.smtp.return_value.quit.assert_called_once()

    def test_refused_key(self):
        self.tmdb.side_effect = lambda *a, **k: tmdb_response(
            401, {"status_code": tmdb_client.TMDB_INVALID_API_KEY, "status_message": "Invalid API key"}
        )
        status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("key was refused", output)
        self.assertEqual(output.count("[ok]"), 4, output)
        self.assertNotIn(API_KEY, output)

    def test_unreachable_tmdb_names_the_type_only(self):
        self.tmdb.side_effect = requests.ConnectionError(
            f"HTTPSConnectionPool: Max retries exceeded with url: /3/configuration?api_key={API_KEY}"
        )
        status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("ConnectionError", output)
        self.assertNotIn(API_KEY, output)
        self.assertNotIn("Max retries", output)
        self.assertEqual(output.count("[ok]"), 4, output)

    def test_tmdb_deadline(self):
        def late(*args, **kwargs):
            raise tmdb_client.TMDBDeadlineExceeded("late")

        with patch.object(tmdb_client, "call_with_deadline", side_effect=late) as call:
            status, output = self.run_doctor()
        self.assertEqual(call.call_args.args[1], tmdb_client.TMDB_CALL_DEADLINE)
        self.assertEqual(status, 1)
        self.assertIn("TMDBDeadlineExceeded", output)
        self.assertEqual(output.count("[ok]"), 4, output)

    def test_tmdb_call_runs_on_a_daemon_thread(self):
        """An abandoned call must not hold the process open after the report:
        the shared deadline pool's workers are joined at interpreter exit."""
        seen = []

        def record(*args, **kwargs):
            seen.append(threading.current_thread().daemon)
            return tmdb_ok()

        self.tmdb.side_effect = record
        status, output = self.run_doctor()
        self.assertEqual(status, 0, output)
        self.assertEqual(seen, [True])

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend")
    def test_console_mail_warns_without_failing(self):
        status, output = self.run_doctor()
        self.assertEqual(status, 0, output)
        self.assertIn("[warn]", output)
        self.assertIn("console", output)
        self.smtp.assert_not_called()

    @override_settings(EMAIL_HOST_USER="mailer", EMAIL_HOST_PASSWORD="smtp-secret-pw")
    def test_refused_mail_login(self):
        self.smtp.return_value.login.side_effect = smtplib.SMTPAuthenticationError(535, b"smtp-secret-pw rejected")
        status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("Mail: check failed (SMTPAuthenticationError)", output)
        self.assertNotIn("smtp-secret-pw", output)
        self.smtp.return_value.sendmail.assert_not_called()

    def test_unreadable_sessions_are_counted(self):
        lost = Fernet(base64.urlsafe_b64encode(b"x" * 32))
        TMDBProfile.objects.create(user=User.objects.create_user(username="kept"), session_id=SESSION)
        raws = []
        for i in range(3):
            user = User.objects.create_user(username=f"lost{i}")
            TMDBProfile.objects.create(user=user)
            raw = lost.encrypt(SESSION.encode()).decode()
            raws.append(raw)
            with connection.cursor() as cursor:
                cursor.execute("UPDATE userdata_tmdbprofile SET session_id = %s WHERE user_id = %s", [raw, user.id])
        with self.assertLogs("userdata.secret_fields", "WARNING"):
            status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("1 readable, 3 unreadable", output)
        self.assertIn("rotate_tmdb_sessions", output)
        self.assertNotIn(SESSION, output)
        for raw in raws:
            self.assertNotIn(raw, output)

    def test_missing_cache_table(self):
        caches = {
            "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
            "tmdb": {"BACKEND": "django.core.cache.backends.db.DatabaseCache", "LOCATION": "doctor_missing_cache"},
        }
        with override_settings(CACHES=caches):
            status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("missing doctor_missing_cache", output)
        self.assertIn("createcachetable", output)

    def test_unapplied_migration(self):
        target = "userdata.management.commands.doctor.MigrationExecutor.migration_plan"
        with patch(target, return_value=[("migration", False), ("other", False)]):
            status, output = self.run_doctor()
        self.assertEqual(status, 1)
        self.assertIn("2 unapplied", output)

    def test_writes_nothing(self):
        TMDBProfile.objects.create(user=User.objects.create_user(username="kept"), session_id=SESSION)
        with CaptureQueriesContext(connection) as ctx:
            self.run_doctor()
        writes = [q["sql"] for q in ctx.captured_queries if q["sql"].lstrip().upper().startswith(
            ("INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "DROP")
        )]
        self.assertEqual(writes, [])

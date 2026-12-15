"""On-demand checks that a deploy's external services and stored state work
with its configuration (server-doctor). Startup checks only that settings are
present and well-formed; this asks TMDB, the mail server and the database.

Read-only: it writes nothing, sends no mail and never uses a user's TMDB
session. Not a startup step, so an outage never stops a boot. Every line goes
through redact(), and a failure names only the exception type, because a
requests error's text carries the URL with its api_key.
"""

import sys
import threading
from concurrent.futures import Future

import requests
from django.conf import settings
from django.core.mail import get_connection
from django.core.management.base import BaseCommand
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from userdata import tmdb_client
from userdata.logging import redact
from userdata.models import TMDBProfile

OK, WARN, FAIL = "ok", "warning", "failed"
MARKS = {OK: "[ok]  ", WARN: "[warn]", FAIL: "[FAIL]"}

# Backends that accept mail and deliver none of it.
NON_SENDING_MAIL = {
    "django.core.mail.backends.console.EmailBackend": "console",
    "django.core.mail.backends.locmem.EmailBackend": "in-memory",
    "django.core.mail.backends.dummy.EmailBackend": "dummy",
    "django.core.mail.backends.filebased.EmailBackend": "file-based",
}
DATABASE_CACHE = "django.core.cache.backends.db.DatabaseCache"


# Each check returns (status, message); the command prefixes its label.


class DaemonExecutor:
    """Runs each call on its own daemon thread. A call abandoned at its
    deadline then dies with the process: the shared pool's workers are joined
    at interpreter exit, so the command would hang after printing its report
    until urllib3 ran out of connect attempts."""

    def submit(self, fn, *args, **kwargs):
        future = Future()

        def run():
            if not future.set_running_or_notify_cancel():
                return
            try:
                future.set_result(fn(*args, **kwargs))
            except BaseException as exc:  # handed to the waiting caller, never lost
                future.set_exception(exc)

        threading.Thread(target=run, name="doctor-tmdb", daemon=True).start()
        return future


def check_tmdb():
    """The cheapest call that needs a valid key and touches no user data."""
    try:
        tmdb_client.call_with_deadline(
            tmdb_client._get, tmdb_client.TMDB_CALL_DEADLINE, "/configuration", executor=DaemonExecutor()
        )
    except (requests.RequestException, ValueError) as exc:
        if tmdb_client.is_key_refused(exc):
            return FAIL, "the configured API key was refused"
        if isinstance(exc, tmdb_client.TMDBDeadlineExceeded):
            return FAIL, f"no answer within {tmdb_client.TMDB_CALL_DEADLINE}s ({type(exc).__name__})"
        return FAIL, f"request failed ({type(exc).__name__})"
    return OK, "the API key works"


def check_mail():
    """Opens and closes a connection (SMTP connects and logs in under
    EMAIL_TIMEOUT); never sends a message."""
    backend = settings.EMAIL_BACKEND
    if backend in NON_SENDING_MAIL:
        return WARN, f"the {NON_SENDING_MAIL[backend]} backend sends no mail (reset links never arrive)"
    conn = get_connection(fail_silently=False)
    try:
        conn.open()
    finally:
        conn.close()
    return OK, f"{backend.rsplit('.', 2)[-2]} connection opened"


def check_sessions():
    """Counts only. A stored value no configured key can read decrypts to ""
    (`exclude("")` is safe on the encrypted column: "" is stored as "")."""
    stored = readable = 0
    for session_id in TMDBProfile.objects.exclude(session_id="").values_list("session_id", flat=True).iterator():
        stored += 1
        readable += bool(session_id)
    unreadable = stored - readable
    if unreadable:
        return FAIL, (
            f"{readable} readable, {unreadable} unreadable with TMDB_SESSION_KEYS "
            "(put the old key back in the list, then run rotate_tmdb_sessions)"
        )
    return OK, f"{readable} readable"


def check_cache_tables():
    tables = [
        conf["LOCATION"]
        for conf in settings.CACHES.values()
        if conf.get("BACKEND") == DATABASE_CACHE
    ]
    if not tables:
        return OK, "no database caches configured"
    existing = set(connection.introspection.table_names())
    missing = [t for t in tables if t not in existing]
    if missing:
        return FAIL, f"missing {', '.join(missing)} (run createcachetable)"
    return OK, f"{len(tables)} present"


def check_migrations():
    executor = MigrationExecutor(connection)
    plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
    if plan:
        return FAIL, f"{len(plan)} unapplied (run migrate)"
    return OK, "all applied"


CHECKS = (
    ("TMDB", check_tmdb),
    ("Mail", check_mail),
    ("TMDB sessions", check_sessions),
    ("Cache tables", check_cache_tables),
    ("Migrations", check_migrations),
)


class Command(BaseCommand):
    help = (
        "Check that TMDB, mail, stored TMDB sessions, cache tables and migrations work "
        "with this deploy's configuration. Changes nothing; exits 1 when a check fails."
    )

    def handle(self, *args, **options):
        failed = False
        for label, check in CHECKS:
            try:
                status, message = check()
            except Exception as exc:
                # Broad on purpose: a diagnostic must report every check, not
                # crash on the first, and the type alone carries no secret.
                status, message = FAIL, f"check failed ({type(exc).__name__})"
            failed |= status == FAIL
            line = redact(f"{MARKS[status]} {label}: {message}")
            (self.stderr if status == FAIL else self.stdout).write(line)
        if failed:
            sys.exit(1)

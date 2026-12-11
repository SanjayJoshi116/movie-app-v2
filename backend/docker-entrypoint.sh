#!/bin/sh
set -e

# Worker processes (web-workers-env): each loads Django, numpy and
# scikit-learn on its own (roughly 170 MB), so a small host can lower it.
# Checked before migrate, with a named message instead of gunicorn's
# traceback. 8 x 8 kept DB connections stays under PostgreSQL's default
# max_connections of 100. (test_startup_warmup runs this block through sh.)
# >>> WEB_WORKERS
WEB_WORKERS="${WEB_WORKERS:-3}"
case "$WEB_WORKERS" in
  [1-8]) ;;
  *) echo "[cinedb] WEB_WORKERS must be a whole number from 1 to 8 (got '$WEB_WORKERS')" >&2; exit 1 ;;
esac
# <<< WEB_WORKERS

python manage.py migrate --noinput
# Shared throttle-counter table for the DatabaseCache backend (idempotent).
python manage.py createcachetable
# Best-effort, bounded steps, the same ones start.py runs (a test keeps the
# two lists in step). They run beside the server, not before it, so a slow
# one can't hold gunicorn back past the compose healthcheck. Each is safe
# next to live requests.
(
  # Expired session-token rows (simplejwt OutstandingToken/BlacklistedToken)
  # grow with every sign-in and refresh.
  timeout 60 python manage.py flushexpiredtokens || echo "[cinedb] flushexpiredtokens skipped (failed or timed out after 60s)"
  # Stale title-cache rows that no watched entry uses.
  timeout 60 python manage.py prune_media_cache || echo "[cinedb] prune_media_cache skipped (failed or timed out after 60s)"
  # Cache warm-up, capped so a hung TMDB call can't run on forever.
  timeout 30 python manage.py compute_recommendations || echo "[cinedb] compute_recommendations skipped (failed or timed out after 30s)"
  # gunicorn (PID 1 after exec) reaps this block like one of its workers,
  # and halts on a worker exit code of 3 or 4: always end it with 0.
  exit 0
) &

# Threaded workers (WEB_WORKERS x 8, default 3 x 8): a request waiting on
# TMDB holds one thread, not a whole worker, so a TMDB slowdown can't stall
# sign-in and library loads.
# With gthread, --timeout guards a hung worker process rather than killing a
# slow request; the endpoint TMDB budgets (pinned under it by the tests,
# e.g. test_tmdb_proxy) are what bound each request. Threads and --timeout
# stay literal: the TMDB pool sizes and those pins read them per process.
exec gunicorn cinedb.wsgi:application --bind 0.0.0.0:8000 --workers "$WEB_WORKERS" --worker-class gthread --threads 8 --timeout 30

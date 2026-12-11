"""request-timeouts: the frontend's request time limits stay above what the
server may legitimately take, so a slow but working request is never cut off.

The limits live in src/constants/network.ts; gunicorn's --timeout in
docker-entrypoint.sh; the endpoint budgets in the views.
"""
import re
from pathlib import Path

from django.test import SimpleTestCase

from userdata import notifications_views, social_views, tmdb_proxy_views, tmdb_views
from userdata.tests.test_startup_warmup import GUNICORN_LINE

REPO = Path(__file__).resolve().parents[3]
NETWORK = (REPO / "src" / "constants" / "network.ts").read_text(encoding="utf-8")


def _ms(name):
    m = re.search(rf"export const {name} = ([\d_]+);", NETWORK)
    assert m, f"{name} not found in src/constants/network.ts"
    return int(m.group(1).replace("_", ""))


REQUEST_TIMEOUT_S = _ms("REQUEST_TIMEOUT_MS") / 1000
LONG_REQUEST_TIMEOUT_S = _ms("LONG_REQUEST_TIMEOUT_MS") / 1000
GUNICORN_TIMEOUT_S = int(re.search(r"--timeout (\d+)", GUNICORN_LINE).group(1))


class RequestTimeoutTests(SimpleTestCase):
    def test_default_is_above_gunicorn_timeout_with_margin(self):
        self.assertGreaterEqual(REQUEST_TIMEOUT_S, GUNICORN_TIMEOUT_S + 10)

    def test_default_is_above_every_endpoint_budget(self):
        budgets = {
            "PROXY_DEADLINE_SECONDS": tmdb_proxy_views.PROXY_DEADLINE_SECONDS,
            "NOTIFICATIONS_BUDGET_SECONDS": notifications_views.NOTIFICATIONS_BUDGET_SECONDS,
            "FOLLOWED_RECS_BUDGET_SECONDS": social_views.FOLLOWED_RECS_BUDGET_SECONDS,
            "LIBRARY_BUDGET_SECONDS": tmdb_views.LIBRARY_BUDGET_SECONDS,
            "PUSH_BUDGET_SECONDS": tmdb_views.PUSH_BUDGET_SECONDS,
        }
        for name, seconds in budgets.items():
            with self.subTest(budget=name):
                self.assertGreater(REQUEST_TIMEOUT_S, seconds)

    def test_long_limit_is_longer(self):
        self.assertGreater(LONG_REQUEST_TIMEOUT_S, REQUEST_TIMEOUT_S)

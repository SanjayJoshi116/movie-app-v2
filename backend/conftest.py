import time

import pytest
from django.conf import settings
from django.core.cache import caches


def _clear():
    # Imported for the fetchers they register (DeadlineFetcher.instances).
    from userdata import company_news, show_news, title_facts  # noqa: F401
    from userdata import social_views, tmdb_client, tmdb_proxy_views
    from userdata.deadline_fetch import DeadlineFetcher

    # Every dedicated alias; `default` holds the throttle counters.
    for alias in settings.CACHES:
        if alias != "default":
            caches[alias].clear()
    # Genre names cached in process memory (Stats and recommendations).
    tmdb_client.clear_genre_cache()
    # The proxy's circuit breaker: one test's failures must not pause the next.
    tmdb_proxy_views.BREAKER.reset()
    # Followed-people fetches still running from a test that gave up on them:
    # waited out, so none lands in the next test's late results.
    deadline = time.monotonic() + 10
    pending = (social_views._late_pending, *(f.late_pending for f in DeadlineFetcher.instances))
    while any(pending) and time.monotonic() < deadline:
        time.sleep(0.01)
    # Followed-people credits and show facts that arrived after their test's request gave up.
    social_views._take_late_results()
    for fetcher in DeadlineFetcher.instances:
        fetcher.take_late_results()


@pytest.fixture(autouse=True)
def _empty_tmdb_caches():
    """Each test sees empty TMDB proxy, person-credits and genre-name caches, a closed
    proxy circuit breaker (and no late
    followed-people results), so a response cached by one test can't hide the
    mocked upstream call another asserts on."""
    _clear()
    yield
    _clear()

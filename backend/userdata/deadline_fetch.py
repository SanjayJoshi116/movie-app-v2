"""Per-id TMDB fetches for the bell under a caller's absolute deadline, cached
per id for every user: show news (show_news.py), studio news
(company_news.py) and movie facts (title_facts.py) are each one `DeadlineFetcher`.

Fetches run on social_views.FOLLOWED_POOL (HTTP only, no DB or cache access in
the worker: the production cache is DB-backed), at most FETCHES_PER_CALL at
once, until the deadline; ones still running then are kept by their done
callback and cached by the next call on its request thread. A failed fetch
(`fetch_one` raising) is never cached, so the next call retries; a 404 is
cached as `not_found`, so a title TMDB doesn't know isn't refetched every poll.

With `keep`, each value also gets a second, longer-lived entry: an id whose
value has expired and couldn't be fetched again is answered from it, as the
TMDB proxy answers with its saved copy."""
import logging
import threading

import requests
import time
from collections import deque
from concurrent.futures import FIRST_COMPLETED, wait

from django.core.cache import caches

from . import tmdb_client
from .social_views import FETCHES_PER_CALL, FOLLOWED_POOL

logger = logging.getLogger(__name__)

MAX_LATE_RESULTS = 200


class DeadlineFetcher:
    ERRORS = (requests.RequestException, ValueError, TypeError, AttributeError)

    def __init__(self, *, alias, key, ttl, fetch_one, label, not_found, keep=None, errors=()):
        """`key(id)` names the cache entry; `fetch_one(id)` returns the value
        to cache and raises on a failure (HTTP only). `not_found`: the value
        cached for an id TMDB answers 404 for. `keep`: seconds the fallback
        copy lives (None: no such copy). `errors`: failures beyond `ERRORS`."""
        self.alias, self.key, self.ttl, self.fetch_one, self.label = alias, key, ttl, fetch_one, label
        self.not_found, self.keep, self.errors = not_found, keep, self.ERRORS + tuple(errors)
        self.late_results = {}
        self.late_pending = set()
        self._lock = threading.Lock()

    def cache(self):
        return caches[self.alias]

    def kept_key(self, item_id):
        return f"{self.key(item_id)}:kept"

    def _read(self, ids, key):
        found = self.cache().get_many([key(i) for i in ids])
        return {i: found[key(i)] for i in ids if key(i) in found}

    def _with_kept(self, ids, found):
        """`found` plus the fallback copies of the ids it lacks."""
        missing = [i for i in ids if i not in found]
        return {**self._read(missing, self.kept_key), **found} if self.keep and missing else found

    def cached(self, ids):
        """{id: value} for the ids whose value or fallback copy is cached:
        what `fetch` would answer without fetching. Cache only, no TMDB call."""
        return self._with_kept(ids, self._read(ids, self.key))

    def take_late_results(self):
        with self._lock:
            taken = dict(self.late_results)
            self.late_results.clear()
        return taken

    def _keep_late(self, future):
        keep = not future.cancelled() and future.exception() is None
        item_id, value = future.result() if keep else (None, None)
        with self._lock:
            if value is not None and len(self.late_results) < MAX_LATE_RESULTS:
                self.late_results[item_id] = value
            self.late_pending.discard(future)

    def _store(self, store, by_id):
        if by_id:
            store.set_many({self.key(i): v for i, v in by_id.items()}, self.ttl)
            if self.keep:
                store.set_many({self.kept_key(i): v for i, v in by_id.items()}, self.keep)

    def _run_one(self, item_id):
        """(id, value), the value None for a failure."""
        try:
            return item_id, self.fetch_one(item_id)
        except self.errors as e:
            if tmdb_client.is_not_found(e):
                return item_id, self.not_found  # settled: nothing to know
            logger.warning("%s: failed to fetch %s (%s)", self.label, item_id, type(e).__name__)
            return item_id, None

    def read_fresh(self, ids):
        """{id: value} for the ids whose current value is cached, after saving
        the late results. Cache only, no TMDB call."""
        self._store(self.cache(), self.take_late_results())
        return self._read(ids, self.key)

    def fetch(self, ids, deadline, max_fetch):
        """{id: value} for `ids`: cached ones, plus at most `max_fetch` uncached
        ones fetched until `deadline` (time.monotonic()), plus the fallback
        copies of the rest."""
        found = self.read_fresh(ids)
        to_fetch = [i for i in dict.fromkeys(ids) if i not in found][:max_fetch]
        return self.fetch_missing(ids, found, to_fetch, deadline)

    def fetch_missing(self, ids, found, to_fetch, deadline):
        """`fetch` for a caller that already holds `read_fresh(ids)` as `found`
        and chose `to_fetch` itself. Updates `found`."""
        store = self.cache()
        queued, running = deque(to_fetch), set()
        try:
            while queued or running:
                while queued and len(running) < FETCHES_PER_CALL and time.monotonic() < deadline:
                    running.add(FOLLOWED_POOL.submit(self._run_one, queued.popleft()))
                if not running:
                    break  # out of time before anything else could start
                remaining = max(0.0, deadline - time.monotonic())
                done, running = wait(running, timeout=remaining, return_when=FIRST_COMPLETED)
                if not done:
                    logger.warning("%s ran out of time with %s of %s fetches unfinished",
                                   self.label, len(running) + len(queued), len(to_fetch))
                    break
                # On this thread: the production cache is DB-backed.
                arrived = {i: v for i, v in (fut.result() for fut in done) if v is not None}
                self._store(store, arrived)
                found.update(arrived)
        finally:
            for future in running:
                if not future.cancel():
                    with self._lock:
                        self.late_pending.add(future)
                    future.add_done_callback(self._keep_late)
        return self._with_kept(ids, found)

"""Per-id TMDB fetches for the bell under a caller's absolute deadline, cached
per id for every user: show news (show_news.py) and studio news
(company_news.py) are each one `DeadlineFetcher`.

Fetches run on social_views.FOLLOWED_POOL (HTTP only, no DB or cache access in
the worker: the production cache is DB-backed), at most FETCHES_PER_CALL at
once, until the deadline; ones still running then are kept by their done
callback and cached by the next call on its request thread. A failed fetch
(`fetch_one` returning None) is never cached, so the next call retries.

With `keep`, each value also gets a second, longer-lived entry: an id whose
value has expired and couldn't be fetched again is answered from it, as the
TMDB proxy answers with its saved copy."""
import logging
import threading
import time
from collections import deque
from concurrent.futures import FIRST_COMPLETED, wait

from django.core.cache import caches

from .social_views import FETCHES_PER_CALL, FOLLOWED_POOL

logger = logging.getLogger(__name__)

MAX_LATE_RESULTS = 200


class DeadlineFetcher:
    def __init__(self, *, alias, key, ttl, fetch_one, label, keep=None):
        """`key(id)` names the cache entry; `fetch_one(id)` returns the value
        to cache, or None for a failure (HTTP only). `keep`: seconds the
        fallback copy lives (None: no such copy)."""
        self.alias, self.key, self.ttl, self.fetch_one, self.label = alias, key, ttl, fetch_one, label
        self.keep = keep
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
        return item_id, self.fetch_one(item_id)

    def fetch(self, ids, deadline, max_fetch):
        """{id: value} for `ids`: cached ones, plus at most `max_fetch` uncached
        ones fetched until `deadline` (time.monotonic()), plus the fallback
        copies of the rest."""
        store = self.cache()
        self._store(store, self.take_late_results())
        found = self._read(ids, self.key)
        to_fetch = [i for i in dict.fromkeys(ids) if i not in found][:max_fetch]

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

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
TMDB proxy answers with its saved copy.

With `aside`, those (bulky) fields of a value are saved in an entry of their
own, and only a `whole=True` read asks for them: the bell and Up Next read
hundreds of shows' facts without every region's services. The value and its
fallback copy are always saved together, so they share one such entry, which
lives as long as the longer of the two.

`fetch_groups` runs several sources' fetches in one loop."""
import logging
import threading

import requests
import time
from collections import deque
from concurrent.futures import FIRST_COMPLETED, wait
from typing import ClassVar

from django.core.cache import caches

from . import tmdb_client
from .social_views import FETCHES_PER_CALL, FOLLOWED_POOL

logger = logging.getLogger(__name__)

MAX_LATE_RESULTS = 200


def _aside_key(key):
    return f"{key}:aside"


class DeadlineFetcher:
    ERRORS = (requests.RequestException, ValueError, TypeError, AttributeError)
    # Every fetcher made, so the tests' cleanup (backend/conftest.py) can't miss one.
    instances: ClassVar[list] = []

    def __init__(self, *, alias, key, ttl, fetch_one, label, not_found, keep=None, errors=(), aside=()):
        """`key(id)` names the cache entry; `fetch_one(id)` returns the value
        to cache and raises on a failure (HTTP only). `not_found`: the value
        cached for an id TMDB answers 404 for. `keep`: seconds the fallback
        copy lives (None: no such copy). `errors`: failures beyond `ERRORS`.
        `aside`: the fields of a (dict) value saved apart."""
        self.alias, self.key, self.ttl, self.fetch_one, self.label = alias, key, ttl, fetch_one, label
        self.not_found, self.keep, self.errors = not_found, keep, self.ERRORS + tuple(errors)
        self.aside = tuple(aside)
        self.late_results = {}
        self.late_pending = set()
        self._lock = threading.Lock()
        self.instances.append(self)

    def cache(self):
        return caches[self.alias]

    def kept_key(self, item_id):
        return f"{self.key(item_id)}:kept"

    def _read(self, ids, key, whole=False):
        store = self.cache()
        saved = store.get_many([key(i) for i in ids])
        found = {i: saved[key(i)] for i in ids if key(i) in saved}
        # An empty value (`not_found`) has nothing apart.
        split = [i for i, value in found.items() if value] if whole and self.aside else []
        if split:
            # The value's own key, also for a fallback copy: the two share it.
            aside = {i: _aside_key(self.key(i)) for i in split}
            apart = store.get_many(list(aside.values()))
            for i in split:
                fields = apart.get(aside[i])
                if fields is None:
                    del found[i]  # culled apart from its value: not whole, so fetched again
                else:
                    found[i] = {**found[i], **fields}
        return found

    def _with_kept(self, ids, found, whole=False):
        """`found` plus the fallback copies of the ids it lacks."""
        missing = [i for i in ids if i not in found]
        return {**self._read(missing, self.kept_key, whole), **found} if self.keep and missing else found

    def cached(self, ids):
        """{id: value} for the ids whose value or fallback copy is cached,
        without the `aside` fields. Cache only, no TMDB call."""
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

    def save(self, by_id):
        """Cache {id: value}, with its `aside` fields and fallback copies."""
        if not by_id:
            return
        store = self.cache()
        apart = {}
        if self.aside:
            apart = {_aside_key(self.key(i)): {f: value.get(f) for f in self.aside}
                     for i, value in by_id.items() if value}
            by_id = {i: {f: v for f, v in value.items() if f not in self.aside} if value else value
                     for i, value in by_id.items()}
        longest = max(self.ttl, self.keep or 0)
        for key, ttl in ((self.key, self.ttl), (self.kept_key, self.keep)):
            if ttl:
                entries = {key(i): value for i, value in by_id.items()}
                if ttl == longest:
                    entries.update(apart)  # with whichever lives longer: no third write
                    apart = {}
                store.set_many(entries, ttl)

    def _run_one(self, item_id):
        """(id, value), the value None for a failure."""
        try:
            return item_id, self.fetch_one(item_id)
        except self.errors as e:
            if tmdb_client.is_not_found(e):
                return item_id, self.not_found  # settled: nothing to know
            logger.warning("%s: failed to fetch %s (%s)", self.label, item_id, type(e).__name__)
            return item_id, None

    def read_fresh(self, ids, whole=False):
        """{id: value} for the ids whose current value is cached, after saving
        the late results. Cache only, no TMDB call."""
        self.save(self.take_late_results())
        return self._read(ids, self.key, whole)

    def fetch(self, ids, deadline, max_fetch):
        """{id: value} for `ids`: cached ones, plus at most `max_fetch` uncached
        ones fetched until `deadline` (time.monotonic()), plus the fallback
        copies of the rest."""
        return fetch_groups([([(self, i) for i in ids], max_fetch)], deadline).get(self, {})


def _ids_by_fetcher(keys):
    """{fetcher: [id, ...]} of (fetcher, id) pairs, in their order, each id once."""
    ids = {}
    for fetcher, item_id in keys:
        ids.setdefault(fetcher, {})[item_id] = None  # a dict, for its order
    return {fetcher: list(wanted) for fetcher, wanted in ids.items()}


def read_cached(keys):
    """{fetcher: {id: value}} for (fetcher, id) pairs, as `fetch_groups` takes
    them, each fetcher's cache read once: `DeadlineFetcher.cached` for several
    sources. Cache only, no TMDB call."""
    return {fetcher: fetcher.cached(wanted) for fetcher, wanted in _ids_by_fetcher(keys).items()}


def fetch_groups(groups, deadline, whole=False):
    """{fetcher: {id: value}} for `groups` of ([(fetcher, id)], max_fetch), as
    `DeadlineFetcher.fetch` answers for one fetcher. Every fetcher's cache is
    read once, and all the fetches share one loop, the first group's started
    first, at most FETCHES_PER_CALL at once. An id two groups name is fetched
    once. `whole`: cached values with their `aside` fields."""
    ids = _ids_by_fetcher(key for keys, _max_fetch in groups for key in keys)
    found = {f: f.read_fresh(wanted, whole) for f, wanted in ids.items()}
    queued = {}
    for keys, max_fetch in groups:
        missing = [k for k in dict.fromkeys(keys) if k[1] not in found[k[0]] and k not in queued]
        queued.update(dict.fromkeys(missing[:max_fetch]))
    _run(deque(queued), found, deadline)
    return {f: f._with_kept(wanted, found[f], whole) for f, wanted in ids.items()}


def _run(queued, found, deadline):
    """Fetch the `queued` (fetcher, id) pairs until `deadline`, saving and
    adding to `found` what arrives."""
    total, running = len(queued), {}  # {future: its fetcher}
    try:
        while queued or running:
            while queued and len(running) < FETCHES_PER_CALL and time.monotonic() < deadline:
                fetcher, item_id = queued.popleft()
                running[FOLLOWED_POOL.submit(fetcher._run_one, item_id)] = fetcher
            if not running:
                break  # out of time before anything else could start
            done, _ = wait(running, timeout=max(0.0, deadline - time.monotonic()), return_when=FIRST_COMPLETED)
            if not done:
                labels = ", ".join(sorted({f.label for f in running.values()} | {f.label for f, _id in queued}))
                logger.warning("%s ran out of time with %s of %s fetches unfinished",
                               labels, len(running) + len(queued), total)
                break
            # On this thread: the production cache is DB-backed.
            arrived = {}
            for future in done:
                fetcher = running.pop(future)
                item_id, value = future.result()
                if value is not None:
                    arrived.setdefault(fetcher, {})[item_id] = value
            for fetcher, values in arrived.items():
                fetcher.save(values)
                found[fetcher].update(values)
    finally:
        for future, fetcher in running.items():
            if not future.cancel():
                with fetcher._lock:
                    fetcher.late_pending.add(future)
                future.add_done_callback(fetcher._keep_late)

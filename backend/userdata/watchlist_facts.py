"""What is known about a user's watchlist titles: movie facts (title_facts.py)
and show facts (show_news.py) behind one interface, keyed (media_id, media_type)."""
from django.db.models import Exists, F, OuterRef

from . import show_news, title_facts
from .models import MutedTitle, WatchedEntry, WatchlistEntry

_FETCHERS = {"movie": title_facts.FETCHER, "tv": show_news.FETCHER}


def _key(entry):
    return entry.media_id, entry.media_type


def watchlist_candidates(user, limit, *, unmuted=False, offset=0):
    """The user's unwatched watchlist entries, pinned first (newest pin first),
    then the most recently added, at most `limit` from the `offset`th on.
    `unmuted`: without titles hidden from notifications."""
    def has(model):
        return Exists(model.objects.filter(
            user=user, media_id=OuterRef("media_id"), media_type=OuterRef("media_type"),
        ))
    rows = WatchlistEntry.objects.filter(~has(WatchedEntry), user=user)
    if unmuted:
        rows = rows.filter(~has(MutedTitle))
    return list(rows.order_by(F("pinned_at").desc(nulls_last=True), "-added_at", "-id")[offset:offset + limit])


def _ids(entries, media_type):
    return [e.media_id for e in entries if e.media_type == media_type]


def _by_type(entries):
    """{media_type: [media_id]} of the entry types that have entries."""
    return {t: ids for t in _FETCHERS if (ids := _ids(entries, t))}


def _joined(per_type):
    """{media_type: {media_id: facts}} as {(media_id, media_type): facts}."""
    return {(media_id, t): facts for t, by_id in per_type.items() for media_id, facts in by_id.items()}


def cached_facts(entries):
    """{(media_id, media_type): facts} of the entries whose facts are saved,
    expired ones included. Cache only, no TMDB call. {} for a title TMDB doesn't know."""
    return _joined({t: _FETCHERS[t].cached(ids) for t, ids in _by_type(entries).items()})


def fetch_facts(entries, deadline, max_fetch):
    """Like `cached_facts`, after fetching at most `max_fetch` titles without
    current facts, movies and shows together in the entries' order, until `deadline`."""
    by_type = _by_type(entries)
    if not by_type:
        return {}
    found = {t: _FETCHERS[t].read_fresh(ids) for t, ids in by_type.items()}
    missing = [e for e in entries if e.media_id not in found[e.media_type]][:max_fetch]
    return _joined({
        t: _FETCHERS[t].fetch_missing(ids, found[t], _ids(missing, t), deadline)
        for t, ids in by_type.items()
    })

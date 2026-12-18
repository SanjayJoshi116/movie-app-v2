"""What is known about a user's watchlist titles: movie facts (title_facts.py)
and show facts (show_news.py) behind one interface, keyed (media_id, media_type)."""
from django.db.models import Exists, F, OuterRef

from . import show_news, title_facts
from .deadline_fetch import fetch_groups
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


def fact_keys(entries):
    """The entries as `fetch_groups` names them, in their order."""
    return [(_FETCHERS[e.media_type], e.media_id) for e in entries]


def facts_by_title(entries, by_fetcher):
    """{(media_id, media_type): facts} of the entries, from {fetcher: {id: facts}}."""
    facts = {}
    for e in entries:
        found = by_fetcher.get(_FETCHERS[e.media_type], {})
        if e.media_id in found:
            facts[_key(e)] = found[e.media_id]
    return facts


def cached_facts(entries):
    """{(media_id, media_type): facts} of the entries whose facts are saved,
    expired ones included, without the services. Cache only, no TMDB call. {}
    for a title TMDB doesn't know."""
    ids = {}
    for fetcher, media_id in fact_keys(entries):
        ids.setdefault(fetcher, []).append(media_id)
    return facts_by_title(entries, {fetcher: fetcher.cached(wanted) for fetcher, wanted in ids.items()})


def fetch_facts(entries, deadline, max_fetch, *, services=False):
    """Like `cached_facts`, after fetching at most `max_fetch` titles without
    current facts, movies and shows together in the entries' order, until
    `deadline`. Only `services=True` surely gives each title's services."""
    return facts_by_title(entries, fetch_groups([(fact_keys(entries), max_fetch)], deadline, whole=services))

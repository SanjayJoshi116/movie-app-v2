"""The state of a user's stored TMDB connection (TMDBProfile), for every code
path that uses the session: rating sync and the TMDB library import.

A session TMDB refuses (tmdb_client.is_session_rejected) marks the connection
as needing reconnect; marked connections are not used again until the user
reconnects (tmdb-connection-health).
"""
from django.db import transaction

from .models import TMDBProfile


def usable_connection(user):
    """(session id, stored TMDB account id or None) to call TMDB with, or None
    when there is no session or it is marked as needing reconnect (TMDB would
    only refuse it). Read fresh, not from the cached user.tmdb_profile, so a
    mark set by another request is seen."""
    profile = (
        TMDBProfile.objects.filter(user=user)
        .only("session_id", "needs_reconnect", "tmdb_account_id")
        .first()
    )
    if profile is None or profile.needs_reconnect or not profile.session_id:
        return None
    return profile.session_id, profile.tmdb_account_id


def usable_session_id(user):
    """The session to call TMDB with, or "" (see usable_connection)."""
    connection = usable_connection(user)
    return connection[0] if connection else ""


def mark_needs_reconnect(user, session_id):
    """Mark the connection, but only if it still holds the session TMDB
    refused: a late refusal must not flag a session stored by a reconnect
    since. The field is encrypted with random output, so it can't be filtered
    on: the row is read under a lock and compared decrypted. Only the flag is
    saved, never the session. Call on the request thread, never a pool's."""
    with transaction.atomic():
        profile = TMDBProfile.objects.select_for_update().filter(user=user).first()
        if profile is None or profile.needs_reconnect or profile.session_id != session_id:
            return
        profile.needs_reconnect = True
        profile.save(update_fields=["needs_reconnect"])


def store_account_id(user, session_id, account_id):
    """Remember the TMDB account id TMDB gave for this session, unless the
    stored session changed meanwhile (it belongs to that session's account).
    None forgets it (forget_account_id)."""
    with transaction.atomic():
        profile = TMDBProfile.objects.select_for_update().filter(user=user).first()
        if profile is None or profile.session_id != session_id or profile.tmdb_account_id == account_id:
            return
        profile.tmdb_account_id = account_id
        profile.save(update_fields=["tmdb_account_id"])


def forget_account_id(user, session_id):
    """Drop a stored account id TMDB no longer knows (404), so the next read
    asks for it again; only while this session is still the stored one."""
    store_account_id(user, session_id, None)

import hmac
import logging
import math
from urllib.parse import urlencode

import requests
from django.core.cache import cache
from django.db import Error as DBError
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .models import RatingEntry, TMDBProfile
from .ratings_views import SYNC_REJECTED, SYNC_SENT, _rating_lock, _sync_rating_to_tmdb
from .serializers import INT32_MAX, MediaIdentityMixin, TMDBSessionInputSerializer
from . import tmdb_client, tmdb_connection

logger = logging.getLogger(__name__)

TMDB_UNREACHABLE = "Couldn't reach TMDB. Try again."
TMDB_CONNECT_RESTART = (
    "This TMDB link wasn't started from your account, or it expired. Connect again from your profile."
)
# TMDB request tokens are valid for 60 minutes.
REQUEST_TOKEN_TTL_SECONDS = 60 * 60


def _request_token_key(user_id):
    return f"tmdb_req_token:{user_id}"


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def tmdb_request_token(request):
    redirect_to = request.query_params.get("redirect_to", "")
    try:
        # Bounded: this request waits on it (tmdb_client.TMDB_CALL_DEADLINE).
        data = tmdb_client.call_with_deadline(tmdb_client.get_request_token, tmdb_client.TMDB_CALL_DEADLINE)
        token = data["request_token"]
        # Only the token issued to this user can complete a connection, so a
        # callback link carrying someone else's approved token is refused.
        cache.set(_request_token_key(request.user.id), token, REQUEST_TOKEN_TTL_SECONDS)
        redirect_url = f"https://www.themoviedb.org/authenticate/{token}?{urlencode({'redirect_to': redirect_to})}"
        return Response({"redirect_url": redirect_url, "request_token": token})
    except (requests.RequestException, ValueError, KeyError) as e:
        # str(e) embeds the request URL incl. ?api_key= — log it (redacted by
        # RedactingFormatter), never echo it to the client.
        logger.warning("TMDB request-token failed: %s", e)
        return Response({"error": TMDB_UNREACHABLE}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def tmdb_create_session(request):
    body = TMDBSessionInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    request_token = body.validated_data["request_token"]
    if not request_token:
        return Response({"error": "request_token is required."}, status=status.HTTP_400_BAD_REQUEST)
    # Single use: the issued token is consumed even if TMDB then fails. Of two
    # requests that both read it, only the one whose delete removed it goes on.
    key = _request_token_key(request.user.id)
    issued = cache.get(key)
    consumed = cache.delete(key)
    if not consumed or not isinstance(issued, str) or not hmac.compare_digest(issued, request_token):
        return Response({"error": TMDB_CONNECT_RESTART}, status=status.HTTP_400_BAD_REQUEST)
    try:
        data = tmdb_client.call_with_deadline(
            tmdb_client.create_session, tmdb_client.TMDB_CALL_DEADLINE, request_token
        )
        session_id = data["session_id"]
        if not isinstance(session_id, str) or not session_id:
            # Nothing usable to store (or to revoke): a malformed answer, not a 500.
            raise ValueError("TMDB returned no usable session id")
    except (requests.RequestException, ValueError, KeyError, TypeError) as e:
        # Type only: this call carries the request token.
        logger.warning("TMDB create-session failed for user %s (%s)", request.user.id, type(e).__name__)
        return Response({"error": TMDB_UNREACHABLE}, status=status.HTTP_502_BAD_GATEWAY)
    try:
        profile, _ = TMDBProfile.objects.get_or_create(user=request.user)
        old_session_id = profile.session_id
        # Store the new session first, then revoke the old one after commit in
        # the background: a request that dies partway (or a failed save) can
        # then never leave a revoked session stored.
        profile.session_id = session_id
        # A reconnect repairs a connection TMDB stopped accepting: same save.
        profile.needs_reconnect = False
        # The account id belongs to the old session's account.
        profile.tmdb_account_id = None
        profile.save()
        if old_session_id and old_session_id != session_id:
            tmdb_client.revoke_in_background(request.user.id, old_session_id)
        return Response({"connected": True})
    except DBError as e:
        # TMDB issued a session the app couldn't store: revoke it, so no live
        # session exists that nothing knows about. The old one stays as it was.
        logger.warning("Storing the TMDB session failed for user %s (%s)", request.user.id, type(e).__name__)
        tmdb_client.revoke_in_background(request.user.id, session_id)
        return Response({"error": TMDB_UNREACHABLE}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def tmdb_auth_status(request):
    # Read from the table, not through request.user's cached relation.
    profile = TMDBProfile.objects.filter(user=request.user).first()
    if profile is None:
        return Response({"connected": False, "needsReconnect": False})
    # From the stored state only: asking TMDB here would put a wait on every
    # Edit Profile opening, and the next rating sync finds a dead session anyway.
    connected = bool(profile.session_id)
    return Response({"connected": connected, "needsReconnect": connected and profile.needs_reconnect})


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def tmdb_disconnect(request):
    try:
        profile = request.user.tmdb_profile
    except TMDBProfile.DoesNotExist:
        return Response({"connected": False})
    if profile.session_id or profile.needs_reconnect or profile.tmdb_account_id is not None:
        # Forget it first, then revoke in the background: the disconnect never
        # waits on TMDB, and a TMDB failure is only logged.
        session_id = profile.session_id
        profile.session_id = ""
        profile.needs_reconnect = False
        profile.tmdb_account_id = None
        profile.save()
        if session_id:
            tmdb_client.revoke_in_background(request.user.id, session_id)
    return Response({"connected": False})


# ── TMDB library import (tmdb-library-import) ────────────────────────────────
# One page of the connected account's ratings or watchlist per request; the
# browser loops. The session never leaves the server, so this can't go through
# the public proxy.

TMDB_CONNECT_FIRST = "Connect your TMDB account first."
# At most two TMDB calls per request (the account id the first time, then the
# page), each bounded: test_tmdb_library pins the sum under gunicorn's timeout.
LIBRARY_TMDB_CALLS = 2
LIBRARY_BUDGET_SECONDS = LIBRARY_TMDB_CALLS * tmdb_client.TMDB_CALL_DEADLINE
TMDB_MAX_PAGE = 1000
TITLE_MAX = 500
POSTER_MAX = 500


class TmdbLibraryThrottle(UserRateThrottle):
    scope = "tmdb_library"


class TmdbLibraryInputSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=sorted(tmdb_client.ACCOUNT_LISTS))
    page = serializers.IntegerField(min_value=1, max_value=TMDB_MAX_PAGE, default=1)


def _finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _library_item(record, media_type, rated):
    """A TMDB list entry in the bulk endpoints' own field names, or None for
    one the library's import would refuse (which would fail its whole chunk)."""
    media_id = record["id"]  # an int: result_list
    if isinstance(media_id, bool) or not 1 <= media_id <= INT32_MAX:
        return None
    title = record.get("title" if media_type == "movie" else "name")
    poster = record.get("poster_path")
    score = record.get("vote_average")
    item = {
        "mediaId": media_id,
        "mediaType": media_type,
        # Blank stays blank: the app shows its "Untitled (#id)" label.
        "title": title.strip()[:TITLE_MAX] if isinstance(title, str) else "",
        "posterPath": poster if isinstance(poster, str) and 0 < len(poster) <= POSTER_MAX else None,
        "voteAverage": score if _finite(score) and 0 <= score <= 10 else None,
    }
    if rated:
        rating = record.get("rating")
        # The app's own scale: 0.5 to 10 in half steps.
        if not _finite(rating) or not 0.5 <= rating <= 10 or (rating * 2) % 1 != 0:
            return None
        item["userRating"] = rating
    return item


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([TmdbLibraryThrottle])
def tmdb_library(request):
    params = TmdbLibraryInputSerializer(data=request.query_params)
    params.is_valid(raise_exception=True)
    kind, page = params.validated_data["kind"], params.validated_data["page"]
    _path, media_type = tmdb_client.ACCOUNT_LISTS[kind]

    # Only ever this user's own stored connection.
    connection = tmdb_connection.usable_connection(request.user)
    if connection is None:
        return Response({"error": TMDB_CONNECT_FIRST}, status=status.HTTP_409_CONFLICT)
    session_id, account_id = connection

    try:
        if account_id is None:
            account = tmdb_client.call_with_deadline(
                tmdb_client.get_account, tmdb_client.TMDB_CALL_DEADLINE, session_id
            )
            account_id = account.get("id")
            if isinstance(account_id, bool) or not isinstance(account_id, int) or not 1 <= account_id <= INT32_MAX:
                raise ValueError("TMDB returned no usable account id")
            # On this thread, not the pool's (the pool does HTTP only).
            tmdb_connection.store_account_id(request.user, session_id, account_id)
        data = tmdb_client.call_with_deadline(
            tmdb_client.get_account_list, tmdb_client.TMDB_CALL_DEADLINE, account_id, kind, session_id, page
        )
        if not isinstance(data.get("results"), list):
            # A failed read, never an empty page: the import would otherwise
            # report "nothing found" for an account full of ratings.
            raise ValueError("TMDB returned no result list")
    except (requests.RequestException, ValueError) as e:
        if tmdb_client.is_session_rejected(e):
            tmdb_connection.mark_needs_reconnect(request.user, session_id)
            return Response({"error": TMDB_CONNECT_FIRST}, status=status.HTTP_409_CONFLICT)
        if tmdb_client.is_not_found(e):
            # The stored account id no longer resolves: forget it, so the
            # next try asks TMDB for it again instead of failing forever.
            # Still a failed read, never an empty page.
            tmdb_connection.forget_account_id(request.user, session_id)
        # Type only: these calls carry the session.
        logger.warning("TMDB library read failed for user %s (%s)", request.user.id, type(e).__name__)
        return Response({"error": TMDB_UNREACHABLE}, status=status.HTTP_502_BAD_GATEWAY)

    rated = kind.startswith("rated_")
    items = [
        item
        for record in tmdb_client.result_list(data, "results")
        if (item := _library_item(record, media_type, rated)) is not None
    ]
    total_pages = data.get("total_pages")
    if isinstance(total_pages, bool) or not isinstance(total_pages, int) or total_pages < 1:
        total_pages = page
    return Response({"page": page, "totalPages": min(total_pages, TMDB_MAX_PAGE), "items": items})


# tmdb-rating-push: at most PUSH_BATCH titles per request, one bounded TMDB
# call each; test_tmdb_push pins the sum under gunicorn's timeout. The rating
# lock is only tried, never waited on (a title another write holds counts as
# failed), so no lock wait adds to the budget.
PUSH_BATCH = 2
PUSH_TMDB_CALLS = PUSH_BATCH
PUSH_BUDGET_SECONDS = PUSH_TMDB_CALLS * tmdb_client.TMDB_CALL_DEADLINE


class TmdbPushThrottle(UserRateThrottle):
    scope = "tmdb_push"


class TmdbPushInputSerializer(serializers.Serializer):
    items = serializers.ListField(child=MediaIdentityMixin(), min_length=1, max_length=PUSH_BATCH)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([TmdbPushThrottle])
def tmdb_push_ratings(request):
    """Send the app's stored ratings of the named titles to the connected TMDB
    account. The request names titles only: each title's score is the one
    stored when its turn comes, read under the rating's per-title lock, so a
    re-rate during a push wins and a removed rating is skipped. A refused
    session marks the connection for reconnect and stops with 409."""
    params = TmdbPushInputSerializer(data=request.data)
    params.is_valid(raise_exception=True)
    session_id = tmdb_connection.usable_session_id(request.user)
    if not session_id:
        return Response({"error": TMDB_CONNECT_FIRST}, status=status.HTTP_409_CONFLICT)

    counts = {"sent": 0, "skipped": 0, "failed": 0}
    for item in params.validated_data["items"]:
        media_type, media_id = item["media_type"], item["media_id"]
        with _rating_lock(request.user.id, media_type, media_id, wait=False) as locked:
            if not locked:
                # Another write to this title is syncing it now; a rerun sends it.
                counts["failed"] += 1
                continue
            entry = RatingEntry.objects.filter(user=request.user, media_type=media_type, media_id=media_id).first()
            if entry is None:
                counts["skipped"] += 1
                continue
            outcome = _sync_rating_to_tmdb(request.user, entry, session_id=session_id)
        if outcome == SYNC_REJECTED:
            return Response({"error": TMDB_CONNECT_FIRST, **counts}, status=status.HTTP_409_CONFLICT)
        counts["sent" if outcome == SYNC_SENT else "failed"] += 1
    return Response(counts)

"""Named sign-in sessions (signed-in-devices).

A session is the chain of refresh tokens one sign-in produces. Its claims,
stamped when the pair is issued and carried by every rotation and by the
access tokens, are:

- `sid`: a random id,
- `dev`: a coarse device label (devices.device_label, fixed names only),
- `sat`: when it signed in (epoch seconds; absent for a session named at a
  refresh after it started).

The list of live sessions is read from simplejwt's own OutstandingToken rows,
which store each issued refresh token; no second table tracks them. Ending a
session records it in EndedSession and blacklists its rows while holding the
user's row lock (lock()), which every refresh takes too: a refresh in flight
either finishes first, and its new row is blacklisted, or waits and is refused.
"""
import secrets
import time
from datetime import UTC, datetime

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework_simplejwt.exceptions import TokenBackendError
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.state import token_backend
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .devices import device_label
from .models import EndedSession

SESSION_CLAIMS = ("sid", "dev", "sat")
UNKNOWN_DEVICE = "Unknown device"


def lock(user_id):
    """Lock the user's row for the rest of the transaction and return it. Every
    token refresh and every session end takes it, so they run one at a time
    per account."""
    return User.objects.select_for_update().get(pk=user_id)


def user_agent(request):
    return request.META.get("HTTP_USER_AGENT", "") if request is not None else ""


def new_claims(request, signed_in=True):
    """Claims for a session starting now (or, signed_in=False, one being named
    at a refresh: its real sign-in time is unknown)."""
    claims = {"sid": secrets.token_hex(16), "dev": device_label(user_agent(request))}
    if signed_in:
        claims["sat"] = int(time.time())
    return claims


def claims_of(token):
    """The session claims a token (or decoded payload) carries; {} for none."""
    if not hasattr(token, "get") or not isinstance(token.get("sid"), str) or not token.get("sid"):
        return {}
    return {k: token.get(k) for k in SESSION_CLAIMS if token.get(k) is not None}


def stamp(refresh, claims):
    """Put the claims on a freshly issued refresh token. for_user() already
    recorded the token without them, so its OutstandingToken row is rewritten:
    the device list decodes that stored copy."""
    for key, value in claims.items():
        refresh[key] = value
    OutstandingToken.objects.filter(jti=refresh[jwt_settings.JTI_CLAIM]).update(token=str(refresh))


def payload_of(row):
    """A stored token's payload. Not verified: it is the server's own token,
    read from its own table, and only the claims are needed."""
    try:
        payload = token_backend.decode(row.token, verify=False)
    except TokenBackendError:
        return {}
    return payload if isinstance(payload, dict) else {}


def unexpired_rows(user, live_only):
    rows = OutstandingToken.objects.filter(user=user, expires_at__gt=timezone.now())
    if live_only:
        rows = rows.filter(blacklistedtoken__isnull=True)
    return rows


def blacklist(rows):
    BlacklistedToken.objects.bulk_create([BlacklistedToken(token=row) for row in rows], ignore_conflicts=True)


def is_ended(sid):
    return bool(sid) and EndedSession.objects.filter(sid=sid).exists()


def record_ended(user, sids):
    """Record sessions as ended (before any blacklisting), pruning rows that no
    token can outlive any more."""
    now = timezone.now()
    EndedSession.objects.filter(expires_at__lte=now).delete()
    expires_at = now + jwt_settings.REFRESH_TOKEN_LIFETIME
    EndedSession.objects.bulk_create(
        [EndedSession(user=user, sid=sid, expires_at=expires_at) for sid in sids], ignore_conflicts=True
    )


def _iso_from_epoch(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        return datetime.fromtimestamp(value, tz=UTC).isoformat()
    except (OverflowError, OSError, ValueError):
        return None


def live_sessions(user, current_sid):
    """The user's live sessions, current first, then most recently active.
    Unnamed (pre-naming) sessions are listed one per live row, with no id.
    Ended sessions are left out even if a row of theirs is still live."""
    sessions, seen = [], set(EndedSession.objects.filter(user=user).values_list("sid", flat=True))
    for row in unexpired_rows(user, live_only=True).order_by("-created_at", "-id"):
        payload = payload_of(row)
        sid = payload.get("sid") if isinstance(payload.get("sid"), str) else None
        if sid and sid in seen:
            continue
        if sid:
            seen.add(sid)
        device = payload.get("dev") if sid and isinstance(payload.get("dev"), str) else UNKNOWN_DEVICE
        sessions.append({
            "id": sid,
            "device": device,
            "signedInAt": _iso_from_epoch(payload.get("sat")) if sid else None,
            "lastActiveAt": row.created_at.isoformat() if row.created_at else None,
            "current": bool(sid) and sid == current_sid,
        })
    sessions.sort(key=lambda s: not s["current"])  # stable: keeps last-active order
    return sessions


def rows_by_session(user, live_only):
    """The user's unexpired token rows grouped by session id; rows of unnamed
    (pre-naming) sessions under None."""
    groups = {}
    for row in unexpired_rows(user, live_only).select_related("blacklistedtoken"):
        sid = payload_of(row).get("sid")
        groups.setdefault(sid if isinstance(sid, str) and sid else None, []).append(row)
    return groups


def is_live(row):
    return not hasattr(row, "blacklistedtoken")


def end(user, groups):
    """End sessions, given their rows ({sid: rows}, None for unnamed ones;
    blacklisted rows included). Records the named ones as ended before
    blacklisting any row. Call inside a transaction that holds lock(user.pk),
    so no refresh rotates meanwhile. Returns how
    many live sessions were ended (each unnamed live row counts as one)."""
    record_ended(user, [sid for sid in groups if sid])
    live = {sid: [row for row in rows if is_live(row)] for sid, rows in groups.items()}
    blacklist([row for rows in live.values() for row in rows])
    return sum(1 for sid, rows in live.items() if sid and rows) + len(live.get(None, []))

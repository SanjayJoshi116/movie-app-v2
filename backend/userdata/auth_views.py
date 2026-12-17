import hashlib
import io
import logging
import math
import secrets
import threading
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import User, update_last_login
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.core.files.base import ContentFile
from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    parser_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.utils import get_md5_hash_password

from . import sessions, tmdb_client
from .models import (
    AbandonedEntry,
    DismissedRecommendation,
    EpisodeProgress,
    FollowedCompany,
    FollowedPerson,
    HiddenSuggestion,
    LoginFailure,
    MutedTitle,
    Profile,
    RatingEntry,
    StreamingService,
    TMDBProfile,
    UserList,
    UserListItem,
    WatchlistEntry,
)
from .rewatch_views import remove_watches
from .signals import delete_avatar_on_commit, schedule_refresh
from .serializers import (
    LoginInputSerializer,
    PasswordInputSerializer,
    PasswordResetConfirmInputSerializer,
    PasswordResetRequestInputSerializer,
    RegisterSerializer,
    UndoChangeInputSerializer,
    UserProfileUpdateSerializer,
    UserSerializer,
    VerifyEmailConfirmInputSerializer,
)

MAX_AVATAR_BYTES = 5 * 1024 * 1024
ALLOWED_AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp"}
AVATAR_EXT_BY_FORMAT = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
AVATAR_MAX_PIXELS = 16_000_000
AVATAR_MAX_SIDE = 1024  # stored avatars are scaled down to fit this square

logger = logging.getLogger(__name__)

_FAILURE_TABLE = connection.ops.quote_name(LoginFailure._meta.db_table)


def _in_background(target):
    """Run `target` on a daemon thread. It must not touch the DB or the cache."""
    thread = threading.Thread(target=target, daemon=True)
    thread.start()
    return thread


def _mail_in_background(address, subject, message, what, user_pk):
    """Send one plain-text mail off the request thread (best-effort). Takes
    plain values only: the thread never touches the DB or the cache."""
    from django.core.mail import send_mail

    def send():
        try:
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[address],
                fail_silently=False,
            )
        except Exception:
            # Broad on purpose: the configured EMAIL_BACKEND varies by deploy
            # (console/SMTP/a 3rd-party API), each with its own exception types
            # (smtplib.SMTPException, socket/OSError, SDK-specific errors), and
            # the action this mail reports has already succeeded.
            logger.exception("Failed to send %s email to user %s", what, user_pk)

    return _in_background(send)


class LoginThrottle(AnonRateThrottle):
    scope = "login"


def _login_failure_key(username):
    # Hashed so raw usernames are never stored. Exact, as sign-in matches
    # usernames: folding case let failures on "Alice" lock out "alice".
    return hashlib.sha256(username.encode()).hexdigest()


def _failure_window():
    return timedelta(seconds=settings.LOGIN_FAILURE_WINDOW_SECONDS)


def _login_failure_state(key):
    """(count, seconds left in the window) for key; (0, 0) once it has passed.
    The DB clock decides, as it does when recording."""
    with connection.cursor() as cursor:
        cursor.execute(
            f"SELECT count, EXTRACT(EPOCH FROM window_start + %s - now()) FROM {_FAILURE_TABLE} "
            "WHERE key = %s AND window_start > now() - %s",
            [_failure_window(), key, _failure_window()],
        )
        row = cursor.fetchone()
    return (row[0], max(1, math.ceil(row[1]))) if row else (0, 0)


def _login_failures(key):
    return _login_failure_state(key)[0]


def _record_login_failure(username):
    """Count one failure for username, atomically, and return the new count.
    The window runs from its first failure: later failures never move it, and
    the first one after it has passed starts a new one. Concurrent upserts on
    one key serialize on its row, so a parallel burst counts every failure,
    and exactly one of them sees the count reach the limit."""
    key = _login_failure_key(username)
    window = _failure_window()
    with connection.cursor() as cursor:
        cursor.execute(
            f"INSERT INTO {_FAILURE_TABLE} AS f (key, count, window_start) VALUES (%s, 1, now()) "
            "ON CONFLICT (key) DO UPDATE SET "
            "count = CASE WHEN f.window_start <= now() - %s THEN 1 ELSE f.count + 1 END, "
            "window_start = CASE WHEN f.window_start <= now() - %s THEN now() ELSE f.window_start END "
            "RETURNING count",
            [key, window, window],
        )
        count = cursor.fetchone()[0]
        # Keeps the table at about the usernames failing within the last window.
        cursor.execute(f"DELETE FROM {_FAILURE_TABLE} WHERE window_start <= now() - %s", [window])
    if count == settings.LOGIN_FAILURE_LIMIT:
        _notify_locked(username)
    return count


def _notify_locked(username):
    """Mail the owner once per window when their username reaches the limit.
    The same lookup runs whether or not the account exists, and nothing it
    finds reaches the response: the send is off the request thread."""
    user = (
        User.objects.filter(username=username, is_active=True)
        .exclude(email="")
        .only("pk", "username", "email")
        .first()
    )
    if user is None:
        return
    _mail_in_background(
        user.email,
        "Sign-in to your CINE DB account is paused",
        f"Hi {user.username},\n\n"
        f"Someone entered a wrong password for your CINE DB account {user.username} "
        f"{settings.LOGIN_FAILURE_LIMIT} times, so signing in with it is paused for up to an hour.\n\n"
        "If this was you, you can wait, or reset your password to sign in straight away:\n"
        f"{settings.FRONTEND_URL}/forgot-password\n\n"
        "If it wasn't you, someone may be guessing your password. Resetting it "
        "lifts the pause and keeps your account safe.",
        "lockout notice",
        user.pk,
    )


def _clear_login_failures(key):
    LoginFailure.objects.filter(key=key).delete()


def _login_limited_response(key):
    """The 429 for a username at the per-username limit, or None. Shared by
    login and the password-gated account actions so they can't drift apart."""
    count, seconds_left = _login_failure_state(key)
    if count < settings.LOGIN_FAILURE_LIMIT:
        return None
    response = Response(
        {"detail": "Too many failed login attempts for this account. Try again later."},
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )
    response["Retry-After"] = str(seconds_left)
    return response


class RegisterThrottle(AnonRateThrottle):
    scope = "register"


class PasswordResetThrottle(AnonRateThrottle):
    scope = "password_reset"


class PasswordResetConfirmThrottle(AnonRateThrottle):
    """Separate from requesting a link, so a few rejected passwords on the
    confirm form don't use up the request allowance, or the reverse."""

    scope = "password_reset_confirm"


class TokenSessionThrottle(AnonRateThrottle):
    """Token refresh and logout. Set as the views' *only* throttle, replacing
    the defaults: under the shared anon 300/day bucket, ~12 users behind one NAT
    refreshing hourly ran it dry and got logged out. Anon-based on purpose:
    these views set authentication_classes=(), so request.user is always
    anonymous and the key is the client IP either way."""

    scope = "token_refresh"


def _lifetime_text(seconds, unit_seconds, unit):
    """A link timeout as a mail states it ("3 days"), read from the setting
    that enforces it, so the two can't drift apart."""
    n = seconds // unit_seconds
    return f"{n} {unit}{'' if n == 1 else 's'}"


def _reset_link_lifetime():
    return _lifetime_text(settings.PASSWORD_RESET_TIMEOUT, 3600, "hour")


def _reset_url(user):
    """The password-reset link for `user`, bound to its current password hash."""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f"{settings.FRONTEND_URL}/reset-password/{uid}/{default_token_generator.make_token(user)}"


INVITE_SUBJECT = "Your CINE DB account is ready"


def _invite_message(user):
    """The body of `create_account --invite`'s mail: the account's reset link
    as a "set your password" link, and the way in once it has expired."""
    return (
        f"Hi {user.username},\n\n"
        "An account was created for you on CINE DB. Choose your password here:\n"
        f"{_reset_url(user)}\n\n"
        f"This link works for {_reset_link_lifetime()}. After that, use "
        f"\"Forgot password?\" on {settings.FRONTEND_URL}/login with this address "
        "to get a new one.\n\n"
        "If you weren't expecting this, you can ignore this email."
    )


def _load_signed(token, salt, max_age, str_keys):
    """The payload of a signed link token whose signature and age hold, with an
    int "u" (account id) and a non-empty string under each of `str_keys`; else
    None. SignatureExpired is a BadSignature."""
    try:
        data = signing.loads(token, salt=salt, max_age=max_age)
    except signing.BadSignature:
        return None
    if not isinstance(data, dict):
        return None
    user_pk = data.get("u")
    if isinstance(user_pk, bool) or not isinstance(user_pk, int):
        return None
    if not all(isinstance(data.get(k), str) and data.get(k) for k in str_keys):
        return None
    return data


def _tokens_for_user(user, request, claims=None):
    """A token pair for user, as one named session (sessions.py): new claims
    from the request's user agent, or `claims` to continue an existing session
    (a password change keeps the session it was made from)."""
    refresh = RefreshToken.for_user(user)
    sessions.stamp(refresh, claims or sessions.new_claims(request))
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def _current_sid(request):
    """The session the request comes from, from its access token's claims."""
    return sessions.claims_of(request.auth).get("sid")


def _revoke_all_refresh_tokens(user):
    """Blacklist every refresh token ever issued to user, rotated ones included.

    Defense in depth since fix-password-revoke-race: the primary guard is the
    CHECK_REVOKE_TOKEN password claim, which SafeTokenRefreshSerializer and
    JWTAuthentication check on every use, so a token this snapshot misses
    still dies. This keeps the blacklist table consistent with what's revoked.

    Relies on simplejwt >= 5.5.0 recording
    rotated refresh tokens as outstanding — older versions would miss them.

    Only live, not-yet-blacklisted tokens: expired ones already fail validation,
    and expired rows pile up between the startup flushexpiredtokens runs, so a
    per-row loop over the whole history grew without bound. Two queries regardless of history;
    ignore_conflicts covers a concurrent logout blacklisting one of them.
    """
    live = OutstandingToken.objects.filter(
        user=user, expires_at__gt=timezone.now(), blacklistedtoken__isnull=True,
    )
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=t) for t in live], ignore_conflicts=True,
    )


SESSION_ENDED = "This session was signed out from another device."


class SafeTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            with transaction.atomic():
                return self._validate(attrs)
        except User.DoesNotExist:
            raise InvalidToken("No account found for this token.") from None

    def _validate(self, attrs):
        """Runs in one transaction holding the user's row lock (taken in
        _check_password_claim). Ending a session takes the same lock, so an end
        and a rotation never interleave: a refresh that waited for an end sees
        it below, and an end that waited for a refresh finds (and blacklists)
        the token it recorded."""
        token = self.token_class(attrs["refresh"])
        self._check_password_claim(token)
        raw, sid = self._name_session(token, attrs["refresh"])
        if sessions.is_ended(sid):
            raise InvalidToken(SESSION_ENDED)
        return super().validate({**attrs, "refresh": raw})

    def _name_session(self, token, raw):
        """(raw token, session id). A token from before sessions were named
        gets its claims now (no sign-in time, the label of the device
        refreshing), re-signed with the same jti, so the stock rotation
        carries them on."""
        if token.get("sid"):
            return raw, token["sid"]
        for key, value in sessions.new_claims(self.context.get("request"), signed_in=False).items():
            token[key] = value
        return str(token), token["sid"]

    def _check_password_claim(self, token):
        """Reject a refresh token minted under a since-changed password.

        Stock simplejwt checks CHECK_REVOKE_TOKEN's claim only on access tokens.
        Without this, a refresh that passed the blacklist check just before a
        password change could record its rotated token after the revoke snapshot
        and keep rotating forever. Runs before super() so a stale token is never
        rotated or recorded. A missing claim (pre-rollout token) is rejected too.
        """
        user = sessions.lock(token[jwt_settings.USER_ID_CLAIM])
        if token.get(jwt_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
            raise InvalidToken("Password changed; sign in again.")


class SafeTokenRefreshView(TokenRefreshView):
    serializer_class = SafeTokenRefreshSerializer
    throttle_classes = (TokenSessionThrottle,)


# ── Email verification (verify-email) ────────────────────────────────────────
# Soft: an unverified address never blocks sign-in or any feature.

EMAIL_VERIFY_SALT = "userdata.verify-email"
VERIFY_LINK_INVALID = "This link is invalid or has expired."


class VerifyEmailSendThrottle(UserRateThrottle):
    scope = "verify_email_send"


class VerifyEmailConfirmThrottle(AnonRateThrottle):
    scope = "verify_email_confirm"


def _verification_token(user_pk, address):
    """Signed and timestamped, carrying the account and the address it was
    sent to. Not default_token_generator: that hash covers the password and
    the last sign-in, so signing in would end the link."""
    return signing.dumps({"u": user_pk, "e": address}, salt=EMAIL_VERIFY_SALT)


def _user_for_verification_token(token):
    """The account a confirmation token verifies, or None for every token
    that can't be used: bad signature, older than EMAIL_VERIFY_TIMEOUT,
    account gone or inactive, or its address changed since (compared without
    case), which is what ends a link for a previous address. The row is
    locked (call inside transaction.atomic()), so an address change can't
    commit between this check and the flag update."""
    data = _load_signed(token, EMAIL_VERIFY_SALT, settings.EMAIL_VERIFY_TIMEOUT, ("e",))
    if data is None:
        return None
    user = User.objects.select_for_update().filter(pk=data["u"], is_active=True).first()
    if user is None or (user.email or "").lower() != data["e"].lower():
        return None
    return user


def _send_verification(user_pk, username, address):
    """Mail the confirmation link to `address` (best-effort, off the request
    thread). Plain values only: called on commit, after the request's objects
    may have moved on."""
    url = f"{settings.FRONTEND_URL}/verify-email/{_verification_token(user_pk, address)}"
    _mail_in_background(
        address,
        "Confirm your CINE DB email address",
        f"Hi {username},\n\n"
        "Open the link below and press the button to confirm that this address "
        f"belongs to your CINE DB account:\n{url}\n\n"
        f"This link works for {_lifetime_text(settings.EMAIL_VERIFY_TIMEOUT, 86400, 'day')}.\n\n"
        "If you didn't create a CINE DB account or change its email, you can ignore this message.",
        "email verification",
        user_pk,
    )


def _queue_verification(user):
    """Mail a confirmation link to the user's address once the transaction
    commits (nothing for a blank address). Every path that gives an account a
    different address calls this, after _mark_email_unverified."""
    if user.email:
        user_pk, username, address = user.pk, user.username, user.email
        transaction.on_commit(lambda: _send_verification(user_pk, username, address))


def _set_email_verified(user, verified):
    """The flag alone, without loading the profile row; the user's cached
    profile (if loaded) follows. No row means unverified, so marking
    unverified never creates one."""
    updated = Profile.objects.filter(user=user, email_verified=not verified).update(email_verified=verified)
    if verified and not updated:
        Profile.objects.get_or_create(user=user, defaults={"email_verified": True})
    cached = user._state.fields_cache.get("profile")
    if cached is not None:
        cached.email_verified = verified


def _mark_email_unverified(user):
    _set_email_verified(user, False)


def _mark_email_verified(user):
    _set_email_verified(user, True)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([VerifyEmailSendThrottle])
def verify_email_send(request):
    user = request.user
    if not user.email:
        return Response(
            {"detail": "Add an email address to your account first."}, status=status.HTTP_400_BAD_REQUEST
        )
    if Profile.objects.filter(user=user, email_verified=True).exists():
        return Response({"detail": "This email address is already verified."}, status=status.HTTP_400_BAD_REQUEST)
    _send_verification(user.pk, user.username, user.email)
    return Response({"detail": "Confirmation link sent."})


@api_view(["POST"])
@authentication_classes([])  # people open mail on another device
@permission_classes([AllowAny])
@throttle_classes([VerifyEmailConfirmThrottle])
def verify_email_confirm(request):
    body = VerifyEmailConfirmInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    with transaction.atomic():
        user = _user_for_verification_token(body.validated_data["token"])
        if user is None:
            # One answer for every unusable link; it never says why.
            return Response({"detail": VERIFY_LINK_INVALID}, status=status.HTTP_400_BAD_REQUEST)
        _mark_email_verified(user)
    return Response({"detail": "Email address verified."})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetThrottle])
def password_reset_request(request):
    body = PasswordResetRequestInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    email = body.validated_data["email"].strip()
    if not email:
        return Response({"detail": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

    # Every active account on the address gets its own link: accounts from
    # before registration enforced unique emails can share one. Inactive and
    # password-less accounts get none, as in Django's PasswordResetForm.
    for user in User.objects.filter(email__iexact=email, is_active=True):
        if not user.has_usable_password():
            continue
        message = (
            f"Hi {user.username},\n\n"
            f"Click the link below to reset your password:\n{_reset_url(user)}\n\n"
            f"This link expires in {_reset_link_lifetime()}.\n\n"
            f"If you didn't request this, you can ignore this email."
        )
        # Off the request thread: waiting for the mail server only on the
        # registered-email path would make response time reveal account existence.
        _mail_in_background(user.email, "Reset your CINE DB password", message, "password reset", user.pk)
    # The same answer whether zero, one or several accounts matched.
    return Response({"detail": "If that email is registered, a reset link has been sent."})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetConfirmThrottle])
def password_reset_confirm(request):
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjangoValidationError
    from django.utils.http import urlsafe_base64_decode
    from django.utils.encoding import force_str

    body = PasswordResetConfirmInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    uid = body.validated_data["uid"]
    token = body.validated_data["token"]
    new_password = body.validated_data["new_password"]

    if not uid or not token or not new_password:
        return Response({"detail": "uid, token, and new_password are required."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id)
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        return Response({"detail": "Invalid reset link."}, status=status.HTTP_400_BAD_REQUEST)

    if not default_token_generator.check_token(user, token):
        return Response({"detail": "Reset link is invalid or has expired."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

    # All or nothing: a failure leaves the old password (so the link still
    # works) rather than a new password with the old sessions on record.
    with transaction.atomic():
        # Re-read under the row lock and check the token again: an address
        # change committed since the first check makes it fail here, so the
        # address marked verified below is the one the link was mailed to
        # (Django's reset token covers the email address).
        # An account deleted since the first lookup is no account to reset.
        user = User.objects.select_for_update().filter(pk=user.pk).first()
        if user is None or not default_token_generator.check_token(user, token):
            return Response({"detail": "Reset link is invalid or has expired."}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)
        # Only the password: a full save would revert a profile edit committed
        # by a writer that doesn't take this lock.
        user.save(update_fields=["password"])
        # Using the link proves the same mailbox access as the confirm link.
        if user.email:
            _mark_email_verified(user)
        # Whoever triggered the reset may be locking out an attacker: end every
        # existing session (at its next refresh) along with the old password.
        _revoke_all_refresh_tokens(user)
        # Someone else's guessing may have locked this username; the new password
        # must work straight away.
        _clear_login_failures(_login_failure_key(user.username))
    return Response({"detail": "Password reset successfully."})


EMAIL_TAKEN = "An account with this email already exists."


def _email_taken_under_lock(email, exclude_pk=None):
    """Re-check an email's uniqueness with writers of that address serialized.

    auth_user.email has no unique index (older accounts may already share
    one), so the serializers' check alone races: two requests for the same new
    address can both pass it. A transaction-scoped advisory lock on the
    upper-cased address (the fold email__iexact compares with on PostgreSQL)
    makes the second wait and then see the first's row.
    Call inside transaction.atomic(); PostgreSQL only.
    """
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(hashtext(upper(%s)))", [email])
    others = User.objects.filter(email__iexact=email)
    if exclude_pk is not None:
        others = others.exclude(pk=exclude_pk)
    return others.exists()


REGISTRATION_CLOSED = "Registration is closed on this server."


@api_view(["GET"])
@permission_classes([AllowAny])
@authentication_classes([])
@throttle_classes([])  # asked on every signed-out page load; one NAT would drain the anon bucket
def auth_config(request):
    """The public configuration signed-out pages need, read at run time so a
    restart changes it without a frontend rebuild. A constant: nothing from
    the request, no database."""
    return Response({"registration": settings.REGISTRATION})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def register(request):
    # Before the serializer, so a closed server says nothing about which
    # usernames or emails are taken. The throttle above still runs.
    if settings.REGISTRATION == "closed":
        return Response({"detail": REGISTRATION_CLOSED}, status=status.HTTP_403_FORBIDDEN)
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    email = serializer.validated_data.get("email") or ""
    try:
        with transaction.atomic():
            if email and _email_taken_under_lock(email):
                return Response({"email": [EMAIL_TAKEN]}, status=status.HTTP_400_BAD_REQUEST)
            user = serializer.save()
            # After commit, off the request: a mail failure never fails sign-up.
            _queue_verification(user)
    except IntegrityError:
        return Response({"detail": "Username is already taken."}, status=status.HTTP_400_BAD_REQUEST)
    tokens = _tokens_for_user(user, request)
    return Response(
        {"user": UserSerializer(user).data, **tokens},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    from django.contrib.auth import authenticate

    body = LoginInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    username = body.validated_data["username"]
    password = body.validated_data["password"]
    # Per-username limit across all IPs, checked before the password so a
    # distributed guesser learns nothing once it trips (existing or not).
    failure_key = _login_failure_key(username)
    limited = _login_limited_response(failure_key)
    if limited:
        return limited
    user = authenticate(username=username, password=password)
    if user is None:
        _record_login_failure(username)
        return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)
    # The right password ends this username's failure run, as a reset does.
    _clear_login_failures(failure_key)
    # As Django's own login does: last_login is part of the reset-token hash,
    # so signing in ends any reset link mailed before.
    update_last_login(None, user)
    tokens = _tokens_for_user(user, request)
    return Response({"user": UserSerializer(user).data, **tokens})


def _password_gate(request):
    """The body's password for a password-gated action (account deletion,
    clearing the library): None when it matches, else the refusal. Shares the
    per-username limit with login, so a stolen session can't guess here
    without bound, and checks setter-less: user.check_password() would rehash
    and commit outside the caller's transaction."""
    body = PasswordInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    password = body.validated_data["password"]
    limited = _login_limited_response(_login_failure_key(request.user.username))
    if limited:
        return limited
    if not password or not check_password(password, request.user.password):
        if password:
            _record_login_failure(request.user.username)
        return Response({"detail": "Incorrect password."}, status=status.HTTP_400_BAD_REQUEST)
    return None


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def delete_account(request):
    refused = _password_gate(request)
    if refused:
        return refused
    failure_key = _login_failure_key(request.user.username)
    # Read before the account (and its TMDB profile) is gone; revoke only after
    # the deletion, in the background, so a slow TMDB can never stop it.
    session_id = TMDBProfile.objects.filter(user=request.user).values_list("session_id", flat=True).first()
    user_id = request.user.id
    with transaction.atomic():
        request.user.delete()
        # The username is free again: whoever registers it next must not
        # inherit this account's failed attempts (a rename clears it too).
        _clear_login_failures(failure_key)
    if session_id:
        tmdb_client.revoke_in_background(user_id, session_id)
    return Response(status=status.HTTP_204_NO_CONTENT)


def _raw_delete(rows):
    """One DELETE, no per-row signals or cascade collection: safe only for
    models nothing references (list items go before their lists).
    test_clear_library pins that."""
    return rows._raw_delete(rows.db)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def clear_library(request):
    """Empty every library collection in one transaction, keeping the
    account, profile, TMDB connection and sessions. POST, not DELETE: the body
    carries the password, which some proxies drop from a DELETE. Ratings sent
    to TMDB stay there: one bounded call per rating can't run in a request."""
    refused = _password_gate(request)
    if refused:
        return refused
    user = request.user
    with transaction.atomic():
        watched, rewatches = remove_watches(user.id)
        removed = {
            "watched": watched,
            "rewatches": rewatches,
            "watchlist": _raw_delete(WatchlistEntry.objects.filter(user=user)),
            "ratings": _raw_delete(RatingEntry.objects.filter(user=user)),
            "listItems": _raw_delete(UserListItem.objects.filter(user_list__user=user)),
            "lists": _raw_delete(UserList.objects.filter(user=user)),
            "followed": _raw_delete(FollowedPerson.objects.filter(user=user)),
            "followedStudios": _raw_delete(FollowedCompany.objects.filter(user=user)),
            "services": _raw_delete(StreamingService.objects.filter(user=user)),
            "episodeProgress": _raw_delete(EpisodeProgress.objects.filter(user=user)),
            "didntFinish": _raw_delete(AbandonedEntry.objects.filter(user=user)),
            "muted": _raw_delete(MutedTitle.objects.filter(user=user)),
            "dismissed": _raw_delete(DismissedRecommendation.objects.filter(user=user)),
            "hiddenPeople": _raw_delete(HiddenSuggestion.objects.filter(user=user)),
        }
        if any(removed.values()):
            # One refresh on commit, never one per removed row.
            schedule_refresh(user.id)
    return Response(removed)


# ── Signed-in devices (signed-in-devices) ────────────────────────────────────
# An ended session stops at its next refresh, so its access token keeps working
# up to ACCESS_TOKEN_LIFETIME (60 min), as after a password change.

def _needs_named_session():
    """A 401 for an access token from before sessions were named. The client
    then refreshes, which names the session (SafeTokenRefreshSerializer), and
    retries with an access token that carries its id. Without it, this device
    couldn't be marked current or told apart from the others."""
    return Response(
        {"detail": "This sign-in needs renewing.", "code": "session_unnamed"},
        status=status.HTTP_401_UNAUTHORIZED,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_sessions(request):
    current = _current_sid(request)
    if current is None:
        return _needs_named_session()
    return Response({"sessions": sessions.live_sessions(request.user, current)})


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def end_session(request, sid):
    if sid == _current_sid(request):
        return Response({"detail": "Use Sign out to end this device's session."}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        sessions.lock(request.user.pk)
        rows = sessions.rows_by_session(request.user, live_only=False).get(sid)
        if not rows:
            return Response({"detail": "No such session."}, status=status.HTTP_404_NOT_FOUND)
        sessions.end(request.user, {sid: rows})
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def end_other_sessions(request):
    current = _current_sid(request)
    if current is None:
        return _needs_named_session()
    with transaction.atomic():
        sessions.lock(request.user.pk)
        # Every unexpired row, blacklisted ones included: a session mid-rotation
        # has its old row blacklisted and its new one not yet written.
        groups = sessions.rows_by_session(request.user, live_only=False)
        ended = sessions.end(request.user, {sid: rows for sid, rows in groups.items() if sid != current})
    return Response({"ended": ended})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def profile(request):
    if request.method == "GET":
        return Response(UserSerializer(request.user).data)

    # A current_password is checked against the same per-username limit as
    # login (before it is verified), and a wrong one counts toward it. Edits
    # that send no password are unaffected.
    failure_key = _login_failure_key(request.user.username)
    if isinstance(request.data, dict) and request.data.get("current_password"):
        limited = _login_limited_response(failure_key)
        if limited:
            return limited
    serializer = UserProfileUpdateSerializer(data=request.data, context={"request": request})
    if not serializer.is_valid():
        if serializer.password_rejected:
            _record_login_failure(request.user.username)
        raise ValidationError(serializer.errors)
    data = serializer.validated_data

    user = request.user
    old_email = user.email
    old_username = user.username
    new_email = data.get("email") or ""
    email_changed = bool(new_email) and new_email.lower() != (old_email or "").lower()
    # Only what this update changes: request.user was read at authentication,
    # and a full save would put back anything committed since, a password
    # reset's new hash included.
    changed = [f for f in ("first_name", "last_name", "username", "email") if f in data]
    for field in changed:
        setattr(user, field, data[field])
    if data.get("new_password"):
        user.set_password(data["new_password"])
        changed.append("password")
    try:
        # The serializer's uniqueness check can't see a concurrent rename that
        # commits first; the DB constraint can. atomic() keeps the connection
        # usable after the failed INSERT/UPDATE.
        with transaction.atomic():
            if email_changed and _email_taken_under_lock(new_email, exclude_pk=user.pk):
                return Response({"email": [EMAIL_TAKEN]}, status=status.HTTP_400_BAD_REQUEST)
            if changed:
                user.save(update_fields=changed)
            # The hash in force after this update (a new one when it also
            # changed the password): the notices' "this wasn't me" links are
            # bound to it, so they end with the next password change. Read
            # from the row otherwise: request.user's copy predates a reset
            # committed since authentication.
            password_hash = (
                user.password
                if "password" in changed
                else User.objects.filter(pk=user.pk).values_list("password", flat=True).first()
            )
            if (user.email or "").lower() != (old_email or "").lower():
                # A different address (blank included) is unconfirmed again, in
                # the same transaction; a case-only change keeps its state.
                _mark_email_unverified(user)
                _queue_verification(user)
            if old_email and user.email.lower() != old_email.lower():
                # After commit and off the request thread: a stalled mail
                # server must not keep the token revoke/reissue below from running.
                username, user_pk = user.username, user.pk
                transaction.on_commit(lambda: _notify_email_changed(user_pk, username, old_email, password_hash))
            if user.username != old_username:
                # The old name is free again, as after a deletion.
                _clear_login_failures(failure_key)
            if old_email and user.username != old_username:
                # To the address on file before this update, so a rename plus
                # an email change made with a stolen token still reaches the owner.
                new_username, user_pk = user.username, user.pk
                transaction.on_commit(
                    lambda: _notify_username_changed(user_pk, old_username, new_username, old_email, password_hash)
                )
    except IntegrityError:
        return Response(
            {"username": ["This username is already taken."]}, status=status.HTTP_400_BAD_REQUEST
        )
    body = dict(UserSerializer(user).data)
    if data.get("new_password"):
        # Revoke first, then issue the fresh pair, so this session survives
        # while every other session ends at its next refresh.
        _revoke_all_refresh_tokens(user)
        # Same session (id, label, sign-in time) as the request's, unless that
        # one was ended from another device: then a new one, since the ended
        # id would refuse the first refresh. Proving the password signs in.
        claims = sessions.claims_of(request.auth)
        if sessions.is_ended(claims.get("sid")):
            claims = None
        body.update(_tokens_for_user(user, request, claims))
    return Response(body)


# ── "This wasn't me" links in change notices (undo-account-change) ───────────

UNDO_CHANGE_SALT = "userdata.undo-change"
UNDO_LINK_INVALID = "This link is invalid or has expired."


class UndoChangeThrottle(AnonRateThrottle):
    scope = "undo_change"


def _password_digest(password_hash):
    """What an undo token carries of the password hash: keyed, so the link
    (signed, not encrypted) gives away nothing about the hash itself."""
    return salted_hmac(UNDO_CHANGE_SALT, password_hash).hexdigest()


def _undo_token(user_pk, address, password_hash):
    """Signed and timestamped: the account, the address the notice goes to,
    and the password in force when it was sent. Using the link replaces the
    password, so it works once, and any other password change ends it too."""
    return signing.dumps(
        {"u": user_pk, "e": address, "p": _password_digest(password_hash)}, salt=UNDO_CHANGE_SALT
    )


def _undo_token_data(token):
    """(user id, address, password digest) of a token whose signature and age
    hold, else None. Whether it still matches the account is checked under the
    row lock in undo_change."""
    data = _load_signed(token, UNDO_CHANGE_SALT, settings.UNDO_CHANGE_TIMEOUT, ("e", "p"))
    return None if data is None else (data["u"], data["e"], data["p"])


def _undo_paragraph(user_pk, address, password_hash):
    """The closing paragraph both notices share: the link and how long it works."""
    url = f"{settings.FRONTEND_URL}/undo-change/{_undo_token(user_pk, address, password_hash)}"
    return (
        "If you didn't do this, someone else knows your password. Open the link below and "
        "press the button: it puts this address back on the account, signs every device out, "
        f"and mails you a link to set a new password.\n{url}\n\n"
        f"The link works for {_lifetime_text(settings.UNDO_CHANGE_TIMEOUT, 86400, 'day')}, "
        "and until the password is next changed."
    )


def _notify_email_changed(user_pk, username, old_email, password_hash):
    """Tell the previous address its account email changed (best-effort; the
    change already succeeded and is never reported as failed because of this)."""
    _mail_in_background(
        old_email,
        "Your CINE DB email was changed",
        f"Hi {username},\n\n"
        "The email address on your CINE DB account was just changed from this "
        "address to a new one.\n\n"
        + _undo_paragraph(user_pk, old_email, password_hash),
        "email-change notice",
        user_pk,
    )


def _notify_username_changed(user_pk, old_username, new_username, address, password_hash):
    """Tell the account's address its username changed (best-effort, like
    _notify_email_changed)."""
    _mail_in_background(
        address,
        "Your CINE DB username was changed",
        "Hi,\n\n"
        f"The username on your CINE DB account was just changed from {old_username} "
        f"to {new_username}. Use the new username to sign in.\n\n"
        + _undo_paragraph(user_pk, address, password_hash),
        "username-change notice",
        user_pk,
    )


@api_view(["POST"])
@authentication_classes([])  # the owner may be signed out everywhere
@permission_classes([AllowAny])
@throttle_classes([UndoChangeThrottle])
def undo_change(request):
    """Secure an account for the address a change notice went to: restore that
    address, replace the password with one nobody knows, end every session and
    mail a reset link there. One transaction: all of it or none."""
    body = UndoChangeInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    invalid = Response({"detail": UNDO_LINK_INVALID}, status=status.HTTP_400_BAD_REQUEST)
    data = _undo_token_data(body.validated_data["token"])
    if data is None:
        return invalid
    user_pk, address, digest = data
    # Usable and random, not unusable: the reset flow skips accounts without a
    # usable password, which would lock the owner out too. Hashed before the
    # row lock, which token refreshes wait on.
    new_password_hash = make_password(secrets.token_urlsafe(32))
    with transaction.atomic():
        # The address lock before the row lock, the order profile updates take
        # them in, or the two could deadlock. One address per account: if
        # another account took it meanwhile, this one ends up with none.
        # Either way the intruder's address is gone.
        taken = _email_taken_under_lock(address, exclude_pk=user_pk)
        user = User.objects.select_for_update().filter(pk=user_pk, is_active=True).first()
        # The password in force when the notice was sent: a used link, or any
        # password change since, no longer matches.
        if user is None or not constant_time_compare(digest, _password_digest(user.password)):
            return invalid
        restored = "" if taken else address
        fields = ["password"]
        if user.email != restored:
            user.email = restored
            fields.append("email")
        # The new hash also ends every refresh and access token (password claim).
        user.password = new_password_hash
        user.save(update_fields=fields)
        if restored:
            # The link reached this mailbox: the address is proven (verify-email).
            _mark_email_verified(user)
        else:
            _mark_email_unverified(user)
        _revoke_all_refresh_tokens(user)
        _clear_login_failures(_login_failure_key(user.username))
        # Made after the password was replaced (reset tokens are bound to the
        # hash), and mailed straight to the proven mailbox, which may no
        # longer be the account's address.
        reset_url = _reset_url(user)
        message = (
            f"Hi {user.username},\n\n"
            "Your CINE DB account was secured: its password was replaced and every device was signed out.\n\n"
            f"Set a new password with the link below, then sign in as {user.username}:\n{reset_url}\n\n"
            f"This link expires in {_reset_link_lifetime()}."
            + (" After that, use \"Forgot password?\" on the sign-in page with this address." if restored else "")
        )
        secured_pk = user.pk
        transaction.on_commit(lambda: _mail_in_background(
            address, "Set a new CINE DB password", message, "account-secured reset", secured_pk,
        ))
    # Generic: never says which address, or whether one was restored.
    return Response({"detail": "Your account is secured. Check your inbox for a link to set a new password."})


def _reencode_avatar(file, image_format):
    """Decode and re-save the upload in its own format, so EXIF (GPS, camera
    serial, timestamps) and anything else embedded is dropped. The EXIF
    orientation is applied to the pixels first, so the photo still displays
    upright. Animated images keep their first frame. The result is scaled down
    to fit AVATAR_MAX_SIDE, before the transpose, which copies the image."""
    file.seek(0)
    with Image.open(file) as img:
        icc_profile = img.info.get("icc_profile")
        bound = (AVATAR_MAX_SIDE, AVATAR_MAX_SIDE)
        if image_format == "JPEG":
            img.draft(img.mode, bound)  # decode at a reduced scale where JPEG allows
        img.thumbnail(bound)
        img = ImageOps.exif_transpose(img)
        if image_format == "JPEG" and img.mode not in ("RGB", "L", "CMYK"):
            img = img.convert("RGB")
        elif image_format == "WEBP" and img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA")
        out = io.BytesIO()
        options = {"quality": 90} if image_format in ("JPEG", "WEBP") else {}
        if icc_profile:
            options["icc_profile"] = icc_profile
        img.save(out, format=image_format, **options)
    return out.getvalue()


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser])
def avatar(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)

    if request.method == "DELETE":
        with transaction.atomic():
            # Locked like a replace, so it can't race one into an orphan.
            locked = Profile.objects.select_for_update().get(pk=profile.pk)
            if locked.avatar:
                old_name = locked.avatar.name
                locked.avatar = None
                locked.save()
                delete_avatar_on_commit(old_name)
        request.user.profile = locked  # the response reads the row just saved
        return Response(UserSerializer(request.user).data)

    file = request.FILES.get("avatar")
    if not file:
        return Response({"detail": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)
    if file.content_type not in ALLOWED_AVATAR_TYPES:
        return Response(
            {"detail": "Unsupported image type. Use JPEG, PNG, or WebP."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if file.size > MAX_AVATAR_BYTES:
        return Response({"detail": "Image must be smaller than 5MB."}, status=status.HTTP_400_BAD_REQUEST)
    invalid = Response({"detail": "File is not a valid image."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        with Image.open(file) as img:
            # Pillow raises DecompressionBombError only above 2x MAX_IMAGE_PIXELS
            # and merely warns between 1x and 2x; reject that band too. An
            # explicit check rather than warnings.catch_warnings(), which mutates
            # process-global state and isn't thread-safe.
            if img.width * img.height > Image.MAX_IMAGE_PIXELS:
                return invalid
            # Far below the decoder limit: a few-hundred-KB single-colour PNG
            # of ~90M px decodes to several hundred MB. Checked from the header,
            # before any pixels are decoded.
            if img.width * img.height > AVATAR_MAX_PIXELS:
                return Response(
                    {"detail": "Image is too large. Use one under 16 megapixels."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            image_format = img.format
            img.verify()
        file.seek(0)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError, ValueError, IndexError):
        # DecompressionBombError isn't an OSError. Several Pillow plugins raise
        # SyntaxError/ValueError on malformed headers or chunks during verify(),
        # and PNG verify() raises IndexError on a file with no IDAT chunk.
        return invalid
    # The stored extension (and so the served Content-Type) comes from the
    # decoded format, never the client's filename — `x.html` that decodes as a
    # PNG polyglot must not be served back as text/html on our origin.
    ext = AVATAR_EXT_BY_FORMAT.get(image_format)
    if ext is None:
        return Response(
            {"detail": "Unsupported image type. Use JPEG, PNG, or WebP."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        data = _reencode_avatar(file, image_format)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError, ValueError, IndexError):
        # verify() doesn't decode pixels; a truncated or corrupt body fails here.
        return invalid
    file = ContentFile(data, name=f"avatar.{ext}")

    # The old file goes only after the new one is stored and the row committed,
    # so a failed replace leaves the current photo in place and served.
    locked = None
    try:
        with transaction.atomic():
            # Locked, so a concurrent upload waits and then sees this one's
            # file as its old one, instead of both deleting the same old file
            # and orphaning one new file. Decoding stays outside the lock.
            locked = Profile.objects.select_for_update().get(pk=profile.pk)
            old_name = locked.avatar.name if locked.avatar else ""
            locked.avatar = file
            locked.save()  # stores the file first, then the row
            if old_name != locked.avatar.name:
                delete_avatar_on_commit(old_name)
    except Exception:
        # Broad on purpose, and re-raised: storage and DB errors both land
        # here, and either way the newly written file must not be orphaned.
        # `locked` is None if the lock itself failed: nothing new was stored.
        if locked is not None and locked.avatar._committed and locked.avatar.name != old_name:
            locked.avatar.storage.delete(locked.avatar.name)
        raise
    request.user.profile = locked  # the response reads the row just saved
    return Response(UserSerializer(request.user).data)

import math
import re
from datetime import UTC, datetime, timedelta

from django.contrib.auth.hashers import check_password
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from . import library_limits
from .models import (
    MEDIA_TYPES, NOTE_MAX_LENGTH, AbandonedEntry, DismissedRecommendation, FollowedPerson, MutedTitle, Rewatch,
    WatchlistEntry, WatchedEntry, RatingEntry, StreamingService, UserList,
    UserListItem,
)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ("username", "email", "password")

    def validate(self, data):
        # Object level, so the password is checked against the new account's
        # username and email too (UserAttributeSimilarityValidator).
        data = super().validate(data)
        candidate = User(username=data.get("username", ""), email=data.get("email") or "")
        try:
            validate_password(data["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return data

    def validate_email(self, value):
        # Django's built-in User.email has no unique=True, so nothing stops duplicate
        # registrations by default -- a second account with the same email makes
        # password_reset_request's User.objects.get(email__iexact=...) raise
        # MultipleObjectsReturned and 500 instead of sending a reset link.
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
        )


class UserSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()
    email_verified = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "is_staff", "avatar_url", "email_verified")

    def get_email_verified(self, obj):
        # False without a profile row: rows are created lazily.
        profile = getattr(obj, "profile", None)
        return bool(profile and profile.email_verified)

    def get_avatar_url(self, obj):
        profile = getattr(obj, "profile", None)
        if profile and profile.avatar:
            return profile.avatar.url
        return None


class UserProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, allow_blank=True, required=False)
    last_name = serializers.CharField(max_length=150, allow_blank=True, required=False)
    # Same rules as User.username/User.email, which this plain Serializer doesn't inherit.
    username = serializers.CharField(max_length=150, required=False, validators=[UnicodeUsernameValidator()])
    # Blank is allowed: registration accepts accounts without an email, and the
    # profile form resubmits the email on every save.
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True)
    current_password = serializers.CharField(write_only=True, required=False)
    new_password = serializers.CharField(write_only=True, required=False)

    password_rejected = False
    _password_ok = None  # verified once per update, however many gated fields

    def validate_username(self, value):
        user = self.context["request"].user
        if User.objects.exclude(pk=user.pk).filter(username=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_email(self, value):
        user = self.context["request"].user
        # No email is never a conflict: email__iexact="" would match every
        # other account without one. Clearing it still needs the password (validate()).
        if not value:
            return ""
        # Skip the check on an unchanged resubmit: legacy accounts from before
        # registration enforced uniqueness may share an email, and they'd
        # otherwise be unable to save any profile edit at all.
        if value.lower() == (user.email or "").lower():
            return value
        if User.objects.exclude(pk=user.pk).filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def _require_current_password(self, data, purpose):
        if not data.get("current_password"):
            raise serializers.ValidationError({"current_password": f"Required to change {purpose}."})
        if self._password_ok is None:
            # The plain hasher check, not user.check_password(): that one re-hashes
            # and saves when the hasher's parameters changed, outside the view's
            # transaction, which changes the session's token claim even when
            # this update then fails.
            self._password_ok = check_password(data["current_password"], self.context["request"].user.password)
        if not self._password_ok:
            self.password_rejected = True  # the view counts it toward the per-username limit
            raise serializers.ValidationError({"current_password": "Incorrect password."})

    def validate(self, data):
        user = self.context["request"].user
        # Email is where password resets go, so changing it with only a (possibly
        # stolen) access token would be a full account takeover. The profile form
        # resubmits the unchanged email on every save, so compare case-insensitively.
        if "email" in data and data["email"].lower() != (user.email or "").lower():
            self._require_current_password(data, "email")
        # The username is the other half of the login: renaming the account
        # with only a (possibly stolen) access token would lock the owner out.
        if "username" in data and data["username"] != user.username:
            self._require_current_password(data, "username")
        if data.get("new_password"):
            self._require_current_password(data, "password")
            # Against the details the account will have after this update.
            candidate = User(**{
                field: data.get(field, getattr(user, field))
                for field in ("username", "email", "first_name", "last_name")
            })
            try:
                validate_password(data["new_password"], user=candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"new_password": exc.messages}) from exc
        return data


INT32_MAX = 2_147_483_647  # Postgres `integer` columns


class FiniteFloatField(serializers.FloatField):
    """FloatField that rejects NaN/Infinity.

    Plain FloatField accepts the string "NaN" (float() parses it, and min/max
    comparisons against NaN are always false). Postgres stores it, and then the
    strict JSON renderer 500s every later read of that row."""

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not math.isfinite(value):
            raise serializers.ValidationError("Must be a finite number.")
        return value


def _validate_half_step(value):
    # Multiples of 0.5 are exact in binary floating point, so this is exact.
    if not (value * 2).is_integer():
        raise serializers.ValidationError("Must be a multiple of 0.5.")


class MediaIdentityMixin(serializers.Serializer):
    """mediaId/mediaType with the model's bounds and choices, which hand-declared
    camelCase fields otherwise drop. A record's identity can't change on update:
    moving it could collide with unique_together, and silently ignoring the value
    would report success for a change that never happened."""

    mediaId = serializers.IntegerField(source="media_id", min_value=1, max_value=INT32_MAX)
    mediaType = serializers.ChoiceField(source="media_type", choices=MEDIA_TYPES)

    def validate(self, data):
        data = super().validate(data)
        if self.instance is not None:
            errors = {}
            if "media_id" in data and data["media_id"] != self.instance.media_id:
                errors["mediaId"] = "Can't be changed."
            if "media_type" in data and data["media_type"] != self.instance.media_type:
                errors["mediaType"] = "Can't be changed."
            if errors:
                raise serializers.ValidationError(errors)
        return data


class WatchlistEntrySerializer(MediaIdentityMixin, serializers.ModelSerializer):
    # Optional, as in bulk: a TMDB item can lack either; stored as None / 0.
    posterPath = serializers.CharField(source="poster_path", allow_null=True, required=False, max_length=500)
    voteAverage = FiniteFloatField(source="vote_average", required=False, min_value=0, max_value=10)
    addedAt = serializers.DateTimeField(source="added_at", read_only=True)
    # watchlist-pins: written as `pinned`, read as `pinnedAt` (null = not pinned).
    pinned = serializers.BooleanField(write_only=True, required=False)
    pinnedAt = serializers.DateTimeField(source="pinned_at", read_only=True)

    class Meta:
        model = WatchlistEntry
        fields = (
            "id", "mediaId", "mediaType", "title", "posterPath", "voteAverage", "addedAt", "pinned", "pinnedAt", "note",
        )
        read_only_fields = ("id", "addedAt", "pinnedAt")

    def create(self, validated_data):
        validated_data.pop("pinned", None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        """Saves only the fields sent. Pinning an unpinned entry takes the pin
        limit's lock and count; repinning keeps the pin time; unpinning is
        always allowed."""
        pinned = validated_data.pop("pinned", None)
        with transaction.atomic():
            fields = list(validated_data)
            for field, value in validated_data.items():
                setattr(instance, field, value)
            if pinned is True and instance.pinned_at is None:
                library_limits.check_room(
                    "watchlist_pins", instance.user_id,
                    WatchlistEntry.objects.filter(user_id=instance.user_id, pinned_at__isnull=False),
                )
                instance.pinned_at = timezone.now()
                fields.append("pinned_at")
            elif pinned is False and instance.pinned_at is not None:
                instance.pinned_at = None
                fields.append("pinned_at")
            if fields:
                instance.save(update_fields=fields)
        return instance


class DismissedRecommendationSerializer(MediaIdentityMixin, serializers.ModelSerializer):
    """dismiss-recommendations: a title kept out of For You."""

    title = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    dismissedAt = serializers.DateTimeField(source="dismissed_at", read_only=True)

    class Meta:
        model = DismissedRecommendation
        fields = ("id", "mediaId", "mediaType", "title", "dismissedAt")
        read_only_fields = ("id", "dismissedAt")


class MutedTitleSerializer(MediaIdentityMixin, serializers.ModelSerializer):
    """mute-notification-items: a title kept out of the bell and "New from"."""

    title = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    mutedAt = serializers.DateTimeField(source="muted_at", read_only=True)

    class Meta:
        model = MutedTitle
        fields = ("id", "mediaId", "mediaType", "title", "mutedAt")
        read_only_fields = ("id", "mutedAt")


class AbandonedEntrySerializer(MediaIdentityMixin, serializers.ModelSerializer):
    """did-not-finish: one title on the "Didn't finish" shelf."""

    posterPath = serializers.CharField(source="poster_path", allow_null=True, required=False, max_length=500)
    voteAverage = FiniteFloatField(source="vote_average", required=False, min_value=0, max_value=10)
    abandonedAt = serializers.DateTimeField(source="abandoned_at", read_only=True)

    class Meta:
        model = AbandonedEntry
        fields = ("id", "mediaId", "mediaType", "title", "posterPath", "voteAverage", "abandonedAt")
        read_only_fields = ("id", "abandonedAt")


BULK_TIMESTAMP_SKEW = timedelta(minutes=5)


def _validate_not_future(value):
    # A small margin for client/server clock skew; backups carry server times anyway.
    if value > timezone.now() + BULK_TIMESTAMP_SKEW:
        raise serializers.ValidationError("Can't be in the future.")


# Nobody logged a watch, rating or list add before this. Near year 1 a time
# can't even be shown in a zone behind UTC (astimezone raises OverflowError).
EARLIEST_TIMESTAMP = datetime(1900, 1, 1, tzinfo=UTC)


def _validate_not_before_1900(value):
    if value < EARLIEST_TIMESTAMP:
        raise serializers.ValidationError("Timestamps before 1900 aren't supported.")


def _past_timestamp():
    return serializers.DateTimeField(
        required=False, allow_null=True, validators=[_validate_not_future, _validate_not_before_1900]
    )


class ViewingFieldsMixin(serializers.Serializer):
    """When, how long and where: a watch's and a rewatch's own fields."""

    # Optional on a single add (watch-date-picker): a past watch logged from
    # Mark as Watched, under the bulk import's bounds. Missing or null is now.
    watchedAt = serializers.DateTimeField(
        source="watched_at", required=False, allow_null=True,
        validators=[_validate_not_future, _validate_not_before_1900],
    )
    watchedTz = serializers.CharField(source="watched_tz", read_only=True)
    runtimeMinutes = serializers.IntegerField(
        source="runtime_minutes", allow_null=True, required=False, min_value=0, max_value=INT32_MAX
    )
    platform = serializers.CharField(allow_null=True, allow_blank=True, required=False, max_length=100)


class WatchedEntrySerializer(MediaIdentityMixin, ViewingFieldsMixin, serializers.ModelSerializer):
    # Optional, as in bulk: a TMDB item can lack either; stored as None / 0.
    posterPath = serializers.CharField(source="poster_path", allow_null=True, required=False, max_length=500)
    voteAverage = FiniteFloatField(source="vote_average", required=False, min_value=0, max_value=10)
    originalLanguage = serializers.CharField(
        source="original_language", allow_null=True, allow_blank=True, required=False, max_length=10
    )
    releaseYear = serializers.IntegerField(
        source="release_year", allow_null=True, required=False, min_value=1800, max_value=3000
    )

    class Meta:
        model = WatchedEntry
        fields = (
            "id",
            "mediaId",
            "mediaType",
            "title",
            "posterPath",
            "voteAverage",
            "watchedAt",
            "watchedTz",
            "originalLanguage",
            "releaseYear",
            "runtimeMinutes",
            "platform",
        )
        read_only_fields = ("id", "watchedTz")


class RewatchSerializer(MediaIdentityMixin, ViewingFieldsMixin, serializers.ModelSerializer):
    class Meta:
        model = Rewatch
        fields = ("id", "mediaId", "mediaType", "watchedAt", "watchedTz", "runtimeMinutes", "platform")
        read_only_fields = ("id", "watchedTz")


class RewatchFilterSerializer(serializers.Serializer):
    """The optional title the rewatch list is narrowed to."""

    mediaId = serializers.IntegerField(source="media_id", min_value=1, max_value=INT32_MAX, required=False)
    mediaType = serializers.ChoiceField(source="media_type", choices=MEDIA_TYPES, required=False)


# The model columns are TextFields; these caps bound writes only, so rows
# already stored above them still read.
REVIEW_MAX_LENGTH = 5000
LIST_DESCRIPTION_MAX_LENGTH = 200


class RatingEntrySerializer(MediaIdentityMixin, serializers.ModelSerializer):
    # Half steps only: TMDB silently rejects anything else on sync.
    userRating = FiniteFloatField(
        source="user_rating", min_value=0.5, max_value=10, validators=[_validate_half_step]
    )
    ratedAt = serializers.DateTimeField(source="rated_at", read_only=True)
    # What ModelSerializer derives for the blank TextField, plus the cap.
    review = serializers.CharField(allow_blank=True, required=False, max_length=REVIEW_MAX_LENGTH)

    class Meta:
        model = RatingEntry
        fields = ("id", "mediaId", "mediaType", "title", "userRating", "review", "ratedAt")
        read_only_fields = ("id", "ratedAt")


class UserListItemSerializer(MediaIdentityMixin, serializers.ModelSerializer):
    # Optional, as in bulk: a TMDB item can lack either; stored as None / 0.
    posterPath = serializers.CharField(source="poster_path", allow_null=True, required=False, max_length=500)
    voteAverage = FiniteFloatField(source="vote_average", required=False, min_value=0, max_value=10)
    addedAt = serializers.DateTimeField(source="added_at", read_only=True)

    class Meta:
        model = UserListItem
        fields = ("id", "mediaId", "mediaType", "title", "posterPath", "voteAverage", "addedAt", "note", "position")
        read_only_fields = ("id", "addedAt", "position")


class BulkEntrySerializer(serializers.Serializer):
    """Fields every bulk-import entry shares. mediaType is optional per entry
    and falls back to the request-level default."""

    mediaId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    mediaType = serializers.ChoiceField(choices=MEDIA_TYPES, required=False)
    title = serializers.CharField(max_length=500, allow_blank=True, default="")


class BulkMediaEntrySerializer(BulkEntrySerializer):
    posterPath = serializers.CharField(max_length=500, allow_null=True, allow_blank=True, required=False)
    # The CSV import sends null for an unparseable score; it's stored as 0.
    voteAverage = FiniteFloatField(allow_null=True, required=False, min_value=0, max_value=10)


class BulkViewingFieldsMixin(serializers.Serializer):
    # Validated as a zone at save time: an unknown name is stored blank, not
    # rejected, so one bad cell can't fail a whole import. Over-length is still
    # a 400, like every string longer than its column.
    watchedTz = serializers.CharField(max_length=64, allow_null=True, allow_blank=True, required=False)
    runtimeMinutes = serializers.IntegerField(allow_null=True, required=False, min_value=0, max_value=INT32_MAX)
    platform = serializers.CharField(allow_null=True, allow_blank=True, required=False, max_length=100)


class BulkWatchedEntrySerializer(BulkViewingFieldsMixin, BulkMediaEntrySerializer):
    watchedAt = _past_timestamp()


class BulkRewatchSerializer(BulkViewingFieldsMixin, BulkEntrySerializer):
    # Required, unlike a watch's: it is what tells one rewatch from another.
    watchedAt = serializers.DateTimeField(validators=[_validate_not_future, _validate_not_before_1900])


class BulkWatchlistEntrySerializer(BulkMediaEntrySerializer):
    addedAt = _past_timestamp()
    # item-notes: set only on the entries the import creates (bulk is create-only).
    note = serializers.CharField(max_length=NOTE_MAX_LENGTH, allow_blank=True, default="")


class ItemNoteSerializer(serializers.Serializer):
    """item-notes: a list item's note, its only PATCHable field."""

    note = serializers.CharField(max_length=NOTE_MAX_LENGTH, allow_blank=True)


class ItemMoveSerializer(serializers.Serializer):
    """ranked-lists: the rank to move an item to; past the end means last."""

    position = serializers.IntegerField(min_value=1, max_value=INT32_MAX)


class BulkAbandonedEntrySerializer(BulkMediaEntrySerializer):
    abandonedAt = _past_timestamp()


class BulkMutedTitleSerializer(BulkEntrySerializer):
    mutedAt = _past_timestamp()


class BulkDismissedRecommendationSerializer(BulkEntrySerializer):
    dismissedAt = _past_timestamp()


class BulkWatchlistImportEntrySerializer(BulkWatchlistEntrySerializer):
    """The watchlist's own bulk entries: list items don't take a pin."""

    pinnedAt = _past_timestamp()


class BulkRatingEntrySerializer(BulkEntrySerializer):
    userRating = FiniteFloatField(min_value=0.5, max_value=10, validators=[_validate_half_step])
    # Trimmed like a single write, so saving a restored review unchanged isn't a change.
    review = serializers.CharField(allow_blank=True, default="", max_length=REVIEW_MAX_LENGTH)
    ratedAt = _past_timestamp()


class LibrarySnapshotSerializer(MediaIdentityMixin):
    """Current TMDB copy of one title, sent by a detail page to refresh the
    title, poster and score stored with the user's library rows. Blank or null
    values mean "unknown" and never erase a stored one (library_views)."""

    title = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    posterPath = serializers.CharField(
        source="poster_path", max_length=500, allow_null=True, allow_blank=True, required=False, default=None
    )
    voteAverage = FiniteFloatField(
        source="vote_average", allow_null=True, required=False, default=None, min_value=0, max_value=10
    )


# Up to five small updates per title, so a request stays around 250 of them.
SNAPSHOT_BULK_MAX = 50


class LibrarySnapshotBulkSerializer(serializers.Serializer):
    """Several titles' snapshots in one request (library-repair)."""

    items = serializers.ListField(child=LibrarySnapshotSerializer(), max_length=SNAPSHOT_BULK_MAX)


BULK_REMOVE_MAX = 500


class BulkRemoveSerializer(serializers.Serializer):
    """`{"items": [{mediaId, mediaType}, ...]}` for a bulk remove (library-bulk-actions)."""

    items = serializers.ListField(child=MediaIdentityMixin(), max_length=BULK_REMOVE_MAX)


class BulkImportSerializer(serializers.Serializer):
    entries = serializers.JSONField(default=list)  # shape checked in bulk_import
    mediaType = serializers.ChoiceField(choices=MEDIA_TYPES, default="movie")


# Input serializers for endpoints that read fields straight off the body. They
# check type and shape only (a JSON array body, or a non-string value, gets a
# 400 instead of an AttributeError 500). Each view keeps its own "required"
# checks and messages, so well-formed requests behave exactly as before.

def _optional_text(**kwargs):
    return serializers.CharField(allow_blank=True, default="", **kwargs)


class LoginInputSerializer(serializers.Serializer):
    username = _optional_text(trim_whitespace=False)
    password = _optional_text(trim_whitespace=False)


class PasswordInputSerializer(serializers.Serializer):
    password = _optional_text(trim_whitespace=False)


class VerifyEmailConfirmInputSerializer(serializers.Serializer):
    token = _optional_text(max_length=2000)


class UndoChangeInputSerializer(serializers.Serializer):
    token = _optional_text(max_length=2000)


class PasswordResetRequestInputSerializer(serializers.Serializer):
    email = _optional_text(max_length=254)


class PasswordResetConfirmInputSerializer(serializers.Serializer):
    uid = _optional_text()
    token = _optional_text()
    new_password = _optional_text(trim_whitespace=False)


class TMDBSessionInputSerializer(serializers.Serializer):
    request_token = _optional_text(max_length=200)


class FollowPersonInputSerializer(serializers.Serializer):
    personId = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=INT32_MAX)
    name = serializers.CharField(max_length=500, allow_blank=True, default="")
    profilePath = serializers.CharField(max_length=500, allow_null=True, allow_blank=True, required=False)
    scope = serializers.ChoiceField(choices=FollowedPerson.SCOPE_CHOICES, default=FollowedPerson.SCOPE_ALL)


class HiddenSuggestionInputSerializer(serializers.Serializer):
    """follow-suggestions: one person hidden from the suggestions."""

    personId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    name = serializers.CharField(max_length=500, allow_blank=True, default="")


class BulkHiddenSuggestionSerializer(HiddenSuggestionInputSerializer):
    hiddenAt = _past_timestamp()


class FollowScopeInputSerializer(serializers.Serializer):
    scope = serializers.ChoiceField(choices=FollowedPerson.SCOPE_CHOICES)


# Longest window the followed-people upcoming endpoint answers (a month view).
FOLLOWED_UPCOMING_MAX_DAYS = 31


class FollowedUpcomingQuerySerializer(serializers.Serializer):
    """The calendar's window, in the device's days (it sends its own dates)."""

    def get_fields(self):
        # `from` is a Python keyword, so it can't be a class attribute. Declared
        # fields (a subclass's) are kept.
        return {**super().get_fields(), "from": serializers.DateField(), "to": serializers.DateField()}

    def validate(self, attrs):
        start, end = attrs["from"], attrs["to"]
        if end < start:
            raise serializers.ValidationError("`to` is before `from`.")
        if (end - start).days > FOLLOWED_UPCOMING_MAX_DAYS:
            raise serializers.ValidationError(f"The range is at most {FOLLOWED_UPCOMING_MAX_DAYS} days.")
        return attrs


class _RegionField(serializers.RegexField):
    def get_value(self, dictionary):
        # DRF reads a blank query value as absent (so the default); a blank region is a bad one.
        if dictionary.get(self.field_name) == "":
            return ""
        return super().get_value(dictionary)


class RegionQuerySerializer(serializers.Serializer):
    """The device's where-to-watch region; the US without one, like the app."""

    region = _RegionField(r"^[A-Z]{2}\Z", default="US")


def request_region(request):
    """The request's validated `region` query parameter (a 400 when invalid)."""
    query = RegionQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    return query.validated_data["region"]


_SEEN_KEY = re.compile(r"([1-9][0-9]{0,9}):((?:movie|tv)(?::[A-Za-z0-9]{1,10}){0,3})")


class _SeenKeyField(serializers.CharField):
    """A notification's `seenKey` ("12:movie", "7:tv:ep:3:4") as the (id, slot) it names."""

    def to_internal_value(self, data):
        match = _SEEN_KEY.fullmatch(super().to_internal_value(data))
        if match is None:
            raise serializers.ValidationError("Not a notification key.")
        return int(match[1]), match[2]


class MarkSeenSerializer(serializers.Serializer):
    """The notifications the bell showed; absent from tabs opened before they were sent."""

    # Well over one poll's items (notifications_views.MAX_ITEMS).
    keys = serializers.ListField(child=_SeenKeyField(), max_length=100, required=False)


class WatchlistFactsQuerySerializer(RegionQuerySerializer):
    """A page of the watchlist: the answer's `next` names the following one."""

    offset = serializers.IntegerField(min_value=0, max_value=INT32_MAX, default=0)


class WatchlistUpcomingQuerySerializer(WatchlistFactsQuerySerializer, FollowedUpcomingQuerySerializer):
    pass


class EpisodeProgressInputSerializer(serializers.Serializer):
    season = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    episode = serializers.IntegerField(min_value=1, max_value=INT32_MAX)


class BulkFollowedPersonSerializer(serializers.Serializer):
    personId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    name = serializers.CharField(max_length=500, allow_blank=True, default="")
    profilePath = serializers.CharField(max_length=500, allow_null=True, allow_blank=True, required=False)
    followedAt = _past_timestamp()
    scope = serializers.ChoiceField(choices=FollowedPerson.SCOPE_CHOICES, default=FollowedPerson.SCOPE_ALL)


class FollowCompanyInputSerializer(serializers.Serializer):
    """follow-studios: one studio follow."""

    companyId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    name = serializers.CharField(max_length=500, allow_blank=True, default="")
    logoPath = serializers.CharField(max_length=500, allow_null=True, allow_blank=True, required=False)


class BulkFollowedCompanySerializer(FollowCompanyInputSerializer):
    followedAt = _past_timestamp()


class StreamingServiceSerializer(serializers.ModelSerializer):
    """my-services: one saved service, as the API answers it."""

    providerId = serializers.IntegerField(source="provider_id")
    logoPath = serializers.CharField(source="logo_path", allow_null=True)
    addedAt = serializers.DateTimeField(source="added_at")

    class Meta:
        model = StreamingService
        fields = ("providerId", "name", "logoPath", "addedAt")


class StreamingServiceInputSerializer(serializers.Serializer):
    providerId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    name = serializers.CharField(max_length=500, allow_blank=True, default="")
    logoPath = serializers.CharField(max_length=500, allow_null=True, allow_blank=True, required=False)


class BulkStreamingServiceSerializer(StreamingServiceInputSerializer):
    addedAt = _past_timestamp()


class BulkEpisodeProgressSerializer(serializers.Serializer):
    showId = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    season = serializers.IntegerField(min_value=1, max_value=INT32_MAX)
    episode = serializers.IntegerField(min_value=1, max_value=INT32_MAX)


class UserListSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    # Writable only on create (a backup restore sends the original time);
    # update() drops it, so renaming a list can't move it in the order.
    createdAt = serializers.DateTimeField(
        source="created_at", required=False, allow_null=True,
        validators=[_validate_not_future, _validate_not_before_1900],
    )
    description = serializers.CharField(allow_blank=True, required=False, max_length=LIST_DESCRIPTION_MAX_LENGTH)

    class Meta:
        model = UserList
        fields = ("id", "name", "description", "items", "createdAt", "ranked")
        read_only_fields = ("id",)

    def update(self, instance, validated_data):
        validated_data.pop("created_at", None)
        return super().update(instance, validated_data)

    def get_items(self, obj):
        return UserListItemSerializer(obj.ordered_items(), many=True).data

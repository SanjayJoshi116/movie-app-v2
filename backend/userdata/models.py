import math

from django.contrib.auth.models import User
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Floor
from django.db.models.lookups import Exact
from django.utils import timezone

from .secret_fields import EncryptedSessionField


MEDIA_TYPES = [("movie", "Movie"), ("tv", "TV Show")]

# Each library list has a (user, -<date>, -id) index matching its view's order_by
# (test_list_indexes.py). It is declared in Meta, not only in a migration, or the
# next makemigrations drops it (0009 did).

# db-check-constraints: the database refuses out-of-range values on its own, a
# backstop behind the serializers (which stay the first line, with a 400). A
# refused write is a 500: it marks a serializer bug. Same rule as indexes:
# declared in Meta, never only in a migration. A new bounded column gets one.
MEDIA_TYPE_VALUES = [value for value, _ in MEDIA_TYPES]


# item-notes: a watchlist entry's or list item's note, in characters. The
# varchar bound is the check; serializers restate it (NOTE_MAX_LENGTH in TS).
NOTE_MAX_LENGTH = 200


def _title_checks(prefix):
    """media_type is movie/tv and media_id above 0."""
    return (
        models.CheckConstraint(condition=Q(media_type__in=MEDIA_TYPE_VALUES), name=f"{prefix}_media_type"),
        models.CheckConstraint(condition=Q(media_id__gt=0), name=f"{prefix}_media_id_pos"),
    )


def _vote_check(prefix):
    # PostgreSQL orders NaN above every number, so <= 10 refuses it too.
    return models.CheckConstraint(condition=Q(vote_average__gte=0, vote_average__lte=10), name=f"{prefix}_vote_range")


def _runtime_check(prefix):
    return models.CheckConstraint(
        condition=Q(runtime_minutes__isnull=True) | Q(runtime_minutes__gte=0), name=f"{prefix}_runtime_pos"
    )


def _release_year_check(prefix):
    # -1 is tmdb_client.UNKNOWN_YEAR; 0 is what a TMDB "0000-" date parses to.
    return models.CheckConstraint(
        condition=Q(release_year__isnull=True) | Q(release_year=-1) | Q(release_year__gte=0, release_year__lte=3000),
        name=f"{prefix}_release_year",
    )


class WatchlistEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="watchlist")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    poster_path = models.CharField(max_length=500, blank=True, null=True)
    vote_average = models.FloatField(default=0)
    # default, not auto_now_add: a backup restore supplies the original time.
    added_at = models.DateTimeField(default=timezone.now)
    # watchlist-pins: when the user pinned it (null = not pinned). The Pinned
    # band is ordered by it; no index, since only a pin write counts pins.
    pinned_at = models.DateTimeField(null=True, blank=True)
    # item-notes: the user's own line ("watch with dad"); blank = no note.
    note = models.CharField(max_length=NOTE_MAX_LENGTH, blank=True, default="")

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = (*_title_checks("watchlist"), _vote_check("watchlist"))
        indexes = (models.Index(fields=["user", "-added_at", "-id"], name="watchlist_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.title}"


class AbandonedEntry(models.Model):
    """did-not-finish: a title the user started and gave up on (the "Didn't
    finish" shelf). Never watched at the same time: a watched add removes it,
    and a shelf add refuses a watched title."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="abandoned")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    poster_path = models.CharField(max_length=500, blank=True, null=True)
    vote_average = models.FloatField(default=0)
    # default, not auto_now_add: a backup restore supplies the original time.
    abandoned_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = (*_title_checks("abandoned"), _vote_check("abandoned"))
        indexes = (models.Index(fields=["user", "-abandoned_at", "-id"], name="abandoned_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.title}"


class MutedTitle(models.Model):
    """mute-notification-items: a title the user doesn't want in the bell or in
    "New from" sections, whichever followed person it comes through. The title
    is kept so the Following page can list mutes without a TMDB call."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="muted_titles")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500, blank=True, default="")
    # default, not auto_now_add: a backup restore supplies the original time.
    muted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = _title_checks("muted")
        indexes = (models.Index(fields=["user", "-muted_at", "-id"], name="muted_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} muted {self.title}"


class DismissedRecommendation(models.Model):
    """dismiss-recommendations: a title the user doesn't want recommended
    again ("Don't recommend"). Kept out of both recommendation computes and
    of stored sections when served. The title is kept so For You can list
    dismissals without a TMDB call."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="dismissed_recommendations")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500, blank=True, default="")
    # default, not auto_now_add: a backup restore supplies the original time.
    dismissed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = _title_checks("dismissed")
        indexes = (models.Index(fields=["user", "-dismissed_at", "-id"], name="dismissed_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} dismissed {self.title}"


class WatchedEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="watched")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    poster_path = models.CharField(max_length=500, blank=True, null=True)
    vote_average = models.FloatField(default=0)
    genre_ids = models.JSONField(default=list)
    original_language = models.CharField(max_length=10, null=True, blank=True)
    release_year = models.IntegerField(null=True, blank=True)
    # TMDB answered with no genres (a 404, or a title it lists none for), so the
    # metadata backfill never fetches this entry again. See metadata_backfill.py.
    metadata_settled = models.BooleanField(default=False)
    # When metadata was last fetched. A title TMDB lists without genres isn't
    # settled: it's fetched again METADATA_RECHECK_DAYS after this.
    metadata_checked_at = models.DateTimeField(null=True, blank=True)
    # TMDB was asked for this watch's runtime (library-runtimes). A blank
    # runtime_minutes with this set means it had none; 0 is never stored for that.
    runtime_checked = models.BooleanField(default=False)
    # No single-column index: the only query on it is per user, served by
    # watched_user_date_idx below.
    watched_at = models.DateTimeField(default=timezone.now)
    # IANA zone the watch was logged in (decides its day on every device);
    # blank for entries logged before zones were recorded. See timezones.py.
    watched_tz = models.CharField(max_length=64, blank=True, default="")
    runtime_minutes = models.IntegerField(null=True, blank=True)
    platform = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = (
            *_title_checks("watched"),
            _vote_check("watched"),
            _runtime_check("watched"),
            _release_year_check("watched"),
        )
        indexes = (
            models.Index(fields=["user", "-watched_at", "-id"], name="watched_user_date_idx"),
            # Title lookups across users: prune_media_cache's "is anyone watching it".
            models.Index(fields=["media_id", "media_type"], name="watched_media_idx"),
        )

    def __str__(self):
        return f"{self.user.username} — {self.title}"


class RatingEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="ratings")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    user_rating = models.FloatField(validators=[MinValueValidator(0.5), MaxValueValidator(10)])
    review = models.TextField(blank=True, default="")
    rated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "media_id", "media_type")
        constraints = (
            *_title_checks("rating"),
            models.CheckConstraint(condition=Q(user_rating__gte=0.5, user_rating__lte=10), name="rating_range"),
            # x * 2 is exact in binary for a half step, so no tolerance.
            models.CheckConstraint(
                condition=Exact(F("user_rating") * 2, Floor(F("user_rating") * 2)), name="rating_half_step"
            ),
        )
        indexes = (models.Index(fields=["user", "-rated_at", "-id"], name="rating_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.title} ({self.user_rating})"


class UserList(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lists")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    # A default, not auto_now_add: a backup restore supplies the original time.
    created_at = models.DateTimeField(default=timezone.now)
    # ranked-lists: shown in the order of its items' `position`.
    ranked = models.BooleanField(default=False)

    class Meta:
        indexes = (models.Index(fields=["user", "-created_at", "-id"], name="list_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.name}"

    def ordered_items(self):
        """The items as the API lists them: newest added first with the id as
        tiebreak, or by rank when ranked (one without a rank goes last). Sorted
        in Python so it reuses the list view's prefetch (an order_by here would
        issue a fresh query)."""
        items = sorted(self.items.all(), key=lambda i: (i.added_at, i.id), reverse=True)
        if self.ranked:
            items.sort(key=lambda i: math.inf if i.position is None else i.position)
        return items


class UserListItem(models.Model):
    user_list = models.ForeignKey(UserList, on_delete=models.CASCADE, related_name="items")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    poster_path = models.CharField(max_length=500, blank=True, null=True)
    vote_average = models.FloatField(default=0)
    # A default, not auto_now_add: bulk imports supply the original time.
    added_at = models.DateTimeField(default=timezone.now)
    # item-notes: as on a watchlist entry.
    note = models.CharField(max_length=NOTE_MAX_LENGTH, blank=True, default="")
    # ranked-lists: 1 to N while the list is ranked, and kept when ranking is
    # switched off, so switching it on again restores the order. Not unique in
    # the database (a renumbering would collide mid-statement): every change
    # runs under the list's row lock instead (lists_views.py).
    position = models.IntegerField(null=True, blank=True)

    class Meta:
        unique_together = ("user_list", "media_id", "media_type")
        constraints = (
            *_title_checks("listitem"),
            _vote_check("listitem"),
            models.CheckConstraint(
                condition=Q(position__isnull=True) | Q(position__gte=1), name="listitem_position_pos"
            ),
        )

    def __str__(self):
        return f"{self.user_list.name} — {self.title}"


# A TMDBMediaCache row older than this is refetched on use (recommendations)
# and, if no watched entry uses it, pruned at startup (prune_media_cache).
# Here rather than in recommendations.py so the startup step doesn't import
# numpy and scikit-learn for one number.
CACHE_TTL_DAYS = 7

# A rating above this is "liked": it seeds recommendations and counts toward
# taste (unrated watched titles count as liked too). Here for the same reason:
# the startup steps read it too.
LIKED_ABOVE = 4


class TMDBMediaCache(models.Model):
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    genre_ids = models.JSONField(default=list)
    top_cast = models.JSONField(default=list)  # [{id, name, profile_path}, ...]; older rows lack the path
    # shared-title-metadata: the same details call fills WatchedEntry's
    # metadata, so the backfill copies these instead of asking TMDB again.
    # Null language marks a row stored before they were kept: never copied.
    original_language = models.CharField(max_length=10, null=True, blank=True)
    release_year = models.IntegerField(null=True, blank=True)
    # library-runtimes: minutes for a whole watch (a show's every episode).
    # Null marks a row stored before it was kept, 0 that TMDB has none.
    runtime_minutes = models.IntegerField(null=True, blank=True)
    # TMDB answered 404: copying it settles the watched entry.
    not_found = models.BooleanField(default=False)
    cached_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("media_id", "media_type")
        constraints = (
            *_title_checks("mediacache"),
            _release_year_check("mediacache"),
            _runtime_check("mediacache"),
        )
        # For the startup prune (prune_media_cache: cached_at older than the TTL).
        indexes = (models.Index(fields=["cached_at"], name="mediacache_cached_at_idx"),)

    def __str__(self):
        return f"{self.media_type}/{self.media_id}"


class UserRecommendationCache(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="rec_cache")
    for_you_json = models.JSONField(default=list)
    personalized_json = models.JSONField(default=list)
    computed_at = models.DateTimeField(auto_now=True)
    # Set when a refresh starts on any process, cleared when it ends; see
    # recommendations.REFRESH_STATUS_WINDOW.
    refreshing_since = models.DateTimeField(null=True, blank=True)
    # When the compute that produced this row started: an older compute
    # finishing later must not replace it (save_recommendations).
    source_started_at = models.DateTimeField(null=True, blank=True)
    # Seeds this result was built without, for lack of title details not yet
    # fetched (tmdb-budget-notice): with today's budget spent, For You says
    # more titles are added tomorrow.
    details_pending = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"{self.user.username} — rec cache ({self.computed_at:%Y-%m-%d %H:%M})"


class TMDBProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="tmdb_profile")
    # Encrypted at rest (secret_fields.py): a session can write to the user's
    # TMDB account, so the database alone must never yield one.
    session_id = EncryptedSessionField(blank=True, default="")
    # Set when TMDB refused a rating sync for this session (its status_code 3),
    # never for a refused server key; cleared by reconnecting or disconnecting.
    # The session stays stored meanwhile, and rating syncs are skipped.
    needs_reconnect = models.BooleanField(default=False)
    # The TMDB account this session belongs to (its /account id), stored the
    # first time the library import needs it. Cleared whenever the session
    # changes: it is that session's account, not the user's forever.
    tmdb_account_id = models.IntegerField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.username} — TMDB {'connected' if self.session_id else 'disconnected'}"


AVATAR_EXTENSIONS = {"jpg", "png", "webp"}


def avatar_upload_path(instance, filename):
    # The avatar view already renames uploads from the decoded image format;
    # this is defense in depth so no other code path can store e.g. `.html`.
    ext = filename.rsplit(".", 1)[-1].lower()
    if ext not in AVATAR_EXTENSIONS:
        raise ValueError(f"Refusing to store avatar with extension {ext!r}")
    # Versioned per upload, so a replaced photo gets a new URL that no cache
    # can answer with the old image.
    stamp = int(timezone.now().timestamp() * 1000)
    return f"avatars/user_{instance.user_id}_{stamp}.{ext}"


class Profile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    avatar = models.ImageField(upload_to=avatar_upload_path, blank=True, null=True)
    # The account's current email address was confirmed through a mailed link
    # (verify-email). Reset whenever the address changes; never gates anything.
    email_verified = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username} — profile"


# Which of a followed person's work counts for a follow (follow-role-scopes).
# Module-level so FollowedPerson.Meta's constraint can read it.
FOLLOW_SCOPE_CHOICES = (
    ("all", "Everything"),
    ("acting", "Acting"),
    ("directing_writing", "Directing and writing"),
)


class FollowedPerson(models.Model):
    SCOPE_ALL, SCOPE_ACTING, SCOPE_DIRECTING_WRITING = (value for value, _ in FOLLOW_SCOPE_CHOICES)
    SCOPE_CHOICES = FOLLOW_SCOPE_CHOICES

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="followed_people")
    person_id = models.IntegerField()
    name = models.CharField(max_length=500)
    profile_path = models.CharField(max_length=500, blank=True, null=True)
    followed_at = models.DateTimeField(default=timezone.now)
    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES, default=SCOPE_ALL)

    class Meta:
        unique_together = ("user", "person_id")
        constraints = (
            models.CheckConstraint(condition=Q(person_id__gt=0), name="followed_person_id_pos"),
            models.CheckConstraint(
                condition=Q(scope__in=[value for value, _ in FOLLOW_SCOPE_CHOICES]), name="followed_scope"
            ),
        )
        indexes = (models.Index(fields=["user", "-followed_at", "-id"], name="followed_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} follows {self.name}"


class Rewatch(models.Model):
    """rewatches: a later viewing of a title the user already watched. The
    first watch stays in WatchedEntry, the only source of "watched"; a rewatch
    exists only beside it, and goes when it goes (rewatch_views.drop_rewatches)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="rewatches")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    watched_at = models.DateTimeField(default=timezone.now)
    # The zone it was logged in, as WatchedEntry.watched_tz.
    watched_tz = models.CharField(max_length=64, blank=True, default="")
    runtime_minutes = models.IntegerField(null=True, blank=True)
    platform = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        # The time is part of the identity, so restoring a backup twice adds nothing.
        # Its (user, media_id, media_type) prefix also serves the per-title reads
        # and the removal with the watch.
        unique_together = ("user", "media_id", "media_type", "watched_at")
        constraints = (*_title_checks("rewatch"), _runtime_check("rewatch"))
        indexes = (models.Index(fields=["user", "-watched_at", "-id"], name="rewatch_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} rewatched {self.media_type} {self.media_id}"


class HiddenSuggestion(models.Model):
    """follow-suggestions: a person the user doesn't want suggested to follow
    ("Not interested"). The name is kept so the Following page can list them
    without a TMDB call."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="hidden_suggestions")
    person_id = models.IntegerField()
    name = models.CharField(max_length=500, blank=True, default="")
    # default, not auto_now_add: a backup restore supplies the original time.
    hidden_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "person_id")
        constraints = (models.CheckConstraint(condition=Q(person_id__gt=0), name="hidden_person_id_pos"),)
        indexes = (models.Index(fields=["user", "-hidden_at", "-id"], name="hidden_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} hid {self.name}"


class FollowedCompany(models.Model):
    """A followed studio (follow-studios): its own model, since the person
    pipeline (credits, scopes, role labels) is person-shaped."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="followed_companies")
    company_id = models.IntegerField()
    name = models.CharField(max_length=500)
    logo_path = models.CharField(max_length=500, blank=True, null=True)
    followed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "company_id")
        constraints = (models.CheckConstraint(condition=Q(company_id__gt=0), name="followed_company_id_pos"),)
        indexes = (models.Index(fields=["user", "-followed_at", "-id"], name="followed_co_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} follows studio {self.name}"


class StreamingService(models.Model):
    """A streaming service the user has (my-services), by TMDB's provider id.
    Ids differ by region (Prime Video is 9 in the US and 119 in India), so the
    name and logo are kept: an entry stays readable where TMDB doesn't list it."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="streaming_services")
    provider_id = models.IntegerField()
    name = models.CharField(max_length=500, blank=True)
    logo_path = models.CharField(max_length=500, blank=True, null=True)
    added_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user", "provider_id")
        constraints = (models.CheckConstraint(condition=Q(provider_id__gt=0), name="streaming_provider_id_pos"),)

    def __str__(self):
        return f"{self.user.username} has {self.name}"


class EpisodeProgress(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="episode_progress")
    show_id = models.IntegerField()
    season_number = models.PositiveIntegerField(default=1)
    episode_number = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "show_id")
        constraints = (models.CheckConstraint(condition=Q(show_id__gt=0), name="episode_show_id_pos"),)
        indexes = (models.Index(fields=["user", "-updated_at", "-id"], name="episode_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — show {self.show_id} S{self.season_number:02d}E{self.episode_number:02d}"


class NotificationCheckpoint(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="notification_checkpoint")
    last_seen_at = models.DateTimeField()
    # [id, media_type] of every notification the user had at the last
    # mark-seen: an item not among them is unread, whatever its date. Null for
    # a checkpoint from before this rule, which keeps the date rule (unread
    # when released after the last mark-seen day) until its next mark-seen.
    seen_items = models.JSONField(null=True, blank=True, default=None)

    def __str__(self):
        return f"{self.user.username} — notifications last seen {self.last_seen_at}"


class LoginFailure(models.Model):
    """Failed password attempts for one username, across all IPs and workers.

    A table rather than the cache: DatabaseCache's incr is a non-atomic
    get + set that resets the expiry, and culling evicts entries. Written only
    through auth_views' single-statement upsert, which keeps `window_start` at
    the window's first failure.
    """

    key = models.CharField(max_length=64, primary_key=True)  # sha256 of the exact username (never folded)
    count = models.PositiveIntegerField()
    window_start = models.DateTimeField(db_index=True)

    def __str__(self):
        return f"{self.key[:12]}… — {self.count} since {self.window_start}"


class TmdbTitleBudget(models.Model):
    """Background TMDB title fetches spent for one user today (UTC): metadata
    backfill and the recommendation cache fill share it (tmdb_budget.take)."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="tmdb_title_budget")
    day = models.DateField()
    used = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"{self.user_id}: {self.used} title fetches on {self.day}"


class EndedSession(models.Model):
    """A named session (the tokens' `sid` claim) its owner signed out from
    another device. The refresh refuses an ended id even when a token of the
    session escaped the blacklist (sessions.py). Rows outlive every token of
    the session (one refresh lifetime) and are pruned as new ones are written."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="ended_sessions")
    sid = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField(db_index=True)

    def __str__(self):
        return f"{self.user_id}: session {self.sid[:8]}… ended until {self.expires_at}"

from django.contrib.auth.models import User
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from .secret_fields import EncryptedSessionField


MEDIA_TYPES = [("movie", "Movie"), ("tv", "TV Show")]

# Each library list has a (user, -<date>, -id) index matching its view's order_by
# (test_list_indexes.py). It is declared in Meta, not only in a migration, or the
# next makemigrations drops it (0009 did).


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

    class Meta:
        unique_together = ("user", "media_id", "media_type")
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
        indexes = (models.Index(fields=["user", "-rated_at", "-id"], name="rating_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.title} ({self.user_rating})"


class UserList(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lists")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    # A default, not auto_now_add: a backup restore supplies the original time.
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = (models.Index(fields=["user", "-created_at", "-id"], name="list_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} — {self.name}"


class UserListItem(models.Model):
    user_list = models.ForeignKey(UserList, on_delete=models.CASCADE, related_name="items")
    media_id = models.IntegerField()
    media_type = models.CharField(max_length=10, choices=MEDIA_TYPES)
    title = models.CharField(max_length=500)
    poster_path = models.CharField(max_length=500, blank=True, null=True)
    vote_average = models.FloatField(default=0)
    # A default, not auto_now_add: bulk imports supply the original time.
    added_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ("user_list", "media_id", "media_type")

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
    top_cast = models.JSONField(default=list)  # [{id, name}, ...]
    cached_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("media_id", "media_type")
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


class FollowedPerson(models.Model):
    # Which of the person's work counts for this follow (follow-role-scopes).
    SCOPE_ALL = "all"
    SCOPE_ACTING = "acting"
    SCOPE_DIRECTING_WRITING = "directing_writing"
    # Which of a followed person's work counts for a follow (follow-role-scopes).
    SCOPE_CHOICES = (
        (SCOPE_ALL, "Everything"),
        (SCOPE_ACTING, "Acting"),
        (SCOPE_DIRECTING_WRITING, "Directing and writing"),
    )

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="followed_people")
    person_id = models.IntegerField()
    name = models.CharField(max_length=500)
    profile_path = models.CharField(max_length=500, blank=True, null=True)
    followed_at = models.DateTimeField(default=timezone.now)
    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES, default=SCOPE_ALL)

    class Meta:
        unique_together = ("user", "person_id")
        indexes = (models.Index(fields=["user", "-followed_at", "-id"], name="followed_user_date_idx"),)

    def __str__(self):
        return f"{self.user.username} follows {self.name}"


class EpisodeProgress(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="episode_progress")
    show_id = models.IntegerField()
    season_number = models.PositiveIntegerField(default=1)
    episode_number = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "show_id")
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

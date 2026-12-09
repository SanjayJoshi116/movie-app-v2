from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db.models import Exists, OuterRef
from django.utils import timezone

from userdata.models import CACHE_TTL_DAYS, LIKED_ABOVE, RatingEntry, TMDBMediaCache, WatchedEntry


class Command(BaseCommand):
    help = "Delete stale title-cache rows that no watched entry or liked rating uses (run at every start)."

    def handle(self, *args, **options):
        # A seed's stale row is kept: it's the fallback when its refetch fails.
        # Seeds are watched titles and titles rated above LIKED_ABOVE
        # (taste-seed). Any other row would only be refetched on use.
        same_title = {"media_id": OuterRef("media_id"), "media_type": OuterRef("media_type")}
        watched = WatchedEntry.objects.filter(**same_title)
        liked = RatingEntry.objects.filter(**same_title, user_rating__gt=LIKED_ABOVE)
        cutoff = timezone.now() - timedelta(days=CACHE_TTL_DAYS)
        deleted, _ = (
            TMDBMediaCache.objects.filter(cached_at__lt=cutoff)
            .filter(~Exists(watched), ~Exists(liked))
            .delete()
        )
        self.stdout.write(f"Pruned {deleted} title-cache rows.")

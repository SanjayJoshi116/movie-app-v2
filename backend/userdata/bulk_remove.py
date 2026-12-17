"""Remove several named titles from one collection (library-bulk-actions)."""

from django.db.models import Q

from .serializers import BulkRemoveSerializer


def titles_q(keys):
    """A filter matching the (media_id, media_type) pairs in `keys`: one
    `media_id IN (...)` per type rather than an OR term per title."""
    by_type = {}
    for media_id, media_type in keys:
        by_type.setdefault(media_type, []).append(media_id)
    match = Q(pk__in=[])
    for media_type, ids in by_type.items():
        match |= Q(media_type=media_type, media_id__in=ids)
    return match


def requested_keys(request):
    """The (media_id, media_type) pairs the request names. An invalid body
    raises DRF's ValidationError (a 400)."""
    serializer = BulkRemoveSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return [(item["media_id"], item["media_type"]) for item in serializer.validated_data["items"]]


def requested_rows(request, queryset):
    """`queryset` narrowed to the titles the request names; an empty list
    matches nothing."""
    return queryset.filter(titles_q(requested_keys(request)))

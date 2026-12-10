"""dismiss-recommendations: titles the user doesn't want recommended again.

Excluded from both recommendation computes (`SeedData.excluded_keys`) and from
stored sections when served (`recommendations._serve_sections`), so a
dismissal needs no refresh and schedules none.
"""
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .models import MEDIA_TYPES, DismissedRecommendation
from .pagination import DefaultPagination
from .serializers import BulkDismissedRecommendationSerializer, DismissedRecommendationSerializer


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def dismissed_list(request):
    if request.method == "GET":
        rows = DismissedRecommendation.objects.filter(user=request.user).order_by("-dismissed_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response(DismissedRecommendationSerializer(page, many=True).data)

    body = DismissedRecommendationSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    entry, created = library_limits.get_or_create(
        "dismissed", request.user.id, request.user.dismissed_recommendations,  # related manager: sets user
        identity={"media_id": body.validated_data["media_id"], "media_type": body.validated_data["media_type"]},
        defaults={"title": body.validated_data.get("title", "")},
    )
    return Response(
        DismissedRecommendationSerializer(entry).data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def dismissed_detail(request, media_type: str, media_id: int):
    if media_type not in dict(MEDIA_TYPES):
        return Response({"detail": "Unknown media type."}, status=status.HTTP_400_BAD_REQUEST)
    entry = get_object_or_404(DismissedRecommendation, user=request.user, media_type=media_type, media_id=media_id)
    entry.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def dismissed_bulk(request):
    """Create-only restore that keeps each dismissal's original time."""

    def build(user, media_type, item):
        return DismissedRecommendation(
            user=user, media_id=item["mediaId"], media_type=media_type, title=item["title"],
            dismissed_at=timestamp_or_now(item.get("dismissedAt")),
        )

    return bulk_import(
        request, model=DismissedRecommendation, entry_serializer=BulkDismissedRecommendationSerializer, build=build,
        limit="dismissed",
    )

"""The streaming services the user has (my-services): list, add, remove and the
create-only restore every backup section has. At most 50, so no pagination, and
an add or a remove answers the whole list: the client then shows what another
device changed too. Never a replace of the whole list, which would delete what
the sender hasn't seen."""
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .models import StreamingService
from .serializers import (
    BulkStreamingServiceSerializer, StreamingServiceSerializer, StreamingServiceInputSerializer,
)


def _answer(user):
    rows = StreamingService.objects.filter(user=user).order_by("added_at", "id")
    return Response(StreamingServiceSerializer(rows, many=True).data)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def my_services(request):
    if request.method == "POST":
        body = StreamingServiceInputSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        library_limits.get_or_create(
            "streaming_services", request.user.id, request.user.streaming_services,  # related manager: sets user
            identity={"provider_id": body.validated_data["providerId"]},
            defaults={"name": body.validated_data["name"], "logo_path": body.validated_data.get("logoPath") or None},
        )
    return _answer(request.user)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def my_services_detail(request, provider_id: int):
    # Idempotent, like unfollowing a studio: the goal state is "not on the list".
    StreamingService.objects.filter(user=request.user, provider_id=provider_id).delete()
    return _answer(request.user)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def my_services_bulk(request):
    """Create-only restore that keeps the time each service was added."""

    def build(user, _media_type, item):
        return StreamingService(
            user=user, provider_id=item["providerId"], name=item["name"], logo_path=item.get("logoPath") or None,
            added_at=timestamp_or_now(item.get("addedAt")),
        )

    return bulk_import(
        request, model=StreamingService, entry_serializer=BulkStreamingServiceSerializer, build=build,
        identity=("providerId", "provider_id"), limit="streaming_services",
    )

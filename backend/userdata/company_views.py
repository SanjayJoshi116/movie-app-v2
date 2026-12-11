"""Followed studios (follow-studios): list, follow, unfollow and a create-only
restore, mirroring followed people's endpoints. Their news reaches the bell
through company_news.py."""
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .models import FollowedCompany
from .pagination import DefaultPagination
from .serializers import BulkFollowedCompanySerializer, FollowCompanyInputSerializer


def _company_data(fc):
    return {"id": fc.id, "companyId": fc.company_id, "name": fc.name, "logoPath": fc.logo_path,
            "followedAt": fc.followed_at}


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def followed_companies_list(request):
    if request.method == "GET":
        rows = FollowedCompany.objects.filter(user=request.user).order_by("-followed_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response([_company_data(fc) for fc in page])

    body = FollowCompanyInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    fc, created = library_limits.get_or_create(
        "followed_companies", request.user.id, request.user.followed_companies,  # related manager: sets user
        identity={"company_id": body.validated_data["companyId"]},
        defaults={"name": body.validated_data["name"], "logo_path": body.validated_data.get("logoPath") or None},
    )
    return Response(_company_data(fc), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def followed_companies_detail(request, company_id: int):
    # Idempotent, like unfollowing a person: the goal state is "not following".
    FollowedCompany.objects.filter(user=request.user, company_id=company_id).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def followed_companies_bulk(request):
    """Create-only restore that keeps each follow's original time."""

    def build(user, _media_type, item):
        return FollowedCompany(
            user=user, company_id=item["companyId"], name=item["name"], logo_path=item.get("logoPath") or None,
            followed_at=timestamp_or_now(item.get("followedAt")),
        )

    return bulk_import(
        request, model=FollowedCompany, entry_serializer=BulkFollowedCompanySerializer, build=build,
        identity=("companyId", "company_id"), limit="followed_companies",
    )

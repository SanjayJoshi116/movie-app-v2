from django.urls import path
from . import (
    abandoned_views, auth_views, company_views, dismissed_views, library_views, lists_views, ratings_views,
    rewatch_views, services_views, social_views, stats_views, suggestion_views, tmdb_views, watched_views,
    watchlist_views,
)
from rest_framework_simplejwt.views import TokenBlacklistView

from .auth_views import SafeTokenRefreshView, TokenSessionThrottle
from .recommendations import personalized_recommendations, recommendations_for_you
from .tmdb_proxy_views import tmdb_proxy
from .notifications_views import (
    mark_notifications_seen, muted_bulk, muted_detail, muted_list, new_release_notifications,
)
from .health_views import health
from .up_next_views import up_next
from .watchlist_facts_views import watchlist_facts, watchlist_upcoming

urlpatterns = [
    # Health check
    path("health/", health),

    # TMDB proxy (key stays server-side)
    path("tmdb/<path:tmdb_path>", tmdb_proxy),

    # Auth
    path("auth/register/", auth_views.register),
    path("auth/config/", auth_views.auth_config),
    path("auth/login/", auth_views.login),
    path("auth/token/refresh/", SafeTokenRefreshView.as_view()),
    # Blacklists the posted refresh token. Stock view is safe as-is: a token
    # whose user was deleted is handled (user=None), not a 500.
    path("auth/logout/", TokenBlacklistView.as_view(throttle_classes=(TokenSessionThrottle,))),
    path("auth/profile/", auth_views.profile),
    path("auth/avatar/", auth_views.avatar),
    path("auth/delete-account/", auth_views.delete_account),
    path("auth/clear-library/", auth_views.clear_library),
    path("auth/sessions/", auth_views.list_sessions),
    path("auth/sessions/end-others/", auth_views.end_other_sessions),
    path("auth/sessions/<str:sid>/", auth_views.end_session),
    path("auth/verify-email/send/", auth_views.verify_email_send),
    path("auth/verify-email/confirm/", auth_views.verify_email_confirm),
    path("auth/undo-change/", auth_views.undo_change),
    path("auth/password-reset/", auth_views.password_reset_request),
    path("auth/password-reset/confirm/", auth_views.password_reset_confirm),

    # Watchlist
    path("watchlist/", watchlist_views.watchlist_list),
    path("watchlist/clear/", watchlist_views.watchlist_clear),
    path("watchlist/bulk/", watchlist_views.bulk_watchlist),
    path("watchlist/bulk-remove/", watchlist_views.watchlist_bulk_remove),
    path("watchlist/facts/", watchlist_facts),
    path("watchlist/upcoming/", watchlist_upcoming),
    path("watchlist/<int:pk>/", watchlist_views.watchlist_detail),

    # Watched
    path("watched/", watched_views.watched_list),
    path("watched/clear/", watched_views.watched_clear),
    path("watched/bulk/", watched_views.bulk_watched),
    path("watched/bulk-remove/", watched_views.watched_bulk_remove),
    path("watched/pin-zone/", watched_views.watched_pin_zone),
    path("watched/<int:pk>/", watched_views.watched_detail),
    path("rewatches/", rewatch_views.rewatch_list),
    path("rewatches/bulk/", rewatch_views.rewatch_bulk),
    path("rewatches/<int:pk>/", rewatch_views.rewatch_detail),

    # Didn't finish shelf (did-not-finish)
    path("abandoned/", abandoned_views.abandoned_list),
    path("abandoned/bulk/", abandoned_views.bulk_abandoned),
    path("abandoned/<int:pk>/", abandoned_views.abandoned_detail),

    # Ratings
    path("ratings/", ratings_views.ratings_list),
    path("ratings/bulk/", ratings_views.bulk_ratings),
    path("ratings/<int:pk>/", ratings_views.ratings_detail),

    # Stored title/poster/score refresh from a detail page
    path("library/snapshot/", library_views.library_snapshot),
    path("library/snapshot/bulk/", library_views.library_snapshot_bulk),

    # Lists
    path("lists/", lists_views.lists_list),
    path("lists/<int:pk>/", lists_views.lists_detail),
    path("lists/<int:list_pk>/items/", lists_views.list_items_create),
    path("lists/<int:list_pk>/items/clear/", lists_views.list_items_clear),
    path("lists/<int:list_pk>/items/bulk/", lists_views.list_items_bulk),
    path("lists/<int:list_pk>/items/bulk-remove/", lists_views.list_items_bulk_remove),
    path("lists/<int:list_pk>/items/<int:item_pk>/", lists_views.list_items_detail),
    path("lists/<int:list_pk>/items/<int:item_pk>/move/", lists_views.list_items_move),

    # Recommendations
    path("recommendations/personalized/", personalized_recommendations),
    path("recommendations/for-you/", recommendations_for_you),

    # Stats
    path("stats/", stats_views.stats),

    # Episode Progress
    path("up-next/", up_next),
    path("episode-progress/", social_views.episode_progress_list),
    path("episode-progress/bulk/", social_views.episode_progress_bulk),
    path("episode-progress/<int:show_id>/", social_views.episode_progress),

    # Streaming services the user has (my-services)
    path("my-services/", services_views.my_services),
    path("my-services/bulk/", services_views.my_services_bulk),
    path("my-services/<int:provider_id>/", services_views.my_services_detail),

    # Followed People
    path("followed-companies/", company_views.followed_companies_list),
    path("followed-companies/bulk/", company_views.followed_companies_bulk),
    path("followed-companies/<int:company_id>/", company_views.followed_companies_detail),
    path("followed-people/", social_views.followed_people_list),
    path("followed-people/bulk/", social_views.followed_people_bulk),
    path("followed-people/upcoming/", social_views.followed_people_upcoming),
    path("follow-suggestions/", suggestion_views.follow_suggestions),
    path("follow-suggestions/hidden/", suggestion_views.hidden_suggestions_list),
    path("follow-suggestions/hidden/bulk/", suggestion_views.hidden_suggestions_bulk),
    path("follow-suggestions/hidden/<int:person_id>/", suggestion_views.hidden_suggestions_detail),
    path("followed-people/<int:person_id>/", social_views.followed_people_detail),
    path("recommendations/followed-people/", social_views.followed_people_recommendations),
    path("recommendations/dismissed/", dismissed_views.dismissed_list),
    path("recommendations/dismissed/bulk/", dismissed_views.dismissed_bulk),
    path("recommendations/dismissed/<str:media_type>/<int:media_id>/", dismissed_views.dismissed_detail),

    # Notifications
    path("notifications/new-releases/", new_release_notifications),
    path("notifications/mark-seen/", mark_notifications_seen),
    path("notifications/muted/", muted_list),
    path("notifications/muted/bulk/", muted_bulk),
    path("notifications/muted/<str:media_type>/<int:media_id>/", muted_detail),

    # TMDB OAuth
    path("tmdb-auth/request-token/", tmdb_views.tmdb_request_token),
    path("tmdb-auth/create-session/", tmdb_views.tmdb_create_session),
    path("tmdb-auth/status/", tmdb_views.tmdb_auth_status),
    path("tmdb-auth/disconnect/", tmdb_views.tmdb_disconnect),
    path("tmdb-auth/library/", tmdb_views.tmdb_library),
    path("tmdb-auth/push-ratings/", tmdb_views.tmdb_push_ratings),
]

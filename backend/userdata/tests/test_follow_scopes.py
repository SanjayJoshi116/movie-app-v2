"""follow-role-scopes: roles kept on cached credits, each follow's scope, and
the scope filtering the poll, mark-seen and "New from" alike."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import social_views
from userdata.models import FollowedPerson, NotificationCheckpoint
from userdata.social_views import (
    MAX_JOBS_PER_TITLE, _clean_credit, _credits_key, _recent_key, credits_cache, credits_in_scope, role_label,
)

NEW_RELEASES = "/api/notifications/new-releases/"
MARK_SEEN = "/api/notifications/mark-seen/"
RECS = "/api/recommendations/followed-people/"


def _cast(cid, day, character="", media_type="movie"):
    return {"id": cid, "media_type": media_type, "title": f"T{cid}", "release_date": day, "character": character}


def _crew(cid, day, job, department, media_type="movie"):
    return {"id": cid, "media_type": media_type, "title": f"T{cid}", "release_date": day,
            "job": job, "department": department}


def _cleaned(cid, day, acting=False, character="", jobs=()):
    """A credit in the cleaned shape the cache holds."""
    return {"id": cid, "media_type": "movie", "title": f"T{cid}", "poster_path": None, "release_date": day,
            "vote_average": 0, "acting": acting, "character": character, "jobs": [list(j) for j in jobs]}


class CleanAndMergeTests(SimpleTestCase):
    def test_cast_keeps_acting_and_character(self):
        c = _clean_credit(_cast(1, "2026-01-01", "Tyler Durden"))
        self.assertEqual((c["acting"], c["character"], c["jobs"]), (True, "Tyler Durden", []))

    def test_crew_keeps_department_and_job(self):
        c = _clean_credit(_crew(1, "2026-01-01", "Director", "Directing"))
        self.assertEqual((c["acting"], c["character"], c["jobs"]), (False, "", [["Directing", "Director"]]))

    def test_lengths_are_capped(self):
        cast = _clean_credit(_cast(1, "2026-01-01", "x" * 300))
        crew = _clean_credit(_crew(1, "2026-01-01", "j" * 80, "d" * 80))
        self.assertEqual(len(cast["character"]), social_views.CHARACTER_MAX)
        self.assertEqual([len(p) for p in crew["jobs"][0]], [social_views.JOB_PART_MAX] * 2)

    def test_crew_without_a_job_name_keeps_no_job(self):
        self.assertEqual(_clean_credit({**_crew(1, "2026-01-01", "", "Directing")})["jobs"], [])

    @patch("userdata.tmdb_client._get")
    def test_roles_on_one_title_merge_into_one_entry(self, mock_get):
        mock_get.return_value = {
            "cast": [_cast(1, "2026-01-01", "Self")],
            "crew": [
                _crew(1, "2026-01-01", "Director", "Directing"),
                _crew(1, "2026-01-01", "Writer", "Writing"),
                _crew(1, "2026-01-01", "Director", "Directing"),  # repeated
                _crew(2, "2026-01-01", "Producer", "Production"),
            ],
        }
        credits = social_views._fetch_person_credits(9)
        self.assertEqual([c["id"] for c in credits], [1, 2])
        first = credits[0]
        self.assertTrue(first["acting"])
        self.assertEqual(first["character"], "Self")
        self.assertEqual(first["jobs"], [["Directing", "Director"], ["Writing", "Writer"]])
        self.assertFalse(credits[1]["acting"])

    @patch("userdata.tmdb_client._get")
    def test_jobs_per_title_are_capped(self, mock_get):
        mock_get.return_value = {"cast": [], "crew": [
            _crew(1, "2026-01-01", f"Job {i}", "Production") for i in range(MAX_JOBS_PER_TITLE + 4)
        ]}
        [credit] = social_views._fetch_person_credits(9)
        self.assertEqual(len(credit["jobs"]), MAX_JOBS_PER_TITLE)

    @patch("userdata.tmdb_client._get")
    def test_crew_first_then_cast_still_marks_acting(self, mock_get):
        mock_get.return_value = {"cast": [], "crew": [_crew(1, "2026-01-01", "Producer", "Production")]}
        mock_get.return_value["cast"] = [_cast(1, "2026-01-01", "")]
        [credit] = social_views._fetch_person_credits(9)
        self.assertTrue(credit["acting"])
        self.assertEqual(credit["jobs"], [["Production", "Producer"]])

    def test_keys_are_v4(self):
        self.assertEqual(_credits_key(5), "person:v4:5:new")
        self.assertEqual(_recent_key(5), "person:v4:5:recent")


class ScopeAndLabelTests(SimpleTestCase):
    actor_producer = _cleaned(1, "2026-01-01", acting=True, character="Tyler Durden",
                              jobs=[("Production", "Executive Producer")])
    producer_only = _cleaned(2, "2026-01-01", jobs=[("Production", "Executive Producer")])
    creator = _cleaned(3, "2026-01-01", jobs=[("Creator", "Creator")])
    cameo = _cleaned(4, "2026-01-01", acting=True, character="Himself")
    writer_director = _cleaned(5, "2026-01-01", jobs=[("Writing", "Writer"), ("Directing", "Director"),
                                                      ("Production", "Producer")])

    def test_scope_filters(self):
        every = [self.actor_producer, self.producer_only, self.creator, self.cameo, self.writer_director]
        ids = lambda scope: [c["id"] for c in credits_in_scope(every, scope)]  # noqa: E731
        self.assertEqual(ids("all"), [1, 2, 3, 4, 5])
        self.assertEqual(ids("acting"), [1, 4])
        self.assertEqual(ids("directing_writing"), [3, 5])  # Creator counts

    def test_labels(self):
        self.assertEqual(role_label(self.actor_producer), "as Tyler Durden, Executive Producer")
        self.assertEqual(role_label(self.actor_producer, "acting"), "as Tyler Durden")
        self.assertEqual(role_label(self.creator, "directing_writing"), "Creator")
        self.assertEqual(role_label(_cleaned(6, "2026-01-01", acting=True)), "Acting")

    def test_at_most_two_roles(self):
        self.assertEqual(role_label(self.writer_director), "Writer, Director")
        self.assertEqual(role_label(self.writer_director, "directing_writing"), "Writer, Director")

    def test_label_for_a_credit_without_roles_is_blank(self):
        legacy = {"id": 1, "media_type": "movie", "title": "T", "poster_path": None, "release_date": None,
                  "vote_average": 0}
        self.assertEqual(role_label(legacy), "")


class ScopeApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="scope", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _follow(self, person_id=287, **extra):
        return self.client.post("/api/followed-people/", {"personId": person_id, "name": "P", **extra}, format="json")

    def test_new_follow_starts_at_all(self):
        self.assertEqual(self._follow().data["scope"], "all")
        listed = self.client.get("/api/followed-people/").data["results"]
        self.assertEqual(listed[0]["scope"], "all")

    def test_follow_accepts_a_scope(self):
        self.assertEqual(self._follow(scope="acting").data["scope"], "acting")
        self.assertEqual(self._follow(1, scope="producing").status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_changes_scope_and_keeps_order(self):
        self._follow()
        before = FollowedPerson.objects.get(user=self.user).followed_at
        res = self.client.patch("/api/followed-people/287/", {"scope": "directing_writing"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["scope"], "directing_writing")
        fp = FollowedPerson.objects.get(user=self.user)
        self.assertEqual((fp.scope, fp.followed_at), ("directing_writing", before))

    def test_patch_bad_value_changes_nothing(self):
        self._follow(scope="acting")
        for body in ({"scope": "producing"}, {}, ["acting"]):
            res = self.client.patch("/api/followed-people/287/", body, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(FollowedPerson.objects.get(user=self.user).scope, "acting")

    def test_patch_not_followed_is_404(self):
        res = self.client.patch("/api/followed-people/287/", {"scope": "acting"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_patch_never_touches_another_users_follow(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        FollowedPerson.objects.create(user=other, person_id=287, name="P")
        res = self.client.patch("/api/followed-people/287/", {"scope": "acting"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(FollowedPerson.objects.get(user=other).scope, "all")

    def test_bulk_round_trip_with_scope(self):
        res = self.client.post("/api/followed-people/bulk/", {"entries": [
            {"personId": 1, "name": "A", "scope": "acting"},
            {"personId": 2, "name": "B"},
        ]}, format="json")
        self.assertEqual(res.data["added"], 2, res.data)
        scopes = dict(FollowedPerson.objects.filter(user=self.user).values_list("person_id", "scope"))
        self.assertEqual(scopes, {1: "acting", 2: "all"})


class ScopeFilteringTests(APITestCase):
    """The poll, mark-seen and "New from" all apply the follow's scope."""

    def setUp(self):
        self.user = User.objects.create_user(username="filt", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        self.day = (timezone.now().date() - timedelta(days=3)).isoformat()
        NotificationCheckpoint.objects.create(user=self.user, last_seen_at=timezone.now(), seen_items=[])
        self.actor = FollowedPerson.objects.create(user=self.user, person_id=1, name="Actor", scope="acting")
        produced = _cleaned(10, self.day, jobs=[("Production", "Executive Producer")])
        acted = _cleaned(11, self.day, acting=True, character="Hero")
        for key in (_recent_key(1), _credits_key(1)):
            credits_cache().set(key, [produced, acted], 600)

    def _poll(self):
        return self.client.get(NEW_RELEASES).data["items"]

    @patch("userdata.tmdb_client._get")
    def test_poll_leaves_out_titles_outside_the_scope(self, mock_get):
        items = self._poll()
        mock_get.assert_not_called()
        self.assertEqual([(i["id"], i["role"]) for i in items], [(11, "as Hero")])

    @patch("userdata.tmdb_client._get")
    def test_mark_seen_records_only_scoped_titles(self, _mock_get):
        self.client.post(MARK_SEEN)
        self.assertEqual(NotificationCheckpoint.objects.get(user=self.user).seen_items, [[11, "movie"]])

    @patch("userdata.tmdb_client._get")
    def test_new_from_leaves_out_titles_outside_the_scope(self, _mock_get):
        sections = self.client.get(RECS).data
        self.assertEqual([i["id"] for i in sections[0]["items"]], [11])
        self.assertEqual(sections[0]["items"][0]["role"], "as Hero")

    @patch("userdata.tmdb_client._get")
    def test_another_follow_brings_the_title(self, _mock_get):
        FollowedPerson.objects.create(user=self.user, person_id=2, name="Director", scope="all")
        directed = _cleaned(10, self.day, jobs=[("Directing", "Director")])
        credits_cache().set(_recent_key(2), [directed], 600)
        items = self._poll()
        by_id = {i["id"]: i for i in items}
        self.assertEqual(sorted(by_id), [10, 11])
        self.assertEqual((by_id[10]["personName"], by_id[10]["role"]), ("Director", "Director"))
        self.assertEqual(len(items), 2)  # the title appears once

    @patch("userdata.tmdb_client._get")
    def test_widening_the_scope_brings_them_back(self, _mock_get):
        self.actor.scope = "all"
        self.actor.save(update_fields=["scope"])
        self.assertEqual(sorted(i["id"] for i in self._poll()), [10, 11])

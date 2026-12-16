"""my-services: the saved services, added and removed one at a time, restored create-only."""
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits
from userdata.models import StreamingService

URL = "/api/my-services/"
PASSWORD = "Xk9#mQ2vTz8p"
NETFLIX = {"providerId": 8, "name": "Netflix", "logoPath": "/n.jpg"}
PRIME = {"providerId": 119, "name": "Amazon Prime Video", "logoPath": None}
LIMIT = library_limits.LIMITS["streaming_services"][0]


class ServicesTestCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="svc", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def add(self, service):
        return self.client.post(URL, service, format="json")

    def remove(self, provider_id):
        return self.client.delete(f"{URL}{provider_id}/")

    def fill(self, count):
        StreamingService.objects.bulk_create(
            StreamingService(user=self.user, provider_id=i, name="a") for i in range(1, count + 1)
        )

    def saved(self):
        return [s["providerId"] for s in self.client.get(URL).data]


class MyServicesTests(ServicesTestCase):
    def test_add_and_remove_answer_the_whole_list(self):
        self.assertEqual(self.client.get(URL).data, [])
        first = self.add(NETFLIX)
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(set(first.data[0]), {"providerId", "name", "logoPath", "addedAt"})
        self.assertEqual([s["providerId"] for s in self.add(PRIME).data], [8, 119])
        self.assertEqual([s["providerId"] for s in self.remove(8).data], [119])

    def test_a_change_keeps_what_another_device_saved(self):
        # This client last saw an empty list; the other device has added one since.
        StreamingService.objects.create(user=self.user, provider_id=15, name="Hulu")
        self.assertEqual([s["providerId"] for s in self.add(PRIME).data], [15, 119])

    def test_repeats_change_nothing(self):
        before = self.add(NETFLIX).data
        self.assertEqual(self.add({**NETFLIX, "name": "Other"}).data, before)
        self.assertEqual(self.remove(999).data, before)
        self.remove(8)
        self.assertEqual(self.remove(8).status_code, status.HTTP_200_OK)

    def test_over_the_limit_is_refused_and_changes_nothing(self):
        self.fill(LIMIT)
        res = self.add(PRIME)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(str(LIMIT), res.data["detail"])
        self.assertEqual(len(self.saved()), LIMIT)
        self.assertEqual(self.add({"providerId": 1, "name": "a"}).status_code, status.HTTP_200_OK)  # already there

    def test_bad_bodies_are_400(self):
        self.add(NETFLIX)
        for body in ({}, [], {"providerId": None}, {"providerId": 0}, {"providerId": 2**31},
                     {"providerId": 11, "name": "x" * 501}):
            with self.subTest(body=str(body)[:60]):
                self.assertEqual(self.add(body).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.saved(), [8])

    def test_other_users_rows_are_untouched(self):
        other = User.objects.create_user(username="other", password=PASSWORD)
        StreamingService.objects.create(user=other, provider_id=8, name="Netflix")
        self.assertEqual(self.saved(), [])
        self.add(PRIME)
        self.remove(8)
        self.assertEqual(StreamingService.objects.filter(user=other).count(), 1)

    def test_needs_a_session(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_401_UNAUTHORIZED)


class MyServicesRestoreTests(ServicesTestCase):
    def bulk(self, *entries):
        return self.client.post(f"{URL}bulk/", {"entries": list(entries)}, format="json")

    def test_restore_keeps_the_time_and_skips_whats_there(self):
        self.add(PRIME)
        res = self.bulk({**NETFLIX, "addedAt": "2024-03-01T10:00:00Z"}, {**PRIME, "name": "Other"})
        self.assertEqual(res.data, {"added": 1, "skipped": 1, "ignored": 0, "overLimit": 0})
        rows = {s["providerId"]: s for s in self.client.get(URL).data}
        self.assertEqual(rows[8]["addedAt"], "2024-03-01T10:00:00Z")
        self.assertEqual(rows[119]["name"], PRIME["name"])

    def test_restore_fills_up_to_the_limit(self):
        self.fill(LIMIT - 1)
        res = self.bulk(*({"providerId": 1000 + i, "name": "b"} for i in range(3)))
        self.assertEqual((res.data["added"], res.data["overLimit"]), (1, 2))

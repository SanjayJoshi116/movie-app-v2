"""ranked-lists: a list kept in the user's own order."""
import threading
from datetime import timedelta

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from userdata.models import UserList, UserListItem

PASSWORD = "Xk9#mQ2vTz8p"


def _make_list(user, count, **fields):
    """A list whose media ids 1..count were added in that order (so the
    unranked order is count..1)."""
    user_list = UserList.objects.create(user=user, name="Top", **fields)
    start = timezone.now() - timedelta(days=1)
    for n in range(1, count + 1):
        UserListItem.objects.create(
            user_list=user_list, media_id=n, media_type="movie", title=f"T{n}", added_at=start + timedelta(minutes=n),
        )
    return user_list


def _ranks(user_list):
    """Stored (media_id, position) pairs, by position."""
    return list(user_list.items.order_by("position").values_list("media_id", "position"))


class RankedListTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="rhea", password=PASSWORD)
        self.client.force_authenticate(user=self.user)
        self.list = _make_list(self.user, 4)
        self.url = f"/api/lists/{self.list.pk}/"

    def rank(self, on=True):
        res = self.client.patch(self.url, {"ranked": on}, format="json")
        self.assertEqual(res.status_code, 200)
        return [i["mediaId"] for i in res.json()["items"]]

    def move(self, media_id, position):
        item = self.list.items.get(media_id=media_id)
        return self.client.post(f"{self.url}items/{item.pk}/move/", {"position": position}, format="json")

    def order(self):
        [row] = self.client.get("/api/lists/").json()["results"]
        return [i["mediaId"] for i in row["items"]]

    def assertGapless(self, expected):
        self.assertEqual(_ranks(self.list), [(media_id, n) for n, media_id in enumerate(expected, start=1)])
        self.assertEqual(self.order(), expected)

    def test_switching_on_keeps_the_shown_order(self):
        self.assertEqual(self.order(), [4, 3, 2, 1])
        self.assertEqual(self.rank(), [4, 3, 2, 1])
        self.assertGapless([4, 3, 2, 1])

    def test_off_and_on_restores_the_ranking_with_new_titles_last(self):
        self.rank()
        self.move(1, 1)
        self.assertEqual(self.rank(False), [4, 3, 2, 1])
        self.client.post(f"{self.url}items/", {"mediaId": 9, "mediaType": "movie", "title": "New"}, format="json")
        self.assertIsNone(self.list.items.get(media_id=9).position)
        self.client.delete(f"{self.url}items/{self.list.items.get(media_id=4).pk}/")
        self.rank()
        self.assertGapless([1, 3, 2, 9])

    def test_a_rename_leaves_the_ranking_alone(self):
        self.rank()
        res = self.client.patch(self.url, {"name": "Best"}, format="json").json()
        self.assertEqual((res["name"], res["ranked"]), ("Best", True))

    def test_moves(self):
        self.rank()
        for media_id, position, expected in (
            (2, 2, [4, 2, 3, 1]),     # up one
            (4, 2, [2, 4, 3, 1]),     # down one
            (1, 1, [1, 2, 4, 3]),     # to the top
            (1, 99, [2, 4, 3, 1]),    # past the end: last
            (4, 2, [2, 4, 3, 1]),     # where it already is
        ):
            with self.subTest(media_id=media_id, position=position):
                res = self.move(media_id, position)
                self.assertEqual(res.status_code, 200)
                self.assertEqual([i["mediaId"] for i in res.json()["items"]], expected)
                self.assertEqual([i["position"] for i in res.json()["items"]], [1, 2, 3, 4])
                self.assertGapless(expected)

    def test_bad_moves_are_refused(self):
        self.assertEqual(self.move(1, 1).status_code, 400)  # not ranked
        self.rank()
        for position in (0, -1, "x", None, 2**31):
            with self.subTest(position=position):
                self.assertEqual(self.move(1, position).status_code, 400)
        self.assertGapless([4, 3, 2, 1])

    def test_adds_go_last_in_request_order(self):
        self.rank()
        res = self.client.post(f"{self.url}items/", {"mediaId": 9, "mediaType": "movie", "title": "N"}, format="json")
        self.assertEqual(res.json()["position"], 5)
        # Already there: its rank stays.
        body = {"mediaId": 4, "mediaType": "movie", "title": "T4"}
        again = self.client.post(f"{self.url}items/", body, format="json")
        self.assertEqual(again.json()["position"], 1)
        self.client.post(f"{self.url}items/bulk/", {"mediaType": "movie", "entries": [
            {"mediaId": 12, "title": "A", "addedAt": "2020-01-01T00:00:00Z"},
            {"mediaId": 3, "title": "T3"},
            {"mediaId": 11, "title": "B"},
        ]}, format="json")
        self.assertGapless([4, 3, 2, 1, 9, 12, 11])

    def test_an_item_without_a_rank_is_last_and_numbered_by_the_next_change(self):
        self.rank()
        self.list.items.filter(media_id=4).update(position=None)
        self.assertEqual(self.order(), [3, 2, 1, 4])
        self.client.post(f"{self.url}items/", {"mediaId": 9, "mediaType": "movie", "title": "N"}, format="json")
        self.assertGapless([3, 2, 1, 4, 9])

    def test_removals_close_the_gaps(self):
        self.rank()
        self.client.delete(f"{self.url}items/{self.list.items.get(media_id=3).pk}/")
        self.assertGapless([4, 2, 1])
        body = {"items": [{"mediaId": 4, "mediaType": "movie"}]}
        self.client.post(f"{self.url}items/bulk-remove/", body, format="json")
        self.assertGapless([2, 1])
        self.client.delete(f"{self.url}items/clear/")
        self.client.post(f"{self.url}items/", {"mediaId": 9, "mediaType": "movie", "title": "N"}, format="json")
        self.assertGapless([9])

    def test_a_list_can_be_created_ranked(self):
        res = self.client.post("/api/lists/", {"name": "Copy", "ranked": True}, format="json")
        self.assertIs(res.json()["ranked"], True)
        self.assertIs(self.client.post("/api/lists/", {"name": "Plain"}, format="json").json()["ranked"], False)

    def test_other_users_list_is_unreachable(self):
        other = User.objects.create_user(username="otto", password=PASSWORD)
        theirs = _make_list(other, 2, ranked=True)
        item = theirs.items.get(media_id=1)
        # Through their list, and their item through this user's list.
        self.rank()
        for list_pk in (theirs.pk, self.list.pk):
            with self.subTest(list_pk=list_pk):
                res = self.client.post(f"/api/lists/{list_pk}/items/{item.pk}/move/", {"position": 1}, format="json")
                self.assertEqual(res.status_code, 404)
        res = self.client.patch(f"/api/lists/{theirs.pk}/", {"ranked": False}, format="json")
        self.assertEqual(res.status_code, 404)


class ConcurrentMoveTests(APITransactionTestCase):
    """Real commits, so the row lock is taken as in production."""

    def test_two_moves_at_once_leave_no_gap_or_repeat(self):
        user = User.objects.create_user(username="rhea", password=PASSWORD)
        user_list = _make_list(user, 6)
        first = APIClient()
        first.force_authenticate(user=user)
        first.patch(f"/api/lists/{user_list.pk}/", {"ranked": True}, format="json")
        barrier = threading.Barrier(2)
        codes = []

        def move(media_id, position):
            try:
                client = APIClient()
                client.force_authenticate(user=user)
                item = user_list.items.get(media_id=media_id)
                barrier.wait(timeout=10)
                res = client.post(
                    f"/api/lists/{user_list.pk}/items/{item.pk}/move/", {"position": position}, format="json",
                )
                codes.append(res.status_code)
            finally:
                connection.close()

        threads = [threading.Thread(target=move, args=args) for args in ((1, 1), (6, 4))]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)
        self.assertEqual(codes, [200, 200])
        self.assertEqual([position for _, position in _ranks(user_list)], [1, 2, 3, 4, 5, 6])
        self.assertEqual({media_id for media_id, _ in _ranks(user_list)}, {1, 2, 3, 4, 5, 6})

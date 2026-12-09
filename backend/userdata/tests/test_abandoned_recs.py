"""did-not-finish: shelf titles never seed a section and are never recommended."""
from userdata import recommendations
from userdata.models import AbandonedEntry

from .test_rated_seeds import _RatedBase
from .test_rec_sections_b5 import _keys, _record


class ShelfRecommendationTests(_RatedBase):
    def shelve(self, media_id, media_type="movie"):
        AbandonedEntry.objects.create(user=self.user, media_id=media_id, media_type=media_type, title=f"A{media_id}")

    def test_highly_rated_shelf_title_seeds_nothing(self):
        for i, score in ((1, 8), (2, 9), (3, 10)):
            self.rate(i, score)
        self.shelve(3)
        self.get_answers["/movie/3/similar"] = {"results": [_record(4001, "movie")]}
        keys = {s["key"] for s in recommendations._compute_for_you(self.user)}
        self.assertNotIn("because-movie-3", keys)
        seeds, _, _ = recommendations._seeds(self.user)  # the raw seeds still list it
        self.assertIn(3, [s.media_id for s in seeds])
        data = recommendations.SeedData(self.user, recommendations.FetchHealth())
        self.assertNotIn(3, [s.media_id for s in data.seeds])

    def test_shelf_title_is_never_shown(self):
        for i, score in ((1, 8), (2, 9), (3, 10)):
            self.rate(i, score)
        self.shelve(4001)
        self.get_answers["/movie/3/similar"] = {"results": [_record(4001, "movie"), _record(4002, "movie")]}
        sections = recommendations._compute_for_you(self.user)
        shown = {k for s in sections for k in _keys(s)}
        self.assertNotIn((4001, "movie"), shown)
        self.assertIn((4002, "movie"), shown)

    def test_excluded_keys_join_watched_rated_and_shelf(self):
        self.watch(1, [18])
        self.rate(2, 3)
        self.shelve(5, "tv")
        data = recommendations.SeedData(self.user, recommendations.FetchHealth())
        self.assertEqual(data.excluded_keys, {(1, "movie"), (2, "movie"), (5, "tv")})

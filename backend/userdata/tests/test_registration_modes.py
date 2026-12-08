from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.settings import api_settings
from rest_framework.test import APITestCase
from rest_framework.throttling import AnonRateThrottle

PASSWORD = "Xk9#mQ2vTz8p"
CLOSED = "Registration is closed on this server."
TIGHT_RATES = {**api_settings.DEFAULT_THROTTLE_RATES, "anon": "2/day"}


class RegistrationModeTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def _register(self, username="newbie", email="newbie@example.com"):
        return self.client.post(
            "/api/auth/register/", {"username": username, "email": email, "password": PASSWORD}, format="json"
        )

    def test_open_by_default_registers(self):
        res = self._register()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(username="newbie").exists())

    @override_settings(REGISTRATION="closed")
    def test_closed_refuses_and_creates_nothing(self):
        res = self._register()
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res.data, {"detail": CLOSED})
        self.assertFalse(User.objects.filter(username="newbie").exists())

    @override_settings(REGISTRATION="closed")
    def test_closed_answer_same_for_taken_username_and_bad_body(self):
        User.objects.create_user(username="taken", email="taken@example.com", password=PASSWORD)
        free = self._register()
        taken = self._register(username="taken", email="taken@example.com")
        bad = self.client.post("/api/auth/register/", ["junk"], format="json")
        for res in (taken, bad):
            self.assertEqual((res.status_code, res.data), (free.status_code, free.data))

    @override_settings(REGISTRATION="closed")
    def test_sign_in_still_works_when_closed(self):
        User.objects.create_user(username="old", password=PASSWORD)
        res = self.client.post("/api/auth/login/", {"username": "old", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_config_answers_the_mode(self):
        self.assertEqual(self.client.get("/api/auth/config/").data, {"registration": "open"})
        with self.settings(REGISTRATION="closed"):
            self.assertEqual(self.client.get("/api/auth/config/").data, {"registration": "closed"})

    def test_config_ignores_a_bad_token(self):
        res = self.client.get("/api/auth/config/", HTTP_AUTHORIZATION="Bearer not-a-token")
        self.assertEqual(res.status_code, status.HTTP_200_OK)


@patch.object(AnonRateThrottle, "THROTTLE_RATES", TIGHT_RATES)
class ConfigThrottleTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def test_config_never_throttled(self):
        for _ in range(10):
            res = self.client.get("/api/auth/config/")
            self.assertEqual(res.status_code, status.HTTP_200_OK)

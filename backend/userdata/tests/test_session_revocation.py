from datetime import timedelta
import threading

from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.db import connection, transaction
from django.test import TransactionTestCase
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from userdata import sessions
from userdata.auth_views import _revoke_all_refresh_tokens
from userdata.models import EndedSession
from userdata.tests.waiting import wait_for

PASSWORD = "Xk9#mQ2vTz8p"
NEW_PASSWORD = "N3w#Passw0rd!x"


class SessionTestCase(APITestCase):
    def setUp(self):
        cache.clear()  # anon/login/password_reset throttles share the cache
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="max", email="max@example.com", password=PASSWORD)

    def _login(self, password=PASSWORD):
        res = self.client.post("/api/auth/login/", {"username": "max", "password": password}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        return res.data["access"], res.data["refresh"]

    def _refresh(self, token):
        return self.client.post("/api/auth/token/refresh/", {"refresh": token}, format="json")

    def _logout(self, token):
        return self.client.post("/api/auth/logout/", {"refresh": token}, format="json")


class LogoutTests(SessionTestCase):
    def test_logged_out_token_cannot_refresh(self):
        _, refresh = self._login()
        res = self._logout(refresh)  # no Authorization header at all
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(self._refresh(refresh).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_malformed_token_is_client_error(self):
        res = self._logout("not-a-jwt")
        self.assertGreaterEqual(res.status_code, 400)
        self.assertLess(res.status_code, 500)

    def test_already_blacklisted_token_is_client_error(self):
        _, refresh = self._login()
        self._logout(refresh)
        res = self._logout(refresh)
        self.assertGreaterEqual(res.status_code, 400)
        self.assertLess(res.status_code, 500)

    def test_deleted_user_token_is_not_server_error(self):
        _, refresh = self._login()
        self.user.delete()
        res = self._logout(refresh)
        self.assertLess(res.status_code, 500)


class PasswordResetRevocationTests(SessionTestCase):
    def test_reset_revokes_original_and_rotated_tokens(self):
        _, first = self._login()
        rotated = self._refresh(first).data["refresh"]  # rotation blacklists `first`, issues `rotated`
        _, other_device = self._login()

        self.user.refresh_from_db()  # sign-in set last_login, part of the reset token
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        res = self.client.post("/api/auth/password-reset/confirm/", {
            "uid": uid, "token": token, "new_password": NEW_PASSWORD,
        }, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        for t in (rotated, other_device):
            self.assertEqual(self._refresh(t).status_code, status.HTTP_401_UNAUTHORIZED)


class ProfilePasswordChangeTests(SessionTestCase):
    def _patch(self, access, **data):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        try:
            return self.client.patch("/api/auth/profile/", data, format="json")
        finally:
            self.client.credentials()

    def test_change_returns_working_pair_and_revokes_others(self):
        access, refresh = self._login()
        _, other_device = self._login()
        res = self._patch(access, current_password=PASSWORD, new_password=NEW_PASSWORD)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["username"], "max")
        self.assertIn("access", res.data)
        self.assertIn("refresh", res.data)

        self.assertEqual(self._refresh(refresh).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self._refresh(other_device).status_code, status.HTTP_401_UNAUTHORIZED)
        new = self._refresh(res.data["refresh"])
        self.assertEqual(new.status_code, status.HTTP_200_OK)
        # ...and keeps working across further rotations.
        self.assertEqual(self._refresh(new.data["refresh"]).status_code, status.HTTP_200_OK)

    def test_name_only_change_issues_no_tokens_and_revokes_nothing(self):
        access, refresh = self._login()
        res = self._patch(access, first_name="Max")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertNotIn("access", res.data)
        self.assertNotIn("refresh", res.data)
        self.assertEqual(self._refresh(refresh).status_code, status.HTTP_200_OK)


class RevokeAllCostTests(SessionTestCase):
    def test_constant_queries_and_only_live_tokens_blacklisted(self):
        past = timezone.now() - timedelta(days=1)
        OutstandingToken.objects.bulk_create([
            OutstandingToken(user=self.user, jti=f"old-{i}", token=f"old-{i}", expires_at=past)
            for i in range(200)
        ])
        _, live_a = self._login()
        _, live_b = self._login()
        self._logout(live_b)  # already blacklisted: must not conflict

        with self.assertNumQueries(2):
            _revoke_all_refresh_tokens(self.user)

        for token in (live_a, live_b):
            self.assertEqual(self._refresh(token).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(BlacklistedToken.objects.filter(token__jti__startswith="old-").exists())


class SafeTokenRefreshRegressionTests(SessionTestCase):
    def test_deleted_user_refresh_is_401_not_500(self):
        _, refresh = self._login()
        self.user.delete()
        self.assertEqual(self._refresh(refresh).status_code, status.HTTP_401_UNAUTHORIZED)


# ── signed-in-devices ─────────────────────────────────────────────────────────

CHROME_WIN = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)
FIREFOX_ANDROID = "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0"


class NamedSessionTestCase(SessionTestCase):
    def _login_as(self, ua=CHROME_WIN, username="max", password=PASSWORD):
        res = self.client.post(
            "/api/auth/login/", {"username": username, "password": password}, format="json", HTTP_USER_AGENT=ua,
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        return res.data["access"], res.data["refresh"]

    def _refresh_as(self, token, ua=CHROME_WIN):
        return self.client.post("/api/auth/token/refresh/", {"refresh": token}, format="json", HTTP_USER_AGENT=ua)

    def _as(self, access, method, url, data=None):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        try:
            return getattr(self.client, method)(url, data or {}, format="json")
        finally:
            self.client.credentials()

    def _sessions(self, access):
        res = self._as(access, "get", "/api/auth/sessions/")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        return res.data["sessions"]

    @staticmethod
    def _claims(raw):
        token = RefreshToken(raw)
        return {k: token.get(k) for k in ("sid", "dev", "sat")}

    def _old_token(self, user=None):
        """A refresh token issued before sessions were named: no claims."""
        return str(RefreshToken.for_user(user or self.user))


class SessionClaimTests(NamedSessionTestCase):
    def test_login_names_the_session(self):
        _, refresh = self._login_as()
        claims = self._claims(refresh)
        self.assertEqual(len(claims["sid"]), 32)
        self.assertEqual(claims["dev"], "Chrome on Windows")
        self.assertIsInstance(claims["sat"], int)
        # The stored copy the device list reads carries them too.
        row = OutstandingToken.objects.get(jti=RefreshToken(refresh)["jti"])
        self.assertEqual(self._claims(row.token), claims)

    def test_register_names_the_session(self):
        res = self.client.post(
            "/api/auth/register/",
            {"username": "newbie", "email": "newbie@example.com", "password": PASSWORD},
            format="json", HTTP_USER_AGENT=FIREFOX_ANDROID,
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(self._claims(res.data["refresh"])["dev"], "Firefox on Android")

    def test_unknown_agent_gets_generic_label(self):
        _, refresh = self._login_as(ua="<b>evil</b>")
        self.assertEqual(self._claims(refresh)["dev"], "Browser on Unknown system")

    def test_refresh_keeps_the_session(self):
        _, refresh = self._login_as()
        claims = self._claims(refresh)
        res = self._refresh_as(refresh, ua=FIREFOX_ANDROID)  # a later agent doesn't relabel it
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(self._claims(res.data["refresh"]), claims)
        self.assertEqual(AccessToken(res.data["access"])["sid"], claims["sid"])

    def test_password_change_keeps_the_session(self):
        access, refresh = self._login_as()
        claims = self._claims(refresh)
        res = self._as(access, "patch", "/api/auth/profile/",
                       {"current_password": PASSWORD, "new_password": NEW_PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(self._claims(res.data["refresh"]), claims)
        # The password claim still binds: the pre-change token is dead, the new one rotates.
        self.assertEqual(self._refresh_as(refresh).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self._refresh_as(res.data["refresh"]).status_code, status.HTTP_200_OK)

    def test_password_change_from_an_ended_session_starts_a_new_one(self):
        laptop_access, _ = self._login_as()
        phone_access, phone_refresh = self._login_as(ua=FIREFOX_ANDROID)
        ended_sid = self._claims(phone_refresh)["sid"]
        self._as(laptop_access, "delete", f"/api/auth/sessions/{ended_sid}/")
        res = self._as(phone_access, "patch", "/api/auth/profile/",
                       {"current_password": PASSWORD, "new_password": NEW_PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertNotEqual(self._claims(res.data["refresh"])["sid"], ended_sid)
        self.assertEqual(self._refresh_as(res.data["refresh"]).status_code, status.HTTP_200_OK)

    def test_old_token_gains_claims_and_stays_signed_in(self):
        res = self._refresh_as(self._old_token(), ua=FIREFOX_ANDROID)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        claims = self._claims(res.data["refresh"])
        self.assertTrue(claims["sid"])
        self.assertEqual(claims["dev"], "Firefox on Android")
        self.assertIsNone(claims["sat"])
        # ...and keeps them on the next rotation.
        again = self._refresh_as(res.data["refresh"])
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(self._claims(again.data["refresh"]), claims)


class EndedSessionRefreshTests(NamedSessionTestCase):
    def test_ended_session_refresh_is_rejected(self):
        laptop_access, laptop_refresh = self._login_as()
        _, phone_refresh = self._login_as(ua=FIREFOX_ANDROID)
        sid = self._claims(phone_refresh)["sid"]
        self.assertEqual(self._as(laptop_access, "delete", f"/api/auth/sessions/{sid}/").status_code,
                         status.HTTP_204_NO_CONTENT)
        self.assertEqual(self._refresh_as(phone_refresh).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self._refresh_as(laptop_refresh).status_code, status.HTTP_200_OK)


class RefreshRacingEndTests(TransactionTestCase):
    """Real commits on separate connections: a refresh that arrives while a
    session end is in progress waits for it (the user's row lock) and is
    refused, so no rotated token of the ended session survives."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="max", email="max@example.com", password=PASSWORD)

    def test_refresh_waits_for_the_end_and_is_refused(self):
        client = APIClient()
        res = client.post("/api/auth/login/", {"username": "max", "password": PASSWORD}, format="json",
                          HTTP_USER_AGENT=FIREFOX_ANDROID)
        phone_refresh = res.data["refresh"]
        sid = RefreshToken(phone_refresh)["sid"]
        result = {}

        def refresh():
            try:
                result["status"] = APIClient().post(
                    "/api/auth/token/refresh/", {"refresh": phone_refresh}, format="json",
                ).status_code
            finally:
                connection.close()

        with transaction.atomic():
            sessions.lock(self.user.pk)
            sessions.end(self.user, sessions.rows_by_session(self.user, live_only=False))
            thread = threading.Thread(target=refresh)
            thread.start()
            # Blocked on the row lock while the end is uncommitted.
            self.assertFalse(wait_for(lambda: "status" in result, timeout=0.5))
        thread.join(10)
        self.assertEqual(result.get("status"), status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(sessions.rows_by_session(self.user, live_only=True).get(sid, []), [])


class ListSessionsTests(NamedSessionTestCase):
    def test_two_devices_current_first(self):
        _, _ = self._login_as(ua=FIREFOX_ANDROID)
        laptop_access, laptop_refresh = self._login_as()
        listed = self._sessions(laptop_access)
        self.assertEqual(len(listed), 2)
        self.assertEqual(listed[0]["id"], self._claims(laptop_refresh)["sid"])
        self.assertTrue(listed[0]["current"])
        self.assertEqual(listed[0]["device"], "Chrome on Windows")
        self.assertFalse(listed[1]["current"])
        self.assertEqual(listed[1]["device"], "Firefox on Android")
        for s in listed:
            self.assertEqual(set(s), {"id", "device", "signedInAt", "lastActiveAt", "current"})
            self.assertIsNotNone(s["signedInAt"])
            self.assertIsNotNone(s["lastActiveAt"])

    def test_refreshed_session_listed_once(self):
        access, refresh = self._login_as()
        self._refresh_as(refresh)
        self.assertEqual(len(self._sessions(access)), 1)

    def test_signed_out_session_not_listed(self):
        laptop_access, _ = self._login_as()
        _, phone_refresh = self._login_as(ua=FIREFOX_ANDROID)
        self._logout(phone_refresh)
        listed = self._sessions(laptop_access)
        self.assertEqual([s["device"] for s in listed], ["Chrome on Windows"])

    def test_other_accounts_never_listed(self):
        User.objects.create_user(username="eve", email="eve@example.com", password=PASSWORD)
        self._login_as(ua=FIREFOX_ANDROID, username="eve")
        access, _ = self._login_as()
        self.assertEqual(len(self._sessions(access)), 1)

    def test_unnamed_caller_is_asked_to_renew(self):
        old = RefreshToken.for_user(self.user)
        res = self._as(str(old.access_token), "get", "/api/auth/sessions/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        renewed = self._refresh_as(str(old))
        listed = self._sessions(renewed.data["access"])
        self.assertEqual([s["current"] for s in listed], [True])

    def test_ended_session_never_listed(self):
        """Even with a row that escaped the blacklist."""
        access, _ = self._login_as()
        _, phone = self._login_as(ua=FIREFOX_ANDROID)
        sessions.record_ended(self.user, [self._claims(phone)["sid"]])
        self.assertEqual([s["device"] for s in self._sessions(access)], ["Chrome on Windows"])

    def test_old_session_listed_as_unknown_device(self):
        self._old_token()
        access, _ = self._login_as()
        old = [s for s in self._sessions(access) if not s["current"]]
        self.assertEqual(len(old), 1)
        self.assertEqual(old[0]["device"], "Unknown device")
        self.assertIsNone(old[0]["id"])
        self.assertIsNone(old[0]["signedInAt"])


class EndSessionTests(NamedSessionTestCase):
    def test_own_session_refused(self):
        access, refresh = self._login_as()
        sid = self._claims(refresh)["sid"]
        res = self._as(access, "delete", f"/api/auth/sessions/{sid}/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._refresh_as(refresh).status_code, status.HTTP_200_OK)

    def test_another_accounts_session_is_not_found(self):
        User.objects.create_user(username="eve", email="eve@example.com", password=PASSWORD)
        _, eve_refresh = self._login_as(username="eve")
        access, _ = self._login_as()
        res = self._as(access, "delete", f"/api/auth/sessions/{self._claims(eve_refresh)['sid']}/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self._refresh_as(eve_refresh).status_code, status.HTTP_200_OK)

    def test_unknown_id_is_not_found(self):
        access, _ = self._login_as()
        res = self._as(access, "delete", "/api/auth/sessions/nope/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_ended_rows_expire_and_are_pruned(self):
        access, _ = self._login_as()
        stale = EndedSession.objects.create(user=self.user, sid="old", expires_at=timezone.now() - timedelta(days=1))
        _, phone_refresh = self._login_as(ua=FIREFOX_ANDROID)
        self._as(access, "delete", f"/api/auth/sessions/{self._claims(phone_refresh)['sid']}/")
        self.assertFalse(EndedSession.objects.filter(pk=stale.pk).exists())
        ended = EndedSession.objects.get(user=self.user)
        self.assertGreater(ended.expires_at, timezone.now() + timedelta(days=6))


class EndOtherSessionsTests(NamedSessionTestCase):
    def _end_others(self, access):
        return self._as(access, "post", "/api/auth/sessions/end-others/")

    def test_ends_labelled_and_unlabelled_sessions(self):
        _, phone = self._login_as(ua=FIREFOX_ANDROID)
        _, tablet = self._login_as()
        old = self._old_token()
        access, refresh = self._login_as()
        res = self._end_others(access)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {"ended": 3})
        for token in (phone, tablet, old):
            self.assertEqual(self._refresh_as(token).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self._refresh_as(refresh).status_code, status.HTTP_200_OK)
        self.assertEqual(len(self._sessions(access)), 1)

    def test_only_this_device(self):
        access, refresh = self._login_as()
        res = self._end_others(access)
        self.assertEqual(res.data, {"ended": 0})
        self.assertEqual(self._refresh_as(refresh).status_code, status.HTTP_200_OK)

    def test_session_mid_rotation_is_ended(self):
        """Its old row is blacklisted and its new one not yet written: the id
        still comes from the blacklisted row, so the new token is refused."""
        _, phone = self._login_as(ua=FIREFOX_ANDROID)
        sid = self._claims(phone)["sid"]
        BlacklistedToken.objects.create(token=OutstandingToken.objects.get(jti=RefreshToken(phone)["jti"]))
        access, _ = self._login_as()
        self._end_others(access)
        self.assertTrue(EndedSession.objects.filter(sid=sid).exists())
        # The rotation finishing now: a fresh token of the same session.
        rotated = RefreshToken(phone, verify=False)
        rotated.set_jti()
        rotated.set_exp()
        rotated.outstand()
        self.assertEqual(self._refresh_as(str(rotated)).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_caller_without_session_id_is_asked_to_renew(self):
        """401, so the client refreshes (which names its session) and retries."""
        _, phone = self._login_as(ua=FIREFOX_ANDROID)
        old = RefreshToken.for_user(self.user)
        res = self._end_others(str(old.access_token))
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(res.data["code"], "session_unnamed")
        self.assertEqual(self._refresh_as(phone).status_code, status.HTTP_200_OK)
        # The renewed token carries an id, and the retry works.
        renewed = self._refresh_as(str(old))
        self.assertEqual(renewed.status_code, status.HTTP_200_OK)
        self.assertEqual(self._end_others(renewed.data["access"]).data, {"ended": 1})


class SessionEndpointAuthTests(NamedSessionTestCase):
    def test_signed_out_requests_refused(self):
        for method, url in (("get", "/api/auth/sessions/"), ("delete", "/api/auth/sessions/abc/"),
                            ("post", "/api/auth/sessions/end-others/")):
            with self.subTest(url=url):
                res = getattr(self.client, method)(url, {}, format="json")
                self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

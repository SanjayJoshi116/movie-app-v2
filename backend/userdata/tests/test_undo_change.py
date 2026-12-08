"""undo-account-change: the "this wasn't me" link in the email-change and
username-change notices hands the account back to the notified mailbox."""
import re
from contextlib import contextmanager
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail, signing
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from userdata import auth_views
from userdata.models import LoginFailure, Profile

PASSWORD = "Xk9#mQ2vTz8p"
NEW_PASSWORD = "N3w#Passw0rd!x"
PROFILE = "/api/auth/profile/"
UNDO = "/api/auth/undo-change/"
INVALID = {"detail": auth_views.UNDO_LINK_INVALID}
OLD = "ivy@example.com"
INTRUDER = "intruder@example.com"


class UndoChangeTestCase(APITestCase):
    def setUp(self):
        cache.clear()  # throttle counters
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="ivy", email=OLD, password=PASSWORD)
        login = self.client.post("/api/auth/login/", {"username": "ivy", "password": PASSWORD}, format="json")
        self.access, self.refresh = login.data["access"], login.data["refresh"]

    @contextmanager
    def _mail_sent(self):
        """Run on-commit callbacks, with the background send inline."""
        with patch("userdata.auth_views._in_background", side_effect=lambda send: send()), \
                self.captureOnCommitCallbacks(execute=True):
            yield

    def _patch(self, **data):
        """A profile change made with the account's tokens (the intruder's, in these tests)."""
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access}")
        with self._mail_sent():
            res = client.patch(PROFILE, data, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        return res

    @staticmethod
    def _undo_token_in(message):
        match = re.search(r"/undo-change/(\S+)", message.body)
        assert match, message.body
        return match.group(1)

    def _notice(self, subject_word):
        notices = [m for m in mail.outbox if subject_word in m.subject.lower() and "/undo-change/" in m.body]
        self.assertEqual(len(notices), 1, [m.subject for m in mail.outbox])
        return notices[0]

    def _undo(self, token):
        with self._mail_sent():
            return APIClient().post(UNDO, {"token": token}, format="json")  # no sign-in

    def _sign_in(self, username, password):
        return APIClient().post("/api/auth/login/", {"username": username, "password": password}, format="json")

    def _reset_mails(self):
        return [m for m in mail.outbox if "/reset-password/" in m.body]


class NoticeTests(UndoChangeTestCase):
    def test_email_change_notice_carries_the_link_and_no_support(self):
        self._patch(email=INTRUDER, current_password=PASSWORD)
        notice = self._notice("email")
        self.assertEqual(notice.to, [OLD])
        self.assertIn("changed", notice.body)
        self.assertIn("works for 7 days", notice.body)
        self.assertNotIn("support", notice.body.lower())

    def test_username_change_notice_names_both_and_carries_the_link(self):
        self._patch(username="ivy2", current_password=PASSWORD)
        notice = self._notice("username")
        self.assertEqual(notice.to, [OLD])
        self.assertIn("from ivy to ivy2", notice.body)
        self.assertIn("works for 7 days", notice.body)
        self.assertNotIn("support", notice.body.lower())

    def test_link_gives_away_nothing_about_the_password_hash(self):
        self._patch(email=INTRUDER, current_password=PASSWORD)
        payload = signing.loads(self._undo_token_in(self._notice("email")), salt=auth_views.UNDO_CHANGE_SALT)
        self.user.refresh_from_db()
        self.assertEqual(set(payload), {"u", "e", "p"})
        self.assertNotIn(payload["p"], self.user.password)
        self.assertNotEqual(payload["p"], self.user.password)


class SecureAccountTests(UndoChangeTestCase):
    def _taken_over(self):
        """The intruder changes the address; returns the link the owner received."""
        self._patch(email=INTRUDER, current_password=PASSWORD)
        token = self._undo_token_in(self._notice("email"))
        mail.outbox.clear()
        return token

    def test_taking_the_account_back(self):
        token = self._taken_over()
        LoginFailure.objects.create(
            key=auth_views._login_failure_key("ivy"), count=3, window_start=timezone.now(),
        )
        res = self._undo(token)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        # Generic: no address in the answer.
        self.assertNotIn("@", str(res.data))
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, OLD)
        self.assertTrue(self.user.has_usable_password())
        # The previous password no longer signs in.
        self.assertEqual(self._sign_in("ivy", PASSWORD).status_code, status.HTTP_401_UNAUTHORIZED)
        # Every session ends: refresh and the already-issued access token.
        self.assertEqual(
            APIClient().post("/api/auth/token/refresh/", {"refresh": self.refresh}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        stale = APIClient()
        stale.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access}")
        self.assertEqual(stale.get(PROFILE).status_code, status.HTTP_401_UNAUTHORIZED)
        # Only the sign-in above counts: the earlier failures were cleared.
        failures = LoginFailure.objects.filter(key=auth_views._login_failure_key("ivy")).first()
        self.assertEqual(failures.count if failures else 0, 1)
        # The restored address is proven.
        self.assertTrue(Profile.objects.get(user=self.user).email_verified)

    def test_reset_mail_reaches_the_old_address_and_works_end_to_end(self):
        token = self._taken_over()
        self._undo(token)
        resets = self._reset_mails()
        self.assertEqual([m.to for m in resets], [[OLD]])
        self.assertIn("sign in as ivy", resets[0].body)
        self.assertIn("expires in 1 hour", resets[0].body)
        uid, reset_token = re.search(r"/reset-password/([^/\s]+)/(\S+)", resets[0].body).groups()
        res = APIClient().post(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": reset_token, "new_password": NEW_PASSWORD}, format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(self._sign_in("ivy", NEW_PASSWORD).status_code, status.HTTP_200_OK)

    def test_page_load_alone_changes_nothing(self):
        self._taken_over()  # the link exists, but is never posted
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, INTRUDER)
        self.assertEqual(self._sign_in("ivy", PASSWORD).status_code, status.HTTP_200_OK)

    def test_username_notice_link_keeps_the_current_username(self):
        self._patch(username="ivy2", email=INTRUDER, current_password=PASSWORD)
        token = self._undo_token_in(self._notice("username"))
        mail.outbox.clear()
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual((self.user.username, self.user.email), ("ivy2", OLD))
        self.assertIn("sign in as ivy2", self._reset_mails()[0].body)

    def test_change_that_also_changed_the_password_is_bound_to_the_new_one(self):
        self._patch(email=INTRUDER, current_password=PASSWORD, new_password=NEW_PASSWORD)
        token = self._undo_token_in(self._notice("email"))
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)
        self.assertEqual(self._sign_in("ivy", NEW_PASSWORD).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_reset_committed_after_authentication_still_gives_a_working_link(self):
        # The request's user was read at authentication; a password reset
        # commits before the update saves. The link is bound to the hash in
        # force, not the stale copy's.
        real = auth_views._email_taken_under_lock

        def reset_meanwhile(*args, **kwargs):
            User.objects.filter(pk=self.user.pk).update(password=make_password(NEW_PASSWORD))
            return real(*args, **kwargs)

        with patch("userdata.auth_views._email_taken_under_lock", side_effect=reset_meanwhile):
            self._patch(email=INTRUDER, current_password=PASSWORD)
        token = self._undo_token_in(self._notice("email"))
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)

    def test_takes_the_address_lock_before_the_row_lock(self):
        # Profile updates take them in that order; the other order deadlocks.
        token = self._taken_over()
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)
        sql = [q["sql"] for q in queries.captured_queries]
        advisory = next(i for i, q in enumerate(sql) if "pg_advisory_xact_lock" in q)
        row = next(i for i, q in enumerate(sql) if 'FROM "auth_user"' in q and "FOR UPDATE" in q)
        self.assertLess(advisory, row)

    def test_old_address_taken_meanwhile_clears_the_email_and_still_mails(self):
        token = self._taken_over()
        User.objects.create_user(username="squatter", email=OLD, password=PASSWORD)
        Profile.objects.create(user=self.user, email_verified=True)
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "")
        self.assertFalse(Profile.objects.get(user=self.user).email_verified)
        self.assertEqual(self._sign_in("ivy", PASSWORD).status_code, status.HTTP_401_UNAUTHORIZED)
        resets = self._reset_mails()
        self.assertEqual([m.to for m in resets], [[OLD]])
        # No "Forgot password?" hint: the account has no address to send it to.
        self.assertNotIn("Forgot password", resets[0].body)

    def test_a_failure_midway_rolls_everything_back_and_the_link_still_works(self):
        token = self._taken_over()
        with patch("userdata.auth_views._revoke_all_refresh_tokens", side_effect=RuntimeError("boom")), \
                self.assertRaises(RuntimeError):
            self._undo(token)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, INTRUDER)
        self.assertEqual(self._sign_in("ivy", PASSWORD).status_code, status.HTTP_200_OK)
        self.assertEqual(self._reset_mails(), [])
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)

    def test_a_raising_mail_backend_doesnt_fail_the_request(self):
        token = self._taken_over()
        with patch("django.core.mail.send_mail", side_effect=OSError("smtp down")), \
                self.assertLogs("userdata.auth_views", level="ERROR"):
            res = self._undo(token)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, OLD)


class LinkLifetimeTests(UndoChangeTestCase):
    def _link(self):
        self._patch(email=INTRUDER, current_password=PASSWORD)
        token = self._undo_token_in(self._notice("email"))
        mail.outbox.clear()
        return token

    def _refused(self, token):
        res = self._undo(token)
        self.assertEqual((res.status_code, res.data), (status.HTTP_400_BAD_REQUEST, INVALID))
        self.assertEqual(self._reset_mails(), [])

    def test_works_once(self):
        token = self._link()
        self.assertEqual(self._undo(token).status_code, status.HTTP_200_OK)
        mail.outbox.clear()
        self._refused(token)

    def test_expires_after_seven_days(self):
        token = self._link()
        later = timezone.now() + timedelta(days=7, minutes=1)
        with patch("django.core.signing.time.time", return_value=later.timestamp()):
            self._refused(token)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, INTRUDER)

    def test_a_later_password_change_ends_it(self):
        token = self._link()
        self.user.set_password(NEW_PASSWORD)
        self.user.save(update_fields=["password"])
        self._refused(token)

    # More cases than the endpoint's hourly limit allows one client.
    @patch("userdata.auth_views.UndoChangeThrottle.get_rate", return_value="1000/hour")
    def test_unusable_tokens_share_one_answer(self, _rate):
        token = self._link()
        self.user.refresh_from_db()
        digest = auth_views._password_digest(self.user.password)
        gone = User.objects.create_user(username="gone", email="gone@example.com", password=PASSWORD)
        gone_token = auth_views._undo_token(gone.pk, "gone@example.com", gone.password)
        gone.delete()
        off = User.objects.create_user(username="off", email="off@example.com", password=PASSWORD, is_active=False)
        shapes = [
            signing.dumps(payload, salt=auth_views.UNDO_CHANGE_SALT)
            for payload in ([self.user.pk, OLD, digest], {"u": str(self.user.pk), "e": OLD, "p": digest},
                            {"u": True, "e": OLD, "p": digest}, {"u": self.user.pk, "p": digest},
                            {"u": self.user.pk, "e": OLD}, {"u": self.user.pk, "e": OLD, "p": "wrong"}, "text")
        ]
        cases = {
            "tampered": token[:-2] + ("aa" if not token.endswith("aa") else "bb"),
            "other salt": signing.dumps({"u": self.user.pk, "e": OLD, "p": digest}, salt="something-else"),
            "deleted account": gone_token,
            "inactive account": auth_views._undo_token(off.pk, "off@example.com", off.password),
            "blank": "",
            "junk": "not-a-token",
            **{f"shape {i}": t for i, t in enumerate(shapes)},
        }
        for name, bad in cases.items():
            with self.subTest(name):
                self._refused(bad)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, INTRUDER)

    def test_missing_token_and_array_body_are_400(self):
        self.assertEqual(APIClient().post(UNDO, {}, format="json").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(APIClient().post(UNDO, [1, 2], format="json").status_code, status.HTTP_400_BAD_REQUEST)

    @patch("userdata.auth_views.UndoChangeThrottle.get_rate", return_value="2/hour")
    def test_has_its_own_rate_limit(self, _rate):
        client = APIClient()
        codes = [client.post(UNDO, {"token": "junk"}, format="json").status_code for _ in range(3)]
        self.assertEqual(codes, [400, 400, 429])

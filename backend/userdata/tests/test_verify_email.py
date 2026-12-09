"""verify-email: a confirmation link for a new or changed address. Soft: an
unverified address never blocks anything."""
import re
from contextlib import contextmanager
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.core import mail, signing
from django.core.cache import cache
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from userdata import auth_views
from userdata.models import Profile

PASSWORD = "Xk9#mQ2vTz8p"
REGISTER = "/api/auth/register/"
PROFILE = "/api/auth/profile/"
SEND = "/api/auth/verify-email/send/"
CONFIRM = "/api/auth/verify-email/confirm/"
INVALID = {"detail": auth_views.VERIFY_LINK_INVALID}


class VerifyEmailTestCase(APITestCase):
    def setUp(self):
        cache.clear()  # throttle counters
        self.addCleanup(cache.clear)

    @contextmanager
    def _mail_sent(self):
        """Run on-commit callbacks, with the background send inline."""
        with patch("userdata.auth_views._in_background", side_effect=lambda send: send()), \
                self.captureOnCommitCallbacks(execute=True):
            yield

    def _user(self, username="ivy", email="ivy@example.com"):
        user = User.objects.create_user(username=username, email=email, password=PASSWORD)
        self.client.force_authenticate(user=user)
        return user

    @staticmethod
    def _verified(user):
        return Profile.objects.filter(user=user, email_verified=True).exists()

    @staticmethod
    def _token_in(message):
        match = re.search(r"/verify-email/(\S+)", message.body)
        assert match, message.body
        return match.group(1)

    def _confirm(self, token, client=None):
        return (client or APIClient()).post(CONFIRM, {"token": token}, format="json")


class SendingTests(VerifyEmailTestCase):
    def test_register_with_an_address_mails_a_link(self):
        with self._mail_sent():
            res = self.client.post(
                REGISTER, {"username": "newbie", "email": "newbie@example.com", "password": PASSWORD}, format="json",
            )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertIs(res.data["user"]["email_verified"], False)
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["newbie@example.com"])
        self.assertIn("works for 3 days", message.body)
        self.assertIn("ignore", message.body)
        self.assertEqual(self._confirm(self._token_in(message)).status_code, status.HTTP_200_OK)

    def test_register_without_an_address_mails_nothing(self):
        with self._mail_sent():
            res = self.client.post(REGISTER, {"username": "newbie", "email": "", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(mail.outbox, [])

    def test_link_is_built_on_frontend_url(self):
        with override_settings(FRONTEND_URL="https://cinedb.example.com"), self._mail_sent():
            self.client.post(
                REGISTER, {"username": "newbie", "email": "newbie@example.com", "password": PASSWORD}, format="json",
            )
        self.assertIn("\nhttps://cinedb.example.com/verify-email/", mail.outbox[0].body)

    def test_mail_waits_for_commit(self):
        with patch("userdata.auth_views._in_background") as background, \
                self.captureOnCommitCallbacks(execute=False) as callbacks:
            self.client.post(
                REGISTER, {"username": "newbie", "email": "newbie@example.com", "password": PASSWORD}, format="json",
            )
        background.assert_not_called()
        self.assertEqual(len(callbacks), 1)

    def test_mail_backend_failure_fails_nothing(self):
        with patch("django.core.mail.send_mail", side_effect=OSError("smtp down")), \
                self.assertLogs("userdata.auth_views", level="ERROR"), self._mail_sent():
            res = self.client.post(
                REGISTER, {"username": "newbie", "email": "newbie@example.com", "password": PASSWORD}, format="json",
            )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = self._user()
        with patch("django.core.mail.send_mail", side_effect=OSError("smtp down")), \
                self.assertLogs("userdata.auth_views", level="ERROR"), self._mail_sent():
            res = self.client.patch(
                PROFILE, {"email": "other@example.com", "current_password": PASSWORD}, format="json",
            )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        user.refresh_from_db()
        self.assertEqual(user.email, "other@example.com")


class EmailChangeTests(VerifyEmailTestCase):
    def _change(self, email):
        with self._mail_sent():
            return self.client.patch(PROFILE, {"email": email, "current_password": PASSWORD}, format="json")

    def test_change_resets_and_mails_the_new_address(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        res = self._change("new@example.com")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertIs(res.data["email_verified"], False)
        self.assertFalse(self._verified(user))
        links = [m for m in mail.outbox if "/verify-email/" in m.body]
        self.assertEqual([m.to for m in links], [["new@example.com"]])

    def test_case_only_change_keeps_the_state_and_mails_nothing(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        res = self._change("IVY@example.com")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertIs(res.data["email_verified"], True)
        self.assertTrue(self._verified(user))
        self.assertEqual(mail.outbox, [])

    def test_change_to_blank_resets_without_a_link(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        res = self._change("")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertFalse(self._verified(user))
        self.assertEqual([m for m in mail.outbox if "/verify-email/" in m.body], [])

    def test_adding_an_address_to_an_account_without_one_mails_a_link(self):
        self._user(email="")
        res = self._change("first@example.com")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual([m.to for m in mail.outbox], [["first@example.com"]])

    def test_edit_that_keeps_the_address_changes_nothing(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        with self._mail_sent():
            res = self.client.patch(PROFILE, {"first_name": "Ivy", "email": "ivy@example.com"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertTrue(self._verified(user))
        self.assertEqual(mail.outbox, [])

    def test_refused_change_keeps_the_state(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        User.objects.create_user(username="other", email="taken@example.com", password=PASSWORD)
        res = self._change("taken@example.com")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(self._verified(user))
        self.assertEqual(mail.outbox, [])


class ConfirmTests(VerifyEmailTestCase):
    def _token(self, user, address=None):
        return auth_views._verification_token(user.pk, address or user.email)

    def test_confirm_signed_out_verifies(self):
        user = self._user()
        res = self._confirm(self._token(user))  # a client with no sign-in
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertNotIn("ivy@example.com", str(res.data))
        self.assertTrue(self._verified(user))
        self.assertIs(self.client.get(PROFILE).data["email_verified"], True)

    def test_confirm_twice_succeeds(self):
        user = self._user()
        token = self._token(user)
        self.assertEqual(self._confirm(token).status_code, status.HTTP_200_OK)
        self.assertEqual(self._confirm(token).status_code, status.HTTP_200_OK)
        self.assertTrue(self._verified(user))

    def test_confirm_with_an_existing_profile_row_keeps_its_other_fields(self):
        user = self._user()
        Profile.objects.create(user=user)
        self._confirm(self._token(user))
        self.assertTrue(self._verified(user))
        self.assertEqual(Profile.objects.filter(user=user).count(), 1)

    def test_check_and_flag_run_under_the_row_lock(self):
        # An email change takes the same row (its UPDATE) before marking the
        # new address unverified, so it can't commit between the address
        # check and the flag: it waits, or the check sees the new address.
        user = self._user()
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(self._confirm(self._token(user)).status_code, status.HTTP_200_OK)
        sql = [q["sql"] for q in queries.captured_queries]
        lock = next(i for i, q in enumerate(sql) if 'FROM "auth_user"' in q and "FOR UPDATE" in q)
        flag = next(i for i, q in enumerate(sql) if '"userdata_profile"' in q and q.startswith(("UPDATE", "INSERT")))
        self.assertLess(lock, flag)

    def test_address_match_ignores_case(self):
        user = self._user(email="Ivy@Example.com")
        self.assertEqual(self._confirm(self._token(user, "ivy@example.com")).status_code, status.HTTP_200_OK)

    # More cases than the endpoint's hourly limit would leave room for.
    @patch("userdata.auth_views.VerifyEmailConfirmThrottle.get_rate", return_value="1000/hour")
    def test_unusable_links_share_one_answer(self, _rate):
        user = self._user()
        good = self._token(user)
        stale = self._token(user, "old@example.com")  # the address changed since
        gone_user = User.objects.create_user(username="gone", email="gone@example.com", password=PASSWORD)
        gone = self._token(gone_user)
        gone_user.delete()
        inactive_user = User.objects.create_user(username="off", email="off@example.com", password=PASSWORD,
                                                 is_active=False)
        other_salt = signing.dumps({"u": user.pk, "e": user.email}, salt="something-else")
        wrong_shape = [
            signing.dumps(payload, salt=auth_views.EMAIL_VERIFY_SALT)
            for payload in ([user.pk, user.email], {"u": str(user.pk), "e": user.email}, {"u": True, "e": user.email},
                            {"u": user.pk}, {"u": user.pk, "e": ""}, "text")
        ]
        cases = {
            "tampered": good[:-2] + ("aa" if not good.endswith("aa") else "bb"),
            "stale address": stale,
            "deleted account": gone,
            "inactive account": self._token(inactive_user),
            "other salt": other_salt,
            "blank": "",
            "junk": "not-a-token",
            **{f"shape {i}": t for i, t in enumerate(wrong_shape)},
        }
        for name, token in cases.items():
            with self.subTest(name):
                res = self._confirm(token)
                self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(res.data, INVALID)
        self.assertFalse(self._verified(user))

    def test_expired_link_shares_that_answer(self):
        user = self._user()
        token = self._token(user)
        later = timezone.now() + timedelta(days=3, minutes=1)
        with patch("django.core.signing.time.time", return_value=later.timestamp()):
            res = self._confirm(token)
        self.assertEqual((res.status_code, res.data), (status.HTTP_400_BAD_REQUEST, INVALID))
        almost = timezone.now() + timedelta(days=2, hours=23)
        with patch("django.core.signing.time.time", return_value=almost.timestamp()):
            self.assertEqual(self._confirm(token).status_code, status.HTTP_200_OK)

    def test_link_for_the_old_address_dies_with_the_change(self):
        user = self._user()
        old_link = self._token(user)
        with self._mail_sent():
            self.client.patch(PROFILE, {"email": "new@example.com", "current_password": PASSWORD}, format="json")
        self.assertEqual(self._confirm(old_link).data, INVALID)
        self.assertFalse(self._verified(user))

    def test_missing_token_and_array_body_are_400(self):
        self.assertEqual(APIClient().post(CONFIRM, {}, format="json").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(APIClient().post(CONFIRM, [1, 2], format="json").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            APIClient().post(CONFIRM, {"token": "x" * 3000}, format="json").status_code, status.HTTP_400_BAD_REQUEST
        )

    def test_a_stale_sign_in_token_doesnt_block_confirming(self):
        user = self._user()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer not-a-real-token")
        self.assertEqual(self._confirm(self._token(user), client).status_code, status.HTTP_200_OK)

    @patch("userdata.auth_views.VerifyEmailConfirmThrottle.get_rate", return_value="2/hour")
    def test_confirm_has_its_own_rate_limit(self, _rate):
        client = APIClient()
        codes = [self._confirm("junk", client).status_code for _ in range(3)]
        self.assertEqual(codes, [400, 400, 429])


class SendAgainTests(VerifyEmailTestCase):
    def test_send_again_mails_the_account_address(self):
        user = self._user()
        with self._mail_sent():
            res = self.client.post(SEND)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual([m.to for m in mail.outbox], [["ivy@example.com"]])
        self.assertEqual(self._confirm(self._token_in(mail.outbox[0])).status_code, status.HTTP_200_OK)
        self.assertTrue(self._verified(user))

    def test_no_address_is_refused_with_a_reason(self):
        self._user(email="")
        with self._mail_sent():
            res = self.client.post(SEND)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email address", res.data["detail"])
        self.assertEqual(mail.outbox, [])

    def test_already_verified_is_refused_with_a_reason(self):
        user = self._user()
        Profile.objects.create(user=user, email_verified=True)
        with self._mail_sent():
            res = self.client.post(SEND)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("already verified", res.data["detail"])
        self.assertEqual(mail.outbox, [])

    def test_signed_out_is_refused(self):
        self.assertEqual(APIClient().post(SEND).status_code, status.HTTP_401_UNAUTHORIZED)

    @patch("userdata.auth_views.VerifyEmailSendThrottle.get_rate", return_value="2/hour")
    def test_rate_limited_per_user(self, _rate):
        self._user()
        with self._mail_sent():
            codes = [self.client.post(SEND).status_code for _ in range(3)]
            last = self.client.post(SEND)
        self.assertEqual(codes, [200, 200, 429])
        self.assertIn("Retry-After", last.headers)
        self.assertEqual(len(mail.outbox), 2)


class NeverBlocksTests(VerifyEmailTestCase):
    def test_unverified_account_signs_in_and_reads_its_profile(self):
        User.objects.create_user(username="old", email="old@example.com", password=PASSWORD)
        res = APIClient().post("/api/auth/login/", {"username": "old", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertIs(res.data["user"]["email_verified"], False)

    def test_existing_accounts_start_unverified_and_are_mailed_nothing(self):
        user = self._user()
        with self._mail_sent():
            res = self.client.get(PROFILE)
        self.assertIs(res.data["email_verified"], False)
        self.assertFalse(self._verified(user))
        self.assertEqual(mail.outbox, [])


class ResetVerifiesTests(VerifyEmailTestCase):
    """invite-by-mail: a completed reset proves the mailbox, like the confirm
    link (Django's reset token covers the address)."""

    RESET_CONFIRM = "/api/auth/password-reset/confirm/"
    NEW_PASSWORD = "Qw7!zLp3Rt6v"

    def _reset(self, user, token=None, password=None):
        return APIClient().post(self.RESET_CONFIRM, {
            "uid": urlsafe_base64_encode(force_bytes(user.pk)),
            "token": token or default_token_generator.make_token(user),
            "new_password": password or self.NEW_PASSWORD,
        }, format="json")

    def test_reset_marks_the_address_verified(self):
        user = self._user()
        res = self._reset(user)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertTrue(self._verified(user))

    def test_reset_without_an_address_stays_unverified(self):
        user = self._user(email="")
        res = self._reset(user)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertFalse(self._verified(user))

    def test_link_for_the_old_address_is_refused_after_a_change(self):
        user = self._user()
        token = default_token_generator.make_token(user)
        User.objects.filter(pk=user.pk).update(email="new@example.com")
        res = self._reset(user, token=token)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(self._verified(user))

    def test_change_between_the_checks_is_refused(self):
        # The address changes after the first token check but before the row
        # lock: the second check, on the locked row, refuses.

        user = self._user()
        token = default_token_generator.make_token(user)
        real_check = default_token_generator.check_token
        calls = []

        def check(u, t):
            ok = real_check(u, t)
            if not calls:
                User.objects.filter(pk=u.pk).update(email="moved@example.com")
            calls.append(ok)
            return ok

        with patch.object(auth_views.default_token_generator, "check_token", side_effect=check):
            res = self._reset(user, token=token)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(calls, [True, False])
        self.assertFalse(self._verified(user))
        self.assertTrue(User.objects.get(pk=user.pk).check_password(PASSWORD))

    def test_account_deleted_between_the_checks_is_refused_not_500(self):
        user = self._user()
        token = default_token_generator.make_token(user)
        real_check = default_token_generator.check_token

        def check(u, t):
            ok = real_check(u, t)
            User.objects.filter(pk=u.pk).delete()
            return ok

        with patch.object(auth_views.default_token_generator, "check_token", side_effect=check):
            res = self._reset(user, token=token)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_refused_resets_leave_the_flag(self):
        user = self._user()
        self.assertEqual(self._reset(user, token="bad-token").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._reset(user, password="12345678").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(self._verified(user))
        Profile.objects.update_or_create(user=user, defaults={"email_verified": True})
        self.assertEqual(self._reset(user, token="bad-token").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(self._verified(user))

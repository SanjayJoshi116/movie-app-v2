import io
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from rest_framework.test import APITestCase

PASSWORD = "Xk9#mQ2vTz8p"


def _create(username, *args, password=PASSWORD):
    out = io.StringIO()
    call_command("create_account", username, *args, "--password-stdin", stdin=io.StringIO(password + "\n"), stdout=out)
    return out.getvalue()


@override_settings(REGISTRATION="closed")
class CreateAccountTests(APITestCase):
    def test_creates_an_account_that_can_sign_in_while_closed(self):
        out = _create("owner", "--email", "owner@example.com")
        self.assertIn("Created account owner.", out)
        user = User.objects.get(username="owner")
        self.assertEqual(user.email, "owner@example.com")
        self.assertFalse(user.is_staff or user.is_superuser)
        res = self.client.post("/api/auth/login/", {"username": "owner", "password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_reads_the_password_from_stdin_without_a_prompt(self):
        with patch("getpass.getpass", side_effect=AssertionError("prompted")):
            _create("piped")
        self.assertTrue(User.objects.get(username="piped").check_password(PASSWORD))

    def test_prompts_twice_and_refuses_a_mismatch(self):
        with patch("getpass.getpass", side_effect=[PASSWORD, PASSWORD]):
            call_command("create_account", "prompted", stdout=io.StringIO())
        self.assertTrue(User.objects.filter(username="prompted").exists())
        with patch("getpass.getpass", side_effect=[PASSWORD, "different"]), \
                self.assertRaisesMessage(CommandError, "don't match"):
            call_command("create_account", "mismatch", stdout=io.StringIO())
        self.assertFalse(User.objects.filter(username="mismatch").exists())

    def _refused(self, username, *args, password=PASSWORD):
        with self.assertRaises(CommandError) as ctx:
            _create(username, *args, password=password)
        return str(ctx.exception)

    def test_refuses_a_taken_username(self):
        User.objects.create_user(username="taken", password=PASSWORD)
        message = self._refused("taken")
        self.assertIn("username", message)
        self.assertEqual(User.objects.filter(username="taken").count(), 1)

    def test_refuses_a_used_email_any_case(self):
        User.objects.create_user(username="first", email="shared@example.com", password=PASSWORD)
        message = self._refused("second", "--email", "SHARED@example.com")
        self.assertIn("email", message)
        self.assertFalse(User.objects.filter(username="second").exists())

    def test_refuses_weak_and_username_like_passwords(self):
        for username, password in (("weakling", "12345678"), ("samanthajones", "samanthajones1")):
            with self.subTest(password=password):
                message = self._refused(username, password=password)
                self.assertIn("password", message)
                self.assertFalse(User.objects.filter(username=username).exists())

    def test_refuses_an_empty_stdin(self):
        self.assertIn("No password", self._refused("blank", password=""))

    def test_failure_is_a_command_error_with_exit_status_one(self):
        # From the command line Django prints a CommandError to stderr and exits
        # with its returncode (run_from_argv isn't called here: it closes the
        # test database connection).
        User.objects.create_user(username="taken2", password=PASSWORD)
        with self.assertRaises(CommandError) as ctx:
            _create("taken2")
        self.assertEqual(ctx.exception.returncode, 1)
        self.assertTrue(str(ctx.exception).startswith("Account not created."))


class MessageFlatteningTests(APITestCase):
    def test_nested_errors_print_as_plain_messages(self):
        from userdata.management.commands.create_account import _messages

        errors = {
            "password": {"weak": ["Too short.", "Too common."]},
            "email": ["Enter a valid email address."],
            "non_field_errors": ["Pick another username."],
        }
        self.assertEqual(_messages(errors), [
            "password: Too short.",
            "password: Too common.",
            "email: Enter a valid email address.",
            "Pick another username.",
        ])

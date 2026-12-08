"""Create an ordinary account from the server, in either registration mode.

    python manage.py create_account alice --email alice@example.com
    printf '%s\n' "$PASSWORD" | python manage.py create_account alice --password-stdin

The password is never a command argument, which would land in shell history
and process lists. The same rules as registration apply: RegisterSerializer
(username, email, password validators against the account's details) and the
locked email check.
"""
import getpass
import sys

from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction

from userdata.auth_views import EMAIL_TAKEN, _email_taken_under_lock
from userdata.serializers import RegisterSerializer


def _messages(errors):
    """Flatten a serializer's errors to "field: message" lines."""
    lines = []
    for field, messages in errors.items():
        for message in _flat(messages):
            lines.append(f"{field}: {message}" if field != "non_field_errors" else message)
    return lines


def _flat(messages):
    """Every message under one field, however DRF nested them (lists, dicts)."""
    if isinstance(messages, dict):
        return [m for value in messages.values() for m in _flat(value)]
    if isinstance(messages, (list, tuple)):
        return [m for value in messages for m in _flat(value)]
    return [str(messages)]


class Command(BaseCommand):
    # Lets tests pass a stream in place of sys.stdin through call_command.
    stealth_options = ("stdin",)
    help = "Create an account under the same rules as registration (works when registration is closed)."

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("--email", default="", help="The account's email address (optional).")
        parser.add_argument(
            "--password-stdin",
            action="store_true",
            help="Read the password from the first line of standard input instead of prompting.",
        )

    def _password(self, options):
        if options["password_stdin"]:
            stream = options.get("stdin") or sys.stdin
            password = stream.readline().rstrip("\r\n")
            if not password:
                raise CommandError("No password on standard input.")
            return password
        password = getpass.getpass("Password: ")
        if password != getpass.getpass("Password (again): "):
            raise CommandError("The passwords don't match.")
        return password

    def handle(self, *args, **options):
        password = self._password(options)
        serializer = RegisterSerializer(
            data={"username": options["username"], "email": options["email"], "password": password}
        )
        if not serializer.is_valid():
            raise CommandError("Account not created.\n" + "\n".join(_messages(serializer.errors)))
        email = serializer.validated_data.get("email") or ""
        try:
            with transaction.atomic():
                if email and _email_taken_under_lock(email):
                    raise CommandError(f"Account not created.\nemail: {EMAIL_TAKEN}")
                user = serializer.save()
        except IntegrityError as exc:
            raise CommandError("Account not created.\nusername: This username is already taken.") from exc
        self.stdout.write(self.style.SUCCESS(f"Created account {user.username}."))

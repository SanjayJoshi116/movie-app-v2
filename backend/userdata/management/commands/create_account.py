"""Create an ordinary account from the server, in either registration mode.

    python manage.py create_account alice --email alice@example.com
    printf '%s\n' "$PASSWORD" | python manage.py create_account alice --password-stdin
    python manage.py create_account alice --email alice@example.com --invite

The password is never a command argument, which would land in shell history
and process lists. The same rules as registration apply: RegisterSerializer
(username, email, password validators against the account's details) and the
locked email check.

--invite (invite-by-mail) asks for no password: the account gets a random one
nobody sees, and its address is mailed a "set your password" link (the
password-reset link). The mail is sent here, not on a background thread,
which would die when the command exits.
"""
import getpass
import secrets
import sys

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction

from userdata.auth_views import EMAIL_TAKEN, INVITE_SUBJECT, _email_taken_under_lock, _invite_message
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
    help = (
        "Create an account under the same rules as registration (works when registration is closed). "
        "With --invite, mail the address a link to choose a password instead of setting one."
    )

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("--email", default="", help="The account's email address (optional).")
        parser.add_argument(
            "--password-stdin",
            action="store_true",
            help="Read the password from the first line of standard input instead of prompting.",
        )
        parser.add_argument(
            "--invite",
            action="store_true",
            help="Ask for no password: mail the address (--email, required) a link to choose one.",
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
        invite = options["invite"]
        if invite and not options["email"]:
            raise CommandError("Account not created.\n--invite needs an address: add --email.")
        if invite and options["password_stdin"]:
            raise CommandError("Account not created.\n--invite and --password-stdin can't be combined.")
        # A usable password nobody knows: the reset flow skips accounts with an
        # unusable one, so "Forgot password?" must keep working for them.
        password = secrets.token_urlsafe(32) if invite else self._password(options)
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
        if invite:
            self._send_invite(user)

    def _send_invite(self, user):
        try:
            send_mail(
                subject=INVITE_SUBJECT,
                message=_invite_message(user),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception as exc:
            # Broad on purpose, as in auth_views._mail_in_background: the
            # configured EMAIL_BACKEND's exception types vary by deploy. Only the
            # type is printed: SMTP error text can carry server details.
            raise CommandError(
                f"Account {user.username} was created, but the invite mail failed ({type(exc).__name__}).\n"
                f'They can use "Forgot password?" on the sign-in page with {user.email}.'
            ) from None
        self.stdout.write(f"Invite sent to {user.email}.")

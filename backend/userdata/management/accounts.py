"""Account creation shared by the `create_account` and `seed_demo` commands,
so both apply registration's rules: RegisterSerializer (username, email,
password validators against the account's details) and the locked email
check. The password comes from a prompt or standard input, never from an
argument, which would land in shell history and process lists."""
import getpass
import sys

from django.core.management.base import CommandError
from django.db import IntegrityError, transaction

from userdata.auth_views import EMAIL_TAKEN, _email_taken_under_lock
from userdata.serializers import RegisterSerializer


def add_password_stdin_argument(parser):
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="Read the password from the first line of standard input instead of prompting.",
    )


def read_password(options):
    """The password from standard input (--password-stdin; tests pass a
    `stdin` stream through call_command) or from two prompts."""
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


def messages(errors):
    """Flatten a serializer's errors to "field: message" lines."""
    lines = []
    for field, field_messages in errors.items():
        for message in _flat(field_messages):
            lines.append(f"{field}: {message}" if field != "non_field_errors" else message)
    return lines


def _flat(field_messages):
    """Every message under one field, however DRF nested them (lists, dicts)."""
    if isinstance(field_messages, dict):
        return [m for value in field_messages.values() for m in _flat(value)]
    if isinstance(field_messages, (list, tuple)):
        return [m for value in field_messages for m in _flat(value)]
    return [str(field_messages)]


USERNAME_TAKEN = "Account not created.\nusername: This username is already taken."


def create_user(username, email, password):
    """Create the account under registration's rules, or raise CommandError
    naming every broken rule. Runs in its own (possibly nested) transaction."""
    serializer = RegisterSerializer(data={"username": username, "email": email, "password": password})
    if not serializer.is_valid():
        raise CommandError("Account not created.\n" + "\n".join(messages(serializer.errors)))
    email = serializer.validated_data.get("email") or ""
    try:
        with transaction.atomic():
            if email and _email_taken_under_lock(email):
                raise CommandError(f"Account not created.\nemail: {EMAIL_TAKEN}")
            return serializer.save()
    except IntegrityError as exc:
        raise CommandError(USERNAME_TAKEN) from exc

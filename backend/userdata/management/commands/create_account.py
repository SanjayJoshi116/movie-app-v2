"""Create an ordinary account from the server, in either registration mode.

    python manage.py create_account alice --email alice@example.com
    printf '%s\n' "$PASSWORD" | python manage.py create_account alice --password-stdin
    python manage.py create_account alice --email alice@example.com --invite

The password is never a command argument, which would land in shell history
and process lists. The same rules as registration apply (shared with
seed_demo through userdata.management.accounts): RegisterSerializer
(username, email, password validators against the account's details) and the
locked email check.

--invite (invite-by-mail) asks for no password: the account gets a random one
nobody sees, and its address is mailed a "set your password" link (the
password-reset link). The mail is sent here, not on a background thread,
which would die when the command exits.
"""
import secrets

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError

from userdata.auth_views import INVITE_SUBJECT, _invite_message
from userdata.management.accounts import add_password_stdin_argument, create_user, read_password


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
        add_password_stdin_argument(parser)
        parser.add_argument(
            "--invite",
            action="store_true",
            help="Ask for no password: mail the address (--email, required) a link to choose one.",
        )

    def handle(self, *args, **options):
        invite = options["invite"]
        if invite and not options["email"]:
            raise CommandError("Account not created.\n--invite needs an address: add --email.")
        if invite and options["password_stdin"]:
            raise CommandError("Account not created.\n--invite and --password-stdin can't be combined.")
        # A usable password nobody knows: the reset flow skips accounts with an
        # unusable one, so "Forgot password?" must keep working for them.
        password = secrets.token_urlsafe(32) if invite else read_password(options)
        user = create_user(options["username"], options["email"], password)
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

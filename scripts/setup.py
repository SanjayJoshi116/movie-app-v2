#!/usr/bin/env python3
"""deploy-setup-kit: write a new deploy's settings.

    python3 scripts/setup.py              # asks a few questions
    python3 scripts/setup.py --non-interactive --answers answers.json

Writes, in the repository root:
  .env.docker  the backend's settings (secret key, TMDB key and session
               encryption key, hosts, mail, registration)
  .env.db      the database password, and nothing else
  .env         SITE_HOST for docker-compose.tls.yml (added when missing)

Asks only for what it can't generate. Generates SECRET_KEY, TMDB_SESSION_KEYS
and POSTGRES_PASSWORD from `secrets`/`os.urandom`. Never overwrites .env.docker
or .env.db, never prints a generated value, and writes owner-only files where
the system supports it. Standard library only, so it runs on any host with
Python 3; without Python, the README gives a one-line Docker equivalent.

Before writing it checks its output against the backend's production rules
(small copies here; userdata/tests/test_setup_script.py loads the written file
into the real settings, so the copies can't drift unnoticed).
"""
from __future__ import annotations

import argparse
import base64
import getpass
import json
import os
import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Django's W009 rule, as settings.py applies it with DEBUG off.
SECRET_KEY_MIN_LENGTH = 50
SECRET_KEY_MIN_UNIQUE_CHARACTERS = 5
SECRET_KEY_INSECURE_PREFIX = "django-insecure-"
HOST_NAME = re.compile(r"^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$")
SMTP = "django.core.mail.backends.smtp.EmailBackend"
CONSOLE = "django.core.mail.backends.console.EmailBackend"


class SetupError(Exception):
    """A refused answer or an existing file; the message is safe to print."""


def _ask(prompt: str, default: str | None = None, secret: bool = False) -> str:
    suffix = f" [{default}]" if default else ""
    while True:
        value = (getpass.getpass if secret else input)(f"{prompt}{suffix}: ").strip()
        if value or default is not None:
            return value or (default or "")
        print("  A value is needed.")


def _yes(prompt: str, default: bool) -> bool:
    answer = _ask(f"{prompt} (y/n)", "y" if default else "n").lower()
    return answer in ("y", "yes")


def interactive_answers() -> dict:
    print("CINE DB deploy setup. Generated secrets are written to the files, never shown.\n")
    answers: dict = {
        "host": _ask("Public host name (e.g. cinedb.example.com)"),
        "tls": _yes("Serve HTTPS with the bundled Caddy front (docker-compose.tls.yml)?", True),
        "tmdb_api_key": _ask("TMDB API key (input hidden)", secret=True),
    }
    if _yes("Send mail through SMTP? (no: mail is written to the backend log)", True):
        answers["mail"] = {
            "backend": "smtp",
            "host": _ask("SMTP host"),
            "port": _ask("SMTP port", "587"),
            "user": _ask("SMTP user"),
            "password": _ask("SMTP password (input hidden)", secret=True),
            "from": _ask("From address", ""),
        }
    else:
        answers["mail"] = {"backend": "console"}
    answers["registration"] = _ask("Registration: open or closed", "open").lower()
    return answers


def _env_value(value: str) -> str:
    """A value the operator typed, single-quoted: Compose then reads it
    literally (no `$` interpolation, `#` is not a comment). A single quote or a
    line break can't be written that way, so it is refused."""
    if "'" in value or "\n" in value or "\r" in value:
        raise SetupError("A value can't contain a single quote (') or a line break.")
    return f"'{value}'"


def build_files(answers: dict) -> tuple[dict[str, str], list[str], str]:
    """The env files' contents, the lines to print and the host name. Secrets
    go only into the contents."""
    host = str(answers.get("host", "")).strip().lower()
    if not HOST_NAME.match(host) or host == "localhost":
        raise SetupError("The host name must be a real DNS name, like cinedb.example.com.")
    tls = bool(answers.get("tls", True))
    tmdb_key = str(answers.get("tmdb_api_key", "")).strip()
    if not tmdb_key:
        raise SetupError("The TMDB API key is required.")
    registration = str(answers.get("registration", "open")).strip().lower()
    if registration not in ("open", "closed"):
        raise SetupError("Registration must be open or closed.")
    mail = answers.get("mail") or {"backend": "console"}

    secret_key = secrets.token_urlsafe(64)
    session_key = base64.urlsafe_b64encode(os.urandom(32)).decode()
    db_password = secrets.token_urlsafe(32)
    frontend_url = f"{'https' if tls else 'http'}://{host}"

    lines = [
        "# Written by scripts/setup.py. Owner-readable only; never commit it.",
        "DEBUG=False",
        f"SECRET_KEY={secret_key}",
        "# Blank means SECRET_KEY signs the tokens too.",
        "JWT_SIGNING_KEY=",
        f"TMDB_API_KEY={_env_value(tmdb_key)}",
        f"TMDB_SESSION_KEYS={session_key}",
        "# localhost: the compose healthcheck calls the backend by that name.",
        f"ALLOWED_HOSTS={host},localhost",
        f"FRONTEND_URL={frontend_url}",
        f"REGISTRATION={registration}",
    ]
    shown = [f"Host: {host} ({frontend_url})", f"Registration: {registration}"]
    if mail.get("backend") == "smtp":
        port = str(mail.get("port", "587")).strip()
        if not port.isdigit():
            raise SetupError("The SMTP port must be a number.")
        smtp_host = str(mail.get("host", "")).strip()
        if not smtp_host:
            raise SetupError("The SMTP host is required for SMTP mail.")
        lines += [
            f"EMAIL_BACKEND={SMTP}",
            f"EMAIL_HOST={_env_value(smtp_host)}",
            f"EMAIL_PORT={port}",
            f"EMAIL_HOST_USER={_env_value(str(mail.get('user', '')).strip())}",
            f"EMAIL_HOST_PASSWORD={_env_value(str(mail.get('password', '')))}",
        ]
        sender = str(mail.get("from", "")).strip()
        if sender:
            lines.append(f"DEFAULT_FROM_EMAIL={_env_value(sender)}")
        shown.append(f"Mail: SMTP via {smtp_host}:{port}")
    else:
        lines.append(f"EMAIL_BACKEND={CONSOLE}")
        shown.append("Mail: written to the backend log (no SMTP). Reset and verification links appear there.")

    check(secret_key, session_key, frontend_url)
    files = {
        ".env.docker": "\n".join(lines) + "\n",
        ".env.db": "# Written by scripts/setup.py. The database password, and nothing else.\n"
        f"POSTGRES_PASSWORD={db_password}\n",
    }
    compose = "-f docker-compose.yml -f docker-compose.tls.yml " if tls else ""
    shown += [f"TLS front: {'yes' if tls else 'no'}", f"Next: docker compose {compose}up -d --build"]
    return files, shown, host


def check(secret_key: str, session_key: str, frontend_url: str) -> None:
    """The backend's production rules for the generated values."""
    if (
        len(secret_key) < SECRET_KEY_MIN_LENGTH
        or len(set(secret_key)) < SECRET_KEY_MIN_UNIQUE_CHARACTERS
        or secret_key.startswith(SECRET_KEY_INSECURE_PREFIX)
    ):
        raise SetupError("Generated SECRET_KEY fails the strength rule (please report this).")
    if len(base64.urlsafe_b64decode(session_key)) != 32:
        raise SetupError("Generated TMDB session key isn't a Fernet key (please report this).")
    if not re.match(r"^https?://[^/\s]+$", frontend_url):
        raise SetupError("FRONTEND_URL must be an absolute http(s) address.")


def _write_private(path: Path, text: str) -> None:
    """Create `path` (never replace it), readable by its owner only where
    supported."""
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    fd = os.open(path, flags, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(text.encode("utf-8"))


def refuse_existing(root: Path, names) -> None:
    for name in names:
        if (root / name).exists():
            raise SetupError(f"{name} already exists in {root}; nothing was changed. Move it away to start over.")


def write(root: Path, files: dict[str, str], host: str) -> list[str]:
    refuse_existing(root, files)
    for name, text in files.items():
        _write_private(root / name, text)
    written = list(files)
    # Root .env: SITE_HOST for docker-compose.tls.yml (compose interpolation).
    env = root / ".env"
    if not env.exists():
        _write_private(env, f"SITE_HOST={host}\n")
        written.append(".env (SITE_HOST)")
    elif not re.search(r"(?m)^\s*SITE_HOST=", env.read_text(encoding="utf-8")):
        with env.open("a", encoding="utf-8") as f:
            f.write(f"\nSITE_HOST={host}\n")
        written.append(".env (SITE_HOST added)")
    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write .env.docker and .env.db for a new deploy.")
    parser.add_argument("--non-interactive", action="store_true", help="read the answers from --answers")
    parser.add_argument("--answers", type=Path, help="a JSON file of answers (with --non-interactive)")
    parser.add_argument("--root", type=Path, default=ROOT, help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    try:
        if args.non_interactive:
            if not args.answers:
                raise SetupError("--non-interactive needs --answers <file>.")
            answers = json.loads(args.answers.read_text(encoding="utf-8"))
        else:
            refuse_existing(args.root, (".env.docker", ".env.db"))
            answers = interactive_answers()
        files, shown, host = build_files(answers)
        written = write(args.root, files, host)
    except SetupError as err:
        print(f"Setup stopped: {err}", file=sys.stderr)
        return 1
    except (OSError, ValueError) as err:
        print(f"Setup stopped: {type(err).__name__}: {err}", file=sys.stderr)
        return 1
    print(f"Wrote {', '.join(written)} in {args.root}. Secrets were generated and are only in those files.")
    print("\n".join(shown))
    return 0


if __name__ == "__main__":
    sys.exit(main())

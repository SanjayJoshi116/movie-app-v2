#!/usr/bin/env bash
# Checks the whole compose stack through nginx alone (compose-stack-smoke):
# nginx -> gunicorn -> PostgreSQL, with DEBUG off.
#
# Usage:
#   smoke-stack.sh check  <base-url>
#       Health, register, sign in, add a watchlist title and read it back, and
#       the /api/ answers' security headers with no compression (BREACH). The
#       static files' headers are smoke-frontend.sh's job, run on the same image.
#   smoke-stack.sh counts <base-url> <username>   (password on stdin)
#       Signs in and prints one line of library counts, for the upgrade check
#       to compare before and after the new backend migrates.
#
# A failure names the step and the HTTP status. Tokens and passwords are never
# printed: the bearer header goes through a file, and only error bodies (which
# carry no token) are shown.
set -uo pipefail

MODE="${1:-}"
BASE="${2:-http://localhost}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
BODY="$WORK/body"
HEADERS="$WORK/headers"
AUTH="$WORK/auth-header"
: >"$AUTH"
chmod 600 "$AUTH"
STATUS=""

die() {
  echo "FAIL: $*" >&2
  exit 1
}

# req <method> <path> [json-body]: sets STATUS; body in $BODY, headers in $HEADERS.
req() {
  local method="$1" path="$2" data="${3:-}"
  local args=(-sS -o "$BODY" -D "$HEADERS" -w '%{http_code}' -X "$method"
    -H "Content-Type: application/json" -H "Accept: application/json"
    -H "Accept-Encoding: gzip")
  [ -s "$AUTH" ] && args+=(-H "@$AUTH")
  [ -n "$data" ] && args+=(--data "$data")
  STATUS="$(curl "${args[@]}" "$BASE$path")" || STATUS="000"
  tr -d '\r' <"$HEADERS" >"$HEADERS.clean" 2>/dev/null && mv "$HEADERS.clean" "$HEADERS"
}

# expect <status> <step>: dies naming the step, with the error body (never a
# success body, which may carry tokens).
expect() {
  if [ "$STATUS" != "$1" ]; then
    local detail=""
    [ -s "$BODY" ] && detail=" body: $(head -c 300 "$BODY")"
    die "$2: status $STATUS, expected $1.$detail"
  fi
}

# json <python-expression over d>: evaluates against the last body.
json() {
  python3 -c "import json, sys; d = json.load(sys.stdin); print($1)" <"$BODY"
}

# payload <key> <value> [<key> <value>...]: a JSON object of string values.
payload() {
  python3 -c 'import json, sys; a = sys.argv[1:]; print(json.dumps(dict(zip(a[::2], a[1::2]))))' "$@"
}

# sign_in <username> <password>: stores the bearer header in $AUTH.
sign_in() {
  : >"$AUTH"
  req POST /api/auth/login/ "$(payload username "$1" password "$2")"
  expect 200 "sign in"
  local token
  token="$(json 'd.get("access", "")')" || die "sign in: answer is not JSON"
  [ -n "$token" ] || die "sign in: no access token in the answer"
  printf 'Authorization: Bearer %s\n' "$token" >"$AUTH"
}

has_header() {
  grep -qiE "^$1: .*$2" "$HEADERS" || die "$3: expected '$1' matching '$2'"
}

lacks_header() {
  if grep -qiE "^$1:" "$HEADERS"; then die "$2: unexpected '$1' header"; fi
}

api_headers() {
  has_header "X-Content-Type-Options" "nosniff" "$1"
  has_header "X-Frame-Options" "SAMEORIGIN" "$1"
  has_header "Content-Security-Policy" "default-src 'self'" "$1"
  # gzip is off for /api/ (BREACH): an answer mixing secrets and user input
  # must never be compressed, whatever the client accepts.
  lacks_header "Content-Encoding" "$1"
}

check() {
  req GET /api/health/
  expect 200 "health through nginx"
  api_headers "health"

  req GET /api/auth/config/
  expect 200 "public config"

  local user password
  user="ci-smoke-$(date +%s)-$RANDOM"
  password="$(python3 -c 'import secrets; print(secrets.token_urlsafe(18))')"
  # Masked in the Actions log like the upgrade check's password.
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$password"; fi
  req POST /api/auth/register/ "$(payload username "$user" email "$user@example.com" password "$password")"
  expect 201 "register"
  api_headers "register"

  sign_in "$user" "$password"

  req POST /api/watchlist/ '{"mediaId": 550, "mediaType": "movie", "title": "Fight Club", "posterPath": null, "voteAverage": 8.4}'
  expect 201 "add a watchlist title"

  req GET "/api/watchlist/?page=1"
  expect 200 "read the watchlist"
  api_headers "watchlist"
  [ "$(json 'any(e.get("mediaId") == 550 and e.get("mediaType") == "movie" for e in d.get("results", []))')" = "True" ] \
    || die "read the watchlist: the added title is missing"

  echo "All stack checks passed."
}

counts() {
  local user="${3:-}"
  [ -n "$user" ] || die "counts: usage: smoke-stack.sh counts <base-url> <username> (password on stdin)"
  local password
  IFS= read -r password || die "counts: no password on stdin"
  sign_in "$user" "$password"
  local line="" path n
  for path in watched watchlist ratings lists abandoned followed-people; do
    req GET "/api/$path/?page_size=1"
    expect 200 "count $path"
    n="$(json 'd["count"]')" || die "count $path: no count in the answer"
    line="$line$path=$n "
  done
  echo "${line% }"
}

case "$MODE" in
  check) check ;;
  counts) counts "$@" ;;
  *) die "usage: smoke-stack.sh check|counts <base-url> [username]" ;;
esac

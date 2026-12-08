## Context

See proposal.md for motivation. Checked in the code on 2026-12-07:

- `_login_limited_response` sets `Retry-After` to the seconds left in the username's window. DRF's `LoginThrottle` (10/min per IP) sets it too, never above 60.
- `LoginPage.tsx` shows a toast for a `429` and ignores the header. Dev and production are same-origin, so the header is readable; a cross-origin setup would need it exposed.
- `_record_login_failure(key)` is one upsert that returns nothing. Login, profile updates and account deletion all call it.
- A password reset clears the `LoginFailure` row, so the reset page is already the way out.

## Goals / Non-Goals

**Goals:** state the wait, point to the reset, tell the owner once per window.

**Non-Goals:** an emailed unlock link (a reset already unlocks), disabling Sign In, any change to the limits themselves.

## Decisions

1. **A notice on the page, not a toast.** A toast disappears after a few seconds, while the wait can be an hour. An antd `Alert` above the form holds the text and the link. Alternative: a longer toast; rejected because it can't hold a link the user will want minutes later.
2. **Minute-level countdown.** The notice stores the time the wait ends and re-renders every 30 s, showing whole minutes rounded up (seconds under one minute). It removes itself when the time passes. No animation, so reduced motion needs nothing.
3. **The reset hint appears only when the wait is over 60 s.** The per-IP throttle never asks for more than 60 s, and a reset doesn't lift it, so the hint would be false there. The client needs no other signal to tell the two limits apart.
4. **The notice belongs to the username it was shown for.** Changing the username field removes it; submitting again is always allowed and a new `429` replaces it.
5. **Fallback.** Missing, non-numeric or non-positive `Retry-After` shows the existing sentence, which keeps the current spec scenario and tests valid.
6. **The upsert returns the count** (`RETURNING count`), and the lockout mail is sent when it equals `LOGIN_FAILURE_LIMIT` exactly. Upserts on one key serialize on its row, so exactly one request per window sees that value; once at the limit, login answers `429` before recording, so the count doesn't pass it. Alternative: a "notified" column; not needed.
7. **`_record_login_failure` takes the username**, since the mail needs the account. The lookup (`username` exact, active, non-blank email) runs on the calling thread; the send goes through `_mail_in_background`. The same single query runs whether or not the account exists, and nothing in the response differs.
8. **Mail text** names the username, says the sign-in is paused for up to an hour, and gives `FRONTEND_URL/forgot-password`. It carries no token, so no nginx log redaction is needed.

## Risks / Trade-offs

- [An attacker can make the app mail an owner once an hour] → One mail per username per window is the cap; it is also the point of the feature.
- [The mail goes to an unverified address] → Same as the reset mail today; better once `verify-email` exists.
- [A background tab throttles the 30 s timer] → The notice recomputes from the stored end time on each tick, so it is late by at most one tick, never wrong.

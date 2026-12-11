## Context

`WatchedEntry.watched_at` defaults to `timezone.now()`; the single add (`watched_views.watched_list` POST) never sets it, and `WatchedEntrySerializer` declares `watchedAt` read-only. The bulk serializer already bounds an imported `watchedAt` with `_past_timestamp()` (≤ now + `BULK_TIMESTAMP_SKEW`, ≥ 1900). `watched_tz` comes from the request's `X-Timezone` (`request_tz_name`), and every day shown for a watch is derived from `watched_at` in `watched_tz` (`entry_day` / `formatWatchedDate`). `useWatched.addRaw` prepends the new entry. `MarkWatchedModal` passes a `WatchDetails` object to its caller's `onConfirm`, which spreads it into `addToWatched`.

## Goals / Non-Goals

**Goals:** a past watch logged from the dialog lands on its real day in every view, with server-side bounds equal to the import's.

**Non-Goals:** editing an existing watch's date (needs a PATCH and its own refresh rules), the bulk Mark watched dialog, typed date phrases, a time-of-day control.

## Decisions

- **Noon in the device's zone for a picked day.** The client builds `new Date(y, m, d, 12)` and sends its ISO instant; the server stores it, and `watched_tz` is the device's zone from `X-Timezone`, as for any single add. Noon is 12 h from either midnight, so DST shifts and the zone-alias comparisons never move it to another day. Alternative: send a bare date and let the server pick the time: rejected, the server would need the zone rules the client already has, and the API would take two shapes for one field.
- **Today sends nothing.** Keeps the real time (ordering among today's watches, the existing behaviour) and avoids a client clock that runs ahead tripping the 5-minute bound.
- **Reuse `_past_timestamp()`'s validators on the single serializer.** One bound for both paths; the field becomes `DateTimeField(source="watched_at", required=False, allow_null=True, validators=[...])` and leaves `read_only_fields`. The view puts `validated_data.get("watched_at") or timezone.now()` into `get_or_create`'s `defaults`, so an existing entry is untouched.
- **Control:** antd `Segmented` (Today / Yesterday / Pick a date) plus a `DatePicker` shown for the third choice, `format="DD-MM-YYYY"` (the app's fixed date format), `disabledDate` after today (device) and before 1900, labelled through `Form.Item`. "Yesterday" is computed when confirming, not when opening, so a dialog left open over midnight still means the day before the save.
- **Insert by date in `useWatched`.** `addRaw` inserts the returned entry before the first entry whose `watchedAt` is not newer (ties: the new one first, matching `-watched_at, -id`), using the server's returned `watchedAt`. The watched ref setter stays the single write path.
- **`WatchDetails.watchedAt?: string`** flows through the existing callers' spread into `WatchedInput`; callers that build the entry field by field get it added explicitly (checked per caller in tasks).

## Risks / Trade-offs

- [A device clock set wrong makes "Yesterday" a wrong day] → same trust the app already places in the device for "today"; the server still refuses future times.
- [Callers that don't forward `watchedAt` silently log "now"] → a Jest test per caller path through the modal, plus the e2e that checks the POST body.
- [Recommendations, Stats and the rate queue read the new date] → intended; they already read `watched_at` and need no change.

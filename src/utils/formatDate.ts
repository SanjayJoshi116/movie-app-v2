export function formatDateDMY(dateStr: string): string {
  const [yyyy, mm, dd] = (dateStr.split("T")[0] ?? "").split("-");
  if (yyyy && mm && dd) return `${dd}-${mm}-${yyyy}`;
  const date = new Date(dateStr);
  return `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${date.getFullYear()}`;
}

/** This device's IANA time zone (sent to the API as X-Timezone), or "" if unavailable. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

/** `yyyy-mm-dd` for the device's local day, never the UTC day `toISOString()` gives. */
export function localISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whether a title dated `date` (yyyy-mm-dd) is out on `today` (the device's day); an undated one isn't. */
export const isReleased = (date: string, today: string) => date !== "" && date <= today;

// Fixed locale: dates are formatted the same everywhere (see formatDateDMY).
// Formatters by zone and options: building one costs far more than using it,
// and a long watched history is formatted entry by entry ("On this day", exports).
const formatters = new Map<string, Intl.DateTimeFormat | null>();

/** A cached formatter for the zone (undefined: the device's), or null for a zone the browser doesn't know. */
function formatterFor(timeZone: string | undefined, extra: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat | null {
  // The device's zone can change while the tab is open (a laptop that
  // travels); its offset now, cheap to read, keys the device formatter, so a
  // change builds a new one instead of reusing the old zone's.
  const zoneKey = timeZone ?? `device:${new Date().getTimezoneOffset()}`;
  const key = `${zoneKey}|${JSON.stringify(extra)}`;
  let f = formatters.get(key);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", ...extra });
    } catch {
      f = null;
    }
    formatters.set(key, f);
  }
  return f;
}

function partsIn(date: Date, timeZone: string | undefined, extra: Intl.DateTimeFormatOptions = {}) {
  const parts = (formatterFor(timeZone, extra) ?? formatterFor(undefined, extra))!.formatToParts(date);
  return (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
}

/** A usable zone name, or undefined (= the device's own zone). */
function zoneOrDevice(tz?: string | null): string | undefined {
  return tz && formatterFor(tz) ? tz : undefined;
}

/** `dd-mm-yyyy` of an instant in `tz` (blank/invalid → the device's zone). */
export function formatDateInTz(iso: string, tz?: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return formatDateDMY(iso);
  const get = partsIn(date, zoneOrDevice(tz));
  return `${get("day")}-${get("month")}-${get("year")}`;
}

/** `yyyy-mm-dd` of an instant in `tz` (blank/invalid → the device's zone): a
 *  watch's own day, for files that need ISO dates (letterboxd-export). Never
 *  the UTC day `toISOString()` gives. Undefined for an unreadable instant. */
export function isoDateInTz(iso: string, tz?: string | null): string | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  const get = partsIn(date, zoneOrDevice(tz));
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Minutes east of UTC that `tz` (undefined = device) is at `date`. */
function offsetMinutes(date: Date, tz: string | undefined): number {
  const get = partsIn(date, tz, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const asUTC = Date.UTC(+get("year"), +get("month") - 1, +get("day"), +get("hour"), +get("minute"), +get("second"));
  return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/**
 * Short label (e.g. "EDT", "GMT+5:30") for the zone a watch was logged in, but
 * only when its offset at that instant differs from this device's — aliases
 * and same-offset zones read as the same day, so they get no label.
 */
export function tzLabelIfDifferent(iso: string, tz?: string | null): string {
  const zone = zoneOrDevice(tz);
  const date = new Date(iso);
  if (!zone || Number.isNaN(date.getTime())) return "";
  if (offsetMinutes(date, zone) === offsetMinutes(date, undefined)) return "";
  return partsIn(date, zone, { timeZoneName: "short" })("timeZoneName");
}

/** A watch's day in the zone it was logged in, plus " · <zone>" when that differs from this device's. */
export function formatWatchedDate(iso: string, tz?: string | null): string {
  const label = tzLabelIfDifferent(iso, tz);
  return label ? `${formatDateInTz(iso, tz)} · ${label}` : formatDateInTz(iso, tz);
}

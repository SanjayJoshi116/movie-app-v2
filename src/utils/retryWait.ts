/**
 * Seconds a 429 asks the client to wait, from its `Retry-After` header, or
 * null when the header is missing, not a number, or not positive. Only the
 * delay-seconds form is read: the server never sends an HTTP date.
 */
export function parseRetryAfter(header: unknown): number | null {
  if (typeof header !== "string" && typeof header !== "number") return null;
  if (typeof header === "string" && !/^\s*\d+(\.\d+)?\s*$/.test(header)) return null;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** A wait as text: whole minutes rounded up ("43 min"), seconds under one minute. */
export function formatWait(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return `${s} ${s === 1 ? "second" : "seconds"}`;
  return `${Math.ceil(s / 60)} min`;
}

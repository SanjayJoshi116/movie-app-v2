/**
 * A write aimed at a watchlist entry or list item that is no longer there
 * (removed meanwhile, here or in another tab). Thrown by the note writes
 * (item-notes) so their dialog reports it instead of a success.
 */
export class EntryGoneError extends Error {
  constructor(readonly where: "watchlist" | "list") {
    super(`entry gone from ${where}`);
    this.name = "EntryGoneError";
  }
}

/** The user-facing text for an `EntryGoneError`, naming the title. */
export function entryGoneMessage(err: EntryGoneError, label: string): string {
  return err.where === "watchlist"
    ? `${label} is no longer on your watchlist.`
    : `${label} is no longer in this list.`;
}

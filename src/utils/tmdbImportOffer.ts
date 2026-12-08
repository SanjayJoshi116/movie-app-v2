/**
 * Router state the TMDB callback page navigates with after a successful
 * connect, so the app offers the TMDB import once (tmdb-library-import).
 */
export const TMDB_IMPORT_OFFER_STATE = { offerTmdbImport: true } as const;

/** History state is untyped data: only an object carrying the literal flag counts. */
export function offersTmdbImport(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as Record<string, unknown>).offerTmdbImport === true;
}

/** `state` without the flag (null when nothing else is left), for the consuming replace. */
export function withoutTmdbImportOffer(state: unknown): Record<string, unknown> | null {
  if (typeof state !== "object" || state === null) return null;
  const { offerTmdbImport: _consumed, ...rest } = state as Record<string, unknown>;
  return Object.keys(rest).length > 0 ? rest : null;
}

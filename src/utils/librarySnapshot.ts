/** What a stored library row copied from TMDB when it was added. Ratings store
 *  only a title, so their poster and score are undefined (never compared). */
export interface StoredSnapshot {
  title: string;
  posterPath?: string | null;
  voteAverage?: number;
}

/** TMDB's current values, as a detail page loaded them. */
export interface LoadedSnapshot {
  title: string | null | undefined;
  posterPath: string | null | undefined;
  voteAverage: number | null | undefined;
}

/** The fields a snapshot update sends; null means "unknown, keep the stored one". */
export interface SnapshotFields {
  title: string;
  posterPath: string | null;
  voteAverage: number | null;
}

/** A score moves only by a meaningful step (or from 0). Mirrors
 *  backend/userdata/library_views.py's SCORE_STEP; the epsilon keeps a 0.1
 *  step that float arithmetic makes 0.0999… on the "changed" side. */
export const SCORE_STEP = 0.1;
const EPSILON = 1e-9;

function cleanScore(score: number | null | undefined): number | null {
  return typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 10 ? score : null;
}

/** Whether a stored score should take the loaded one. */
export function scoreChanged(stored: number, loaded: number): boolean {
  if (stored === 0 && loaded > 0) return true;
  return Math.abs(stored - loaded) >= SCORE_STEP - EPSILON;
}

/**
 * The fields to send when any stored copy of a title is out of date, else null
 * (no copies, nothing loaded, or every copy current). A blank title or a
 * missing poster never replaces a stored one; the server applies the same
 * rules per row, so a stale client is harmless.
 */
export function snapshotUpdate(stored: StoredSnapshot[], loaded: LoadedSnapshot): SnapshotFields | null {
  if (stored.length === 0) return null;
  const title = (loaded.title ?? "").trim();
  // Only a load that names the title runs this (design: a blank load is no answer).
  if (!title) return null;
  const posterPath = loaded.posterPath?.trim() ? loaded.posterPath : null;
  const voteAverage = cleanScore(loaded.voteAverage);

  const stale = stored.some((row) =>
    row.title !== title
    || (posterPath !== null && row.posterPath !== undefined && row.posterPath !== posterPath)
    || (voteAverage !== null && row.voteAverage !== undefined && scoreChanged(row.voteAverage, voteAverage)),
  );
  return stale ? { title, posterPath, voteAverage } : null;
}

/** A stored row with the update applied under the same rules as the server. */
export function applySnapshotFields<T extends StoredSnapshot>(row: T, fields: SnapshotFields): T {
  const next = { ...row };
  if (fields.title && row.title !== fields.title) next.title = fields.title;
  if (fields.posterPath && row.posterPath !== undefined && row.posterPath !== fields.posterPath) {
    next.posterPath = fields.posterPath;
  }
  if (fields.voteAverage !== null && row.voteAverage !== undefined && scoreChanged(row.voteAverage, fields.voteAverage)) {
    next.voteAverage = fields.voteAverage;
  }
  return next;
}

/** `rows` with the update applied to the title's rows; the same array when
 *  none holds the title, so a collection without it keeps its identity and
 *  its consumers don't re-render. */
export function applySnapshotToRows<T extends StoredSnapshot & { id: number; type: string }>(
  rows: T[], id: number, type: string, fields: SnapshotFields,
): T[] {
  if (!rows.some((r) => r.id === id && r.type === type)) return rows;
  return rows.map((r) => (r.id === id && r.type === type ? applySnapshotFields(r, fields) : r));
}

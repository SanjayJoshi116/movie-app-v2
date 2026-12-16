/** A user's 0.5–10 score as shown: whole numbers bare, halves with one decimal. */
export const formatUserScore = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A finite number above 0, else null: TMDB sends 0 for an unvoted title. */
const positive = (n: unknown): number | null =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;

/**
 * How far the user's score is from TMDB's (rating-gap), measured against
 * TMDB's score as shown (one decimal), so 9 and 6.8 read 2.2 and never 2.1999.
 * Null when TMDB has no votes or no score.
 */
export function scoreGap(
  userRating: number, voteAverage: unknown, voteCount: unknown,
): { gap: number; tmdb: string } | null {
  const score = positive(voteAverage);
  if (score === null || positive(voteCount) === null) return null;
  const tmdb = score.toFixed(1);
  return { gap: Number((userRating - Number(tmdb)).toFixed(1)), tmdb };
}

/** The gap in words ("2.2 above TMDB's 6.8"), or null when there is none to name. */
export function scoreGapText(userRating: number, voteAverage: unknown, voteCount: unknown): string | null {
  const result = scoreGap(userRating, voteAverage, voteCount);
  if (!result) return null;
  const { gap, tmdb } = result;
  if (gap === 0) return `Same as TMDB's ${tmdb}`;
  return `${Math.abs(gap).toFixed(1)} ${gap > 0 ? "above" : "below"} TMDB's ${tmdb}`;
}

interface Ranked { position?: number | null }

/** By rank, those without one last (ranked-lists). */
export const compareRank = (a: Ranked, b: Ranked) =>
  (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER);

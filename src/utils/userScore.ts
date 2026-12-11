/** A user's 0.5–10 score as shown: whole numbers bare, halves with one decimal. */
export const formatUserScore = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

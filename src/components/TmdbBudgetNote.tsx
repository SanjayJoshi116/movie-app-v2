import { Alert } from "antd";
import { plural } from "../utils/plural";

/** Background TMDB title fetches per user per day: tmdb_budget.DAILY_TITLE_FETCHES. */
export const DAILY_TITLE_FETCHES = 1000;

const titles = (n: number) => plural(n, "title", "titles");

export const statsBudgetText = (n: number) =>
  `Details for ${titles(n)} are still being fetched; more tomorrow.`;

// Never promises more than one day's fetches for tomorrow.
export const forYouBudgetText = (n: number) =>
  n <= DAILY_TITLE_FETCHES
    ? `For You is built from part of your library for now; details for the other ${titles(n)} are fetched tomorrow.`
    : `For You is built from part of your library for now; ${titles(n)} still need details, and up to ${DAILY_TITLE_FETCHES.toLocaleString()} are fetched each day.`;

interface Props {
  /** Titles still waiting for TMDB details. Missing (an older server) counts as none. */
  pending: number | undefined;
  /** Today's background TMDB fetch budget is used up. */
  spent: boolean | undefined;
  text: (pending: number) => string;
}

/**
 * The "more tomorrow" note (tmdb-budget-notice): shown only when titles wait
 * for TMDB details and today's budget is spent. With budget left the gap
 * fills on the next visits by itself, so nothing is said.
 */
export function TmdbBudgetNote({ pending, spent, text }: Props) {
  if (!pending || !spent) return null;
  return <Alert type="info" showIcon role="status" message={text(pending)} style={{ marginBottom: 24 }} />;
}

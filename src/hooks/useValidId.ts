import { useParams } from "react-router-dom";
import { parseTmdbId } from "../utils/tmdbId";

/**
 * The `:id` route param, validated before it reaches a TMDB proxy path.
 * React Router decodes params, so `/movie/..%2F..%2Fwatchlist` arrives as
 * `../../watchlist`; built into `/movie/${id}`, that would resolve to another
 * app endpoint (sent with the user's token). Callers render the not-found page
 * and fetch nothing when this is null.
 */
export function useValidId(): number | null {
  const { id } = useParams<{ id: string }>();
  return parseTmdbId(id);
}

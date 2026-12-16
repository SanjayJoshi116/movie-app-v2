import { useCallback, useMemo } from "react";
import { filtersToTMDBParams } from "../api/tmdb";
import type { FilterValues, SortOption } from "../types";
import { genresFor, hasActiveFilters } from "../utils/browseFilters";
import { useMyServices } from "./useMyServices";
import { useRegion } from "./useRegion";

type DiscoverParams = Record<string, string | number>;

/**
 * The applied filters of a browse grid (Movies, TV, Anime) as discover params,
 * with "On my services" (my-services) resolved against the saved services and
 * the region. `discoverParams()` gives null when a category decides instead.
 *
 * - No services saved: that filter counts as off.
 * - Still loading: it never settles, so the grid keeps loading; nothing
 *   unfiltered shows. The services' answer gives it a new identity, which
 *   replaces that load.
 * - Failed: it rejects, so the grid shows its error, and `retryServices` (null
 *   otherwise) fetches the services again, which refetches the grid.
 */
export function useBrowseFilters(
  applied: FilterValues | null, sortBy: SortOption, genres: number[], mediaType: "movie" | "tv",
) {
  const wanted = applied?.onMyServices ?? false;
  const { services, loading, error, retry } = useMyServices(wanted);
  const userRegion = useRegion();

  const waiting = wanted && loading;
  const failed = wanted && !loading && error != null;
  const known = wanted && !waiting && !failed;
  // Strings, so a reload with the same services doesn't refetch the grid; in id
  // order, so the same services are the same request in the proxy's cache.
  const providerIds = known ? services.map((s) => s.providerId).sort((a, b) => a - b).join("|") : "";
  // The region only when it's used: with the filter off, changing it must not refetch the grid.
  const region = known ? userRegion : "";

  const filters = useMemo(
    () => (applied && known && !providerIds ? { ...applied, onMyServices: false } : applied),
    [applied, known, providerIds],
  );
  const validGenres = genresFor(mediaType, genres);
  const withGenres = validGenres.join(",");
  const hasFilters = hasActiveFilters(filters, sortBy, validGenres);

  const discoverParams = useCallback(async (): Promise<DiscoverParams | null> => {
    if (waiting) return new Promise(() => undefined);
    if (failed) throw new Error("The streaming services couldn't be loaded.");
    if (!hasFilters) return null;
    return {
      ...filtersToTMDBParams(filters ?? undefined, sortBy, mediaType, { providerIds, region }),
      ...(withGenres && { with_genres: withGenres }),
    };
  }, [waiting, failed, hasFilters, filters, sortBy, mediaType, providerIds, region, withGenres]);

  return { hasFilters, discoverParams, retryServices: failed ? retry : null };
}

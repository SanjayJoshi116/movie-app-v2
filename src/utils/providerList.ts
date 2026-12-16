import type { ServiceInput } from "../api/userApi";
import type { TMDBListedProvider } from "../types";
import { isRecord } from "./appended";

/**
 * TMDB's movie and TV provider lists for one region as one list, each service
 * once, in TMDB's order for that region (the big services first). Entries
 * without an id or a name are dropped: this is third-party data.
 */
export function mergeProviders(lists: unknown[], region: string): ServiceInput[] {
  const byId = new Map<number, { service: ServiceInput; rank: number }>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!isRecord(entry)) continue;
      const { provider_id: id, provider_name: name, logo_path: logo, display_priorities: ranks, display_priority: fallback } =
        entry as Partial<TMDBListedProvider>;
      if (typeof id !== "number" || typeof name !== "string" || !name.trim()) continue;
      const own = isRecord(ranks) ? ranks[region] : undefined;
      const rank = [own, fallback].find((r): r is number => typeof r === "number") ?? Number.MAX_SAFE_INTEGER;
      const held = byId.get(id);
      if (held) { held.rank = Math.min(held.rank, rank); continue; }
      byId.set(id, { service: { providerId: id, name: name.trim(), logoPath: typeof logo === "string" && logo ? logo : null }, rank });
    }
  }
  return [...byId.values()]
    .sort((a, b) => a.rank - b.rank || a.service.name.localeCompare(b.service.name))
    .map((e) => e.service);
}

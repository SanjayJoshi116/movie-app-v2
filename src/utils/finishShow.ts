/** Statuses after which no new episode is coming. */
const FINISHED_STATUSES = new Set(["Ended", "Canceled"]);

interface FinishDetails {
  status?: string | null;
  last_episode_to_air?: { season_number?: number | null; episode_number?: number | null } | null;
}

/**
 * True when the saved progress is the last aired episode of a show that has
 * ended: the moment to offer moving it into the Watched history. Unknown
 * status or episode numbers never match.
 */
export function isFinalEpisode(
  progress: { season: number; episode: number } | null | undefined,
  details: FinishDetails | null | undefined,
): boolean {
  if (!progress || !details || !FINISHED_STATUSES.has(details.status ?? "")) return false;
  const last = details.last_episode_to_air;
  const season = last?.season_number;
  const episode = last?.episode_number;
  if (typeof season !== "number" || typeof episode !== "number") return false;
  return progress.season === season && progress.episode === episode;
}

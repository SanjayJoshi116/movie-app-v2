/** Where the user is in a show: the episode they're on (spoiler-shield). */
export interface ShieldProgress {
  season: number;
  episode: number;
}

/**
 * Whether an episode could spoil what comes after the tracked one. The tracked
 * episode itself counts as reached (Track sets S1E1, which the user is about to
 * watch). Specials (season 0) have no place in the order, and one that aired
 * after the finale can name the ending, so all of them are hidden.
 */
export function isEpisodeHidden(season: number, episode: number, progress: ShieldProgress | null): boolean {
  if (!progress) return false;
  return season === 0 || season > progress.season || (season === progress.season && episode > progress.episode);
}

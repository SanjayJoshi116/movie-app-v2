import { useCallback, useEffect, useRef, useState } from "react";
import { mediaLabel } from "../../utils/mediaLabel";
import { currentSessionGeneration, getRecentEpisodeProgress, isCurrentSession } from "../../api/userApi";
import { fetchTVDetails } from "../../api/tmdb";
import { HomeStrip, StripPoster } from "./HomeStrip";

export const CONTINUE_MAX = 6;
// One page: a few more than shown, since finished shows are left out.
const PROGRESS_PAGE = 12;

interface Show {
  id: number;
  season: number;
  episode: number;
  name: string;
  posterPath: string | null;
}

interface Props {
  /** True once the watched history loaded: finished shows are left out. */
  watchedReady: boolean;
  isWatched: (id: number, type: string) => boolean;
}

/**
 * Shows with episode progress that aren't marked watched, most recently
 * updated first (personal-home). Names and posters come from the same detail
 * request the TV page makes (shared in flight, proxy-cached); a show whose
 * details fail is still listed, by number.
 */
export function ContinueWatchingStrip({ watchedReady, isWatched }: Props) {
  const [shows, setShows] = useState<Show[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const isWatchedRef = useRef(isWatched);
  isWatchedRef.current = isWatched;
  const requestId = useRef(0);

  useEffect(() => {
    if (!watchedReady) return;
    const id = ++requestId.current;
    // A late answer after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    const current = () => id === requestId.current && isCurrentSession(gen);
    setFailed(false);
    setShows(null);
    (async () => {
      try {
        const { data } = await getRecentEpisodeProgress(PROGRESS_PAGE);
        const rows = (data.results ?? [])
          .filter((r) => !isWatchedRef.current(r.showId, "tv"))
          .slice(0, CONTINUE_MAX);
        const details = await Promise.all(rows.map((r) => fetchTVDetails(r.showId).then((res) => res.data).catch(() => null)));
        if (!current()) return;
        setShows(rows.map((r, i) => ({
          id: r.showId,
          season: r.season,
          episode: r.episode,
          name: mediaLabel(details[i]?.name ?? "", r.showId),
          posterPath: details[i]?.poster_path ?? null,
        })));
      } catch {
        if (current()) setFailed(true);
      }
    })();
  }, [watchedReady, retry]);

  const onRetry = useCallback(() => setRetry((n) => n + 1), []);

  if (!watchedReady) return null;
  if (!failed && shows !== null && shows.length === 0) return null;
  return (
    <HomeStrip title="Continue watching" loading={!failed && shows === null} error={failed} onRetry={onRetry}>
      {shows?.map((s) => (
        <StripPoster
          key={s.id}
          to={`/tv/${s.id}?season=${s.season}`}
          title={s.name}
          posterPath={s.posterPath}
          note={`S${s.season} E${s.episode}`}
        />
      ))}
    </HomeStrip>
  );
}

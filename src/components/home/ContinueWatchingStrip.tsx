import { useCallback, useEffect, useRef, useState } from "react";
import { useEpisodeProgressChanged } from "../../hooks/useEpisodeProgress";
import { mediaLabel } from "../../utils/mediaLabel";
import { upNextNote } from "../../utils/upNext";
import { currentSessionGeneration, fetchUpNext, isCurrentSession, type UpNextItem } from "../../api/userApi";
import { HomeStrip, StripPoster } from "./HomeStrip";

export const CONTINUE_MAX = 6;

/**
 * The shows the user is in the middle of, most recently updated first, each
 * with whether episodes are waiting (personal-home, up-next). The server
 * leaves out watched and shelved ones. A show whose details couldn't be
 * fetched is still listed, by number and without a status.
 */
export function ContinueWatchingStrip() {
  const [shows, setShows] = useState<UpNextItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    // A late answer after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    const current = () => id === requestId.current && isCurrentSession(gen);
    setFailed(false);
    fetchUpNext(CONTINUE_MAX)
      .then(({ data }) => { if (current()) setShows(data.items); })
      .catch(() => { if (current()) setFailed(true); });
  }, [retry]);

  const onRetry = useCallback(() => setRetry((n) => n + 1), []);
  // The shows listed stay up while it reloads.
  useEpisodeProgressChanged(onRetry);

  if (!failed && shows !== null && shows.length === 0) return null;
  return (
    <HomeStrip title="Continue watching" to="/up-next" loading={!failed && shows === null} error={failed} onRetry={onRetry}>
      {shows?.map((s) => (
        <StripPoster
          key={s.id}
          to={`/tv/${s.id}?season=${s.season}`}
          title={mediaLabel(s.title, s.id)}
          posterPath={s.posterPath}
          note={upNextNote(s, { short: true })}
        />
      ))}
    </HomeStrip>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  currentSessionGeneration, fetchForYouRecommendations, isCurrentSession, type PersonalizedRecSection,
} from "../../api/userApi";
import { mediaLabel } from "../../utils/mediaLabel";
import { HomeStrip, StripPoster } from "./HomeStrip";

const FOR_YOU_MAX = 8;

/**
 * The first stored recommendation section (personal-home). The same read the
 * For You page makes, so it starts no compute of its own beyond the stale-row
 * refresh that read already triggers; hidden until a ready, non-empty answer.
 */
export function ForYouStrip() {
  const [section, setSection] = useState<PersonalizedRecSection | null>(null);
  const [state, setState] = useState<"loading" | "error" | "done">("loading");
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    const gen = currentSessionGeneration();
    const current = () => id === requestId.current && isCurrentSession(gen);
    setState("loading");
    fetchForYouRecommendations()
      .then(({ data }) => {
        if (!current()) return;
        const first = data.status === "ready" ? data.sections?.find((s) => s.items.length > 0) : undefined;
        setSection(first ?? null);
        setState("done");
      })
      .catch(() => { if (current()) setState("error"); });
  }, [retry]);

  const onRetry = useCallback(() => setRetry((n) => n + 1), []);

  if (state === "done" && !section) return null;
  return (
    <HomeStrip
      title={section ? `For You: ${section.label}` : "For You"}
      to="/recommendations"
      linkText="Open For You"
      loading={state === "loading"}
      error={state === "error"}
      onRetry={onRetry}
    >
      {section?.items.slice(0, FOR_YOU_MAX).map((item) => {
        const label = mediaLabel(item.title, item.id);
        return <StripPoster key={`${item.type}-${item.id}`} to={`/${item.type}/${item.id}`} title={label} posterPath={item.posterPath} />;
      })}
    </HomeStrip>
  );
}

import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Spin } from "antd";
import { findByImdbId } from "../api/tmdb";
import { findDestination } from "../utils/findAnswer";
import { isNotFound } from "../utils/settled";
import { LoadError } from "./LoadError";

type State = { status: "loading" | "none" | "failed" } | { status: "found"; path: string };

/**
 * Looks an IMDb id up on TMDB and opens the match in place of the search
 * address (paste-link). Render it keyed on the id.
 */
export function ImdbLookup({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Another link pasted during the lookup wins.
    let cancelled = false;
    setState({ status: "loading" });
    findByImdbId(id)
      .then(({ data }) => {
        if (cancelled) return;
        const path = findDestination(data);
        setState(path ? { status: "found", path } : { status: "none" });
      })
      .catch((err) => {
        if (!cancelled) setState({ status: isNotFound(err) ? "none" : "failed" });
      });
    return () => { cancelled = true; };
  }, [id, attempt]);

  if (state.status === "found") return <Navigate to={state.path} replace />;
  if (state.status === "none") {
    return (
      <LoadError
        notFound
        title="TMDB has no match for this IMDb link"
        subTitle="It may not be listed there yet. Try searching for the title by name."
      />
    );
  }
  if (state.status === "failed") {
    return <LoadError title="Couldn't look up this IMDb link" onRetry={() => setAttempt((n) => n + 1)} />;
  }
  return (
    <div role="status" aria-label="Looking up the IMDb link" style={{ display: "flex", justifyContent: "center", padding: "80px 0" }}>
      <Spin size="large" />
    </div>
  );
}

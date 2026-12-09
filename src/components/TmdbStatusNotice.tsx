import { useState } from "react";
import { Alert } from "antd";
import { useTmdbStatus } from "../utils/tmdbStatus";

export const TMDB_SAVED_NOTICE = "TMDB can't be reached right now. Showing saved data, which may be out of date.";
export const TMDB_UNREACHABLE_NOTICE = "TMDB can't be reached right now. Some pages can't load until it's back.";

/**
 * The one notice for saved or unreachable TMDB data (tmdb-outage-fallback),
 * mounted once in the shell: pages render saved data like any other and never
 * show their own.
 * Closing it lasts until TMDB answers live again; the next outage shows it anew.
 * The live region stays mounted so the notice is announced when it appears.
 */
export default function TmdbStatusNotice() {
  const status = useTmdbStatus();
  const [closed, setClosed] = useState(false);
  // Reopened by a live answer, reset during render (no extra effect pass).
  if (closed && status === "live") setClosed(false);

  return (
    <div role="status" aria-live="polite" className="tmdb-status-notice">
      {status !== "live" && !closed && (
        <Alert
          role="presentation"
          type="warning"
          showIcon
          closable
          message={status === "saved" ? TMDB_SAVED_NOTICE : TMDB_UNREACHABLE_NOTICE}
          afterClose={() => setClosed(true)}
        />
      )}
    </div>
  );
}

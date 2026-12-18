import { useState } from "react";
import CSVUploadModal from "./CSVUploadModal";
import ImdbImportModal from "./ImdbImportModal";
import TmdbImportModal from "./TmdbImportModal";
import CSVImportAllModal from "./lists/CSVImportAllModal";

/** csv: watched titles; backup: the whole library. */
export type ImportKind = "csv" | "imdb" | "tmdb" | "backup";

interface Options {
  /** After any import dialog closes, whether or not something came in. */
  onClosed?: () => void;
  /** An import runs (or stopped), for a host that has to stay open meanwhile. */
  onBusyChange?: (busy: boolean) => void;
  /** TMDB refused the saved connection. */
  onConnectionRefused?: () => void;
}

/**
 * The library import dialogs, for every page that offers them: render `dialog`
 * and call `open(kind)`. One at a time, mounted only while open.
 */
export function useImportDialogs({ onClosed, onBusyChange, onConnectionRefused }: Options = {}) {
  const [kind, setKind] = useState<ImportKind | null>(null);
  const shared = { open: true, onClose: () => { setKind(null); onClosed?.(); }, onBusyChange };
  return {
    open: setKind,
    dialog: kind === "csv" ? <CSVUploadModal {...shared} />
      : kind === "imdb" ? <ImdbImportModal {...shared} />
        : kind === "tmdb" ? <TmdbImportModal {...shared} onConnectionRefused={onConnectionRefused} />
          : kind === "backup" ? <CSVImportAllModal {...shared} /> : null,
  };
}

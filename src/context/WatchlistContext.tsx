import { createContext, useContext, useMemo, ReactNode } from "react";
import { useWatchlist } from "../hooks/useWatchlist";

type WatchlistContextType = ReturnType<typeof useWatchlist>;

export const WatchlistContext = createContext<WatchlistContextType | null>(null);

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const {
    watchlist, isLoading, hasLoaded, error, add, remove, restore, clearAll, isIn, reload, applySnapshot, removeMany, setPinned, setNote,
  } = useWatchlist();

  const value = useMemo<WatchlistContextType>(() => ({
    watchlist, isLoading, hasLoaded, error, add, remove, restore, clearAll, isIn, reload, applySnapshot, removeMany, setPinned,
    setNote,
  }), [watchlist, isLoading, hasLoaded, error, add, remove, restore, clearAll, isIn, reload, applySnapshot, removeMany, setPinned, setNote]);

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlistContext(): WatchlistContextType {
  const ctx = useContext(WatchlistContext);
  if (ctx === null)
    throw new Error("useWatchlistContext must be used within WatchlistProvider");
  return ctx;
}

import { createContext, useContext, useMemo, ReactNode } from "react";
import { useAbandoned } from "../hooks/useAbandoned";

type AbandonedContextType = ReturnType<typeof useAbandoned>;

/** The "Didn't finish" shelf (did-not-finish). */
export const AbandonedContext = createContext<AbandonedContextType | null>(null);

export function AbandonedProvider({ children }: { children: ReactNode }) {
  const { abandoned, isLoading, hasLoaded, error, add, remove, reload, applySnapshot } = useAbandoned();

  const value = useMemo<AbandonedContextType>(() => ({
    abandoned, isLoading, hasLoaded, error, add, remove, reload, applySnapshot,
  }), [abandoned, isLoading, hasLoaded, error, add, remove, reload, applySnapshot]);

  return <AbandonedContext.Provider value={value}>{children}</AbandonedContext.Provider>;
}

export function useAbandonedContext(): AbandonedContextType {
  const ctx = useContext(AbandonedContext);
  if (ctx === null)
    throw new Error("useAbandonedContext must be used within AbandonedProvider");
  return ctx;
}

import { ReactNode } from "react";
import { UIProvider } from "./UIContext";
import { WatchlistProvider } from "./WatchlistContext";
import { WatchedProvider } from "./WatchedContext";
import { RatingsProvider } from "./RatingsContext";
import { AbandonedProvider } from "./AbandonedContext";

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <UIProvider>
      <WatchlistProvider>
        <WatchedProvider>
          <RatingsProvider>
            {/* Inside the watched provider: the shelf hides titles marked watched. */}
            <AbandonedProvider>{children}</AbandonedProvider>
          </RatingsProvider>
        </WatchedProvider>
      </WatchlistProvider>
    </UIProvider>
  );
}

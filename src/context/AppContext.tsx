import { ReactNode } from "react";
import { UIProvider } from "./UIContext";
import { WatchlistProvider } from "./WatchlistContext";
import { WatchedProvider } from "./WatchedContext";
import { RewatchesProvider } from "./RewatchesProvider";
import { RatingsProvider } from "./RatingsContext";
import { AbandonedProvider } from "./AbandonedContext";

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <UIProvider>
      <WatchlistProvider>
        <WatchedProvider>
          {/* Inside the watched provider: a title's rewatches go when its watch goes. */}
          <RewatchesProvider>
            <RatingsProvider>
              {/* Inside the watched provider: the shelf hides titles marked watched. */}
              <AbandonedProvider>{children}</AbandonedProvider>
            </RatingsProvider>
          </RewatchesProvider>
        </WatchedProvider>
      </WatchlistProvider>
    </UIProvider>
  );
}

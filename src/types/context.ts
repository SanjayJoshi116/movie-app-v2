import type {
  Theme,
  ThemePreference,
  WatchlistEntry,
  WatchlistInput,
  RatingEntry,
  RatingsMap,
  WatchedEntry,
  WatchedInput,
  UserList,
  MediaType,
} from "./domain";
import type { SnapshotFields } from "../utils/librarySnapshot";
import type { RemoveManyResult } from "../utils/removeMany";
import type { ReloadOptions } from "../utils/guardedReload";

export interface UIContextType {
  searchTerm: string;
  setSearchTerm(t: string): void;
  clearSearch(): void;
  includeAdult: boolean;
  setIncludeAdult(v: boolean): void;
  /** The resolved theme every reader styles by: never `system`. */
  theme: Theme;
  /** The stored choice (system-theme): Dark, Light or System (follows the device). */
  themePreference: ThemePreference;
  setThemePreference(pref: ThemePreference): void;
  /** Region for where-to-watch data (ISO 3166-1, e.g. "IN"); a device preference. */
  region: string;
  setRegion(code: string): void;
}

/** The back-compat `useAppContext()` shape. Its UI members are UIContext's
 *  own (not restated), so the two can't drift; components that need only
 *  those read `useUIContext()` instead, so library changes don't re-render them. */
export interface AppContextType
  extends Pick<UIContextType, "searchTerm" | "setSearchTerm" | "clearSearch" | "includeAdult" | "setIncludeAdult" | "theme"> {
  // Watchlist
  watchlist: WatchlistEntry[];
  addToWatchlist(entry: WatchlistInput): Promise<void>;
  removeFromWatchlist(id: number, type: string): Promise<unknown>;
  clearAllWatchlist(): Promise<void>;
  isInWatchlist(id: number, type: string): boolean;
  reloadWatchlist(): Promise<void>;
  watchlistError: unknown;

  // Watched
  watchedList: WatchedEntry[];
  addToWatched(entry: WatchedInput): Promise<void>;
  removeFromWatched(id: number, type: string): Promise<unknown>;
  clearAllWatched(): Promise<void>;
  reloadWatched(): Promise<void>;
  watchedError: unknown;
  isWatched(id: number, type: string): boolean;
  toggleWatched(entry: WatchedInput): Promise<void>;

  // Ratings
  allRatings: RatingsMap;
  setRating(
    id: number,
    type: string,
    title: string,
    rating: number,
    review?: string
  ): Promise<void>;
  getRating(id: number, type: string): RatingEntry | null;
  removeRating(id: number, type: string): Promise<void>;
  reloadRatings(): Promise<void>;
  ratingsError: unknown;

  // Loading
  isDataLoading: boolean;
}

export interface ListsContextType {
  lists: UserList[];
  isLoading: boolean;
  /** Last load failure, or null. Items already loaded are kept on a failed reload. */
  error: unknown;
  createList(name: string, description: string, options?: { createdAt?: string; ranked?: boolean }): Promise<UserList | undefined>;
  deleteList(id: number): Promise<void>;
  updateList(id: number, patch: { name?: string; description?: string }): Promise<void>;
  addToList(listId: number, entry: WatchlistInput): Promise<void>;
  removeFromList(listId: number, itemId: number, type: string): Promise<void>;
  clearList(listId: number): Promise<void>;
  isInList(listId: number, id: number, type: string): boolean;
  reloadLists(options?: ReloadOptions): Promise<void>;
  /** Refreshed title/poster/score in every list holding the title (library-snapshots). */
  applySnapshot(id: number, type: string, fields: SnapshotFields): void;
  /** Removes several titles from one list, 500 per request, ordered like a clear (library-bulk-actions). */
  removeManyFromList(listId: number, titles: { id: number; type: MediaType }[]): Promise<RemoveManyResult>;
  /** item-notes: sets one item's note ("" removes it), shown once the server accepted it. */
  setItemNote(listId: number, itemId: number, type: string, note: string): Promise<void>;
  /** ranked-lists: switches ranking on (the shown order, or the last ranking) or off. */
  setRanked(listId: number, ranked: boolean): Promise<void>;
  /** ranked-lists: moves one title to a rank from 1; the rest shift. Rejects with `EntryGoneError` when it's gone. */
  moveInList(listId: number, itemId: number, type: string, position: number): Promise<void>;
}

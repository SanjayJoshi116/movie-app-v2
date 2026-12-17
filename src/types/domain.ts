export type MediaType = "movie" | "tv";
export type Theme = "dark" | "light";
/** The stored theme choice; `system` follows the device (system-theme). */
export type ThemePreference = Theme | "system";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface WatchlistEntry {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  addedAt: string;
  /** When it was pinned (watchlist-pins); null or absent = not pinned.
   *  Watchlist rows only: list items share this type and carry no pin. */
  pinnedAt?: string | null;
  /** item-notes: the user's own line on a watchlist entry or list item; absent or "" = none. */
  note?: string;
}

export type WatchlistInput = Omit<WatchlistEntry, "addedAt" | "pinnedAt">;

/** One library title as the bulk tools pass it (select mode, list tools). */
export interface LibraryTitle {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
}

/** A title on the "Didn't finish" shelf (did-not-finish): started, then abandoned. */
export interface AbandonedEntry {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  abandonedAt: string;
}

export type AbandonedInput = Omit<AbandonedEntry, "abandonedAt">;

export interface RatingEntry {
  id: number;
  type: MediaType;
  title: string;
  userRating: number;
  review: string;
  ratedAt: string;
}

export interface WatchedEntry {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  watchedAt: string;
  /** IANA zone the watch was logged in; "" for older entries (shown in the device zone). */
  watchedTz?: string;
  runtimeMinutes?: number | null;
  platform?: string | null;
  originalLanguage?: string | null;
  releaseYear?: number | null;
}

/** A new watch. `watchedAt` is set only for a past day picked in Mark as
 *  Watched (watch-date-picker); without it the server stamps the current time. */
export type WatchedInput = Omit<WatchedEntry, "watchedAt" | "watchedTz"> & { watchedAt?: string };

export type RatingsMap = Record<string, RatingEntry>;

export interface FilterValues {
  yearFrom: string;
  yearTo: string;
  minRating: string;
  maxRating: string;
  language: string;
  minRuntime: string;
  maxRuntime: string;
  includeAdult: boolean;
  /** Only titles on the user's streaming services, in their region (my-services). */
  onMyServices: boolean;
}

export type SortOption =
  | "popularity.desc"
  | "vote_average.desc"
  | "primary_release_date.desc"
  | "primary_release_date.asc"
  | "original_title.asc";

export interface Genre {
  id: number;
  name: string;
}

export interface UserListEntry extends WatchlistEntry {
  /** ranked-lists: 1 to N while the list is ranked. */
  position?: number | null;
}

export interface UserList {
  id: number;
  name: string;
  description: string;
  /** Newest added first, or in rank order when ranked. */
  items: UserListEntry[];
  createdAt: string;
  /** ranked-lists: kept in the user's own order. */
  ranked?: boolean;
}

// ─── Raw API response shapes (as returned by the Django serializers) ──────────
// These mirror backend/userdata/serializers.py field-for-field; the hooks that
// fetch them map into the frontend-normalized shapes above (id/type instead of
// mediaId/mediaType, etc).

/** The signed-in user as the API returns it (UserSerializer). */
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  avatar_url: string | null;
  /** The current email was confirmed through a mailed link. Never gates anything. */
  email_verified: boolean;
}

export interface WatchlistEntryDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  addedAt: string;
  pinnedAt: string | null;
  /** item-notes: the user's own line; "" = no note. */
  note: string;
}

export interface AbandonedEntryDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  abandonedAt: string;
}

export interface WatchedEntryDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  watchedAt: string;
  watchedTz?: string;
  originalLanguage: string | null;
  releaseYear: number | null;
  runtimeMinutes?: number | null;
  platform?: string | null;
}

/** rewatches: a later viewing of a watched title. The first one is its WatchedEntryDTO. */
export interface RewatchDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  watchedAt: string;
  /** The zone it was logged in, which decides its day; "" when unknown. */
  watchedTz: string;
  runtimeMinutes: number | null;
  platform: string | null;
}

export interface RatingEntryDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  userRating: number;
  review: string;
  ratedAt: string;
}

export interface UserListItemDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  addedAt: string;
  /** item-notes: as on a watchlist entry. */
  note: string;
  /** ranked-lists: the rank; null for a title never ranked. */
  position: number | null;
}

export interface UserListDTO {
  id: number;
  name: string;
  description: string;
  items: UserListItemDTO[];
  createdAt: string;
  ranked: boolean;
}

/** Every bulk endpoint's answer; the four counts add up to the entries sent. */
export interface BulkImportResponseDTO {
  added: number;
  /** Already present, or repeated earlier in the same request. */
  skipped: number;
  /** Sent without a TMDB id. */
  ignored: number;
  /** Not added because the collection reached its library limit. */
  overLimit: number;
  /** Rewatches only: left out because their title isn't watched. */
  notAllowed?: number;
  /** Watchlist only: added, but unpinned because the 50-pin limit was reached. */
  pinsDropped?: number;
  /** Watched and watchlist only: the new row, when one entry was sent and added. */
  id?: number;
}

/** One live sign-in session (GET /api/auth/sessions/). `id` and `signedInAt` are null for a session from before sessions were named, until it next refreshes. */
export interface SessionDTO {
  id: string | null;
  device: string;
  signedInAt: string | null;
  lastActiveAt: string | null;
  current: boolean;
}

/** One title from followed people in the calendar's window (GET /api/followed-people/upcoming/). */
export interface FollowedUpcomingItemDTO {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  releaseDate: string;
  /** Display names of the followed people it comes from. */
  people: string[];
}

export interface FollowedUpcomingDTO {
  items: FollowedUpcomingItemDTO[];
  /** Followed people with no saved credits yet (the notifications poll fills them). */
  uncachedPeople: number;
}

/** A watchlist title's release in the calendar's window (GET /api/watchlist/upcoming/). */
export interface WatchlistUpcomingItemDTO {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  releaseDate: string;
  kind: "cinema" | "digital" | "episode";
  /** The region has no digital date of its own: this is the US one. */
  usDate: boolean;
  /** Set for "episode" only; an episode is never named by title (spoilers). */
  season: number | null;
  episode: number | null;
}

export interface WatchlistUpcomingDTO {
  items: WatchlistUpcomingItemDTO[];
  /** This page's titles not looked up yet: asking again checks more. */
  unchecked: number;
  /** The next page's offset, null on the last page. */
  next: number | null;
}

/** What the Watchlist's filters judge a title by (GET /api/watchlist/facts/). */
export interface WatchlistFactDTO {
  id: number;
  type: MediaType;
  /** One watch of a movie, one episode of a show; null when unknown. */
  minutes: number | null;
  /** TMDB genre ids of its media type; empty when unknown. */
  genres: number[];
  /** Services that stream it in the asked region; null when unknown. */
  services: number[] | null;
  /** TMDB doesn't know the title (any more): no filter can pass it. */
  gone: boolean;
}

export interface WatchlistFactsDTO {
  items: WatchlistFactDTO[];
  /** This page's titles not looked up yet, left out of `items`: asking again checks more. */
  unchecked: number;
  /** The next page's offset, null on the last page. */
  next: number | null;
}

/** A title kept out of the bell and "New from" sections (GET /api/notifications/muted/). */
export interface MutedTitleDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  mutedAt: string;
}

/** follow-suggestions: an actor in many of the user's watched titles. */
export interface FollowSuggestionDTO {
  personId: number;
  name: string;
  profilePath: string | null;
  /** How many of the user's watched titles they're in. */
  count: number;
}

/** follow-suggestions: a person hidden from the suggestions ("Not interested"). */
export interface HiddenSuggestionDTO {
  id: number;
  personId: number;
  name: string;
  hiddenAt: string;
}

/** dismiss-recommendations: a title kept out of For You. */
export interface DismissedRecommendationDTO {
  id: number;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  dismissedAt: string;
}

/** A streaming service the user has, as `/api/my-services/` answers (my-services). */
export interface StreamingServiceDTO {
  providerId: number;
  name: string;
  logoPath: string | null;
  addedAt: string;
}

/** A followed studio, as `/api/followed-companies/` answers (follow-studios). */
export interface FollowedCompanyDTO {
  id: number;
  companyId: number;
  name: string;
  logoPath: string | null;
  followedAt: string;
}

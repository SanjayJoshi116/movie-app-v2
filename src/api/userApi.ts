import axios from "axios";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "../utils/fetchAllPages";
import type { MediaType, Paginated } from "../types";
import type {
  AuthUser, BulkImportResponseDTO, DismissedRecommendationDTO, FollowedCompanyDTO, FollowedUpcomingDTO, FollowSuggestionDTO, HiddenSuggestionDTO, MutedTitleDTO, RewatchDTO, SessionDTO, StreamingServiceDTO, WatchlistFactsDTO, WatchlistUpcomingDTO,
} from "../types/domain";
import { deviceTimeZone } from "../utils/formatDate";
import type { SnapshotFields } from "../utils/librarySnapshot";
import type { FollowScope } from "../constants/followScopes";
import { LONG_REQUEST_TIMEOUT_MS, REQUEST_TIMEOUT_MS } from "../constants/network";
import { announce, collectionsForWrite } from "../utils/crossTabSync";
import { notifyNewsChanged, writeChangesNews } from "../utils/newsChanges";

// Same-origin by default: nginx routes /api in production, and in development
// CRA's `proxy` (package.json) forwards it to Django over 127.0.0.1, so there's
// no CORS preflight and no localhost-resolves-to-::1 connect delay.
const DJANGO_BASE = process.env.REACT_APP_API_BASE_URL || "/api";

// Every request fails after REQUEST_TIMEOUT_MS without an answer
// (request-timeouts); the long calls below pass LONG_REQUEST_TIMEOUT_MS.
const userApi = axios.create({
  baseURL: DJANGO_BASE,
  timeout: REQUEST_TIMEOUT_MS,
});

// No auth interceptors — for public endpoints (login, register, password reset)
export const publicApi = axios.create({
  baseURL: DJANGO_BASE,
  timeout: REQUEST_TIMEOUT_MS,
});


function storedUserId(): number | undefined {
  try {
    return JSON.parse(localStorage.getItem("cinedb_user") ?? "null")?.id;
  } catch {
    return undefined;
  }
}

/** The account this tab is showing (AuthProvider binds it). localStorage is
 *  shared across tabs, so once another tab signs in as someone else the stored
 *  token belongs to that account; this is what stops our requests using it. */
let boundUserId: number | null = null;

/** Changes whenever the bound account does (sign-out included). A hook that
 *  captured it before an `await` drops its result if it changed meanwhile, so a
 *  slow response can't show one account's data to the next one in the tab. */
let sessionGeneration = 0;

export function bindSessionUser(id: number | null) {
  if (id !== boundUserId) sessionGeneration += 1;
  boundUserId = id;
}

/** True once another tab stored a different account (or signed out) and this
 *  tab hasn't followed yet: the stored token is no longer this tab's. */
function tabAccountChanged(): boolean {
  return boundUserId !== null && storedUserId() !== boundUserId;
}

/** The stored access token, only while it belongs to the account this tab shows. */
export function currentAccessToken(): string | null {
  return tabAccountChanged() ? null : localStorage.getItem("cinedb_access");
}

export function currentSessionGeneration(): number {
  return sessionGeneration;
}

export function isCurrentSession(generation: number): boolean {
  return generation === sessionGeneration;
}

/** Thrown by a SessionGuard's check() once the session it was taken in has ended. */
export class SessionEndedError extends Error {
  constructor() {
    super("The session that started this operation has ended.");
    this.name = "SessionEndedError";
  }
}

/** The session ended or changed hands (logout, or a different login): either
 *  while a refresh was in flight, or while this tab still shows the previous
 *  account. Drop the result or refuse the request, don't redirect.
 *  A SessionEndedError, so an import refused this way ends without a toast. */
export class SessionChangedError extends SessionEndedError {}

export interface SessionGuard {
  /** Throws SessionEndedError if the session this guard was taken in has ended. */
  check(): void;
  /** False once that session has ended. */
  isCurrent(): boolean;
}

/**
 * For long-running work (imports) that writes long after it started. Take it
 * when the user starts the work and check it before every write: after a
 * sign-out, and a sign-in as someone else in the same tab, a later write
 * would otherwise go out with the next account's token.
 */
export function sessionGuard(): SessionGuard {
  const generation = sessionGeneration;
  const isCurrent = () => generation === sessionGeneration;
  return {
    isCurrent,
    check() {
      if (!isCurrent()) throw new SessionEndedError();
    },
  };
}

userApi.interceptors.request.use((config) => {
  // Before the other tab's storage event reaches us: refuse rather than send.
  if (tabAccountChanged()) throw new SessionChangedError();
  const token = localStorage.getItem("cinedb_access");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // The server decides "today" (and logs new watches) in this device's zone.
  const timeZone = deviceTimeZone();
  if (timeZone) config.headers["X-Timezone"] = timeZone;
  return config;
});

/**
 * The single client-side session teardown, used by explicit logout and by the
 * forced logout below. Removes tokens, the cached user, recent searches, and
 * every per-tab cache (all sessionStorage keys are account/session-derived, so
 * clear() rather than an allow-list that would rot). Device preferences such
 * as cinedb_theme / cinedb_sidebar_collapsed are kept.
 */
export function clearSession() {
  ["cinedb_access", "cinedb_refresh", "cinedb_user", "cinedb_recent_searches"].forEach((k) =>
    localStorage.removeItem(k)
  );
  sessionStorage.clear();
}

/**
 * sessionStorage write for page caches saved on unmount. Logout runs
 * clearSession() before setUser(null) unmounts the page, so without this guard
 * the cleanup would write the previous user's data straight back.
 */
export function saveSessionCache(key: string, value: string) {
  if (!localStorage.getItem("cinedb_access")) return;
  sessionStorage.setItem(key, value);
}

/** Best-effort server-side revocation of a refresh token. publicApi, so an
 *  expired access token can't trigger a refresh just to log out. */
export const logoutSession = (refresh: string) =>
  publicApi.post("/auth/logout/", { refresh }, { timeout: 5000 });

// Writes are never auto-retried: a POST that succeeded server-side but
// returned 500 would otherwise be duplicated (e.g. two identical lists).
const RETRYABLE_METHODS = ["get", "head", "options"];

let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: string) => void; reject: (e: unknown) => void }> = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token!)));
  failedQueue = [];
}

function forceLogout() {
  clearSession();
  bindSessionUser(null);
  // Land on /login carrying the page we were on, the way ProtectedRoute's
  // <Navigate state={{ from }}> does, so signing in again returns there. React
  // Router reads location.state from history.state.usr (see stashReturnState);
  // a reload keeps history.state and still throws away all in-memory state.
  const { pathname, search, hash } = window.location;
  window.history.replaceState({ usr: { from: { pathname, search, hash } } }, "", "/login");
  window.location.reload();
}

/** The refresh endpoint refused the token itself (expired, revoked, malformed):
 *  SafeTokenRefreshSerializer answers 401, a missing/blank token 400. */
function isRejectedRefresh(err: unknown): boolean {
  const status = axios.isAxiosError(err) ? err.response?.status : undefined;
  return status === 400 || status === 401;
}

/** Serializes refreshes across tabs: they share one localStorage, so two tabs
 *  refreshing the same rotating token at once would blacklist each other.
 *  Runs unlocked where the Web Locks API is missing (jsdom, old browsers). */
async function withRefreshLock(fn: () => Promise<string>): Promise<string> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks?.request ? await locks.request("cinedb-token-refresh", fn) : fn();
}

const ROTATION_GRACE_MS = 1500;

/** After our refresh is rejected with storage still showing `seenRefresh`: waits
 *  briefly for another tab's rotation to reach this tab (a `storage` event),
 *  instead of logging every tab out over a cross-tab sync lag. Only delays the
 *  genuinely-revoked case, by at most ROTATION_GRACE_MS. */
function rotationArrives(seenRefresh: string): Promise<boolean> {
  const rotated = () => {
    const now = localStorage.getItem("cinedb_refresh");
    return !!now && now !== seenRefresh;
  };
  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      window.removeEventListener("storage", onStorage);
      clearTimeout(timer);
      resolve(value);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "cinedb_refresh" && rotated()) finish(true);
    };
    window.addEventListener("storage", onStorage);
    const timer = setTimeout(() => finish(rotated()), ROTATION_GRACE_MS);
  });
}

/** Tokens another tab stored after rotating `seenRefresh` — usable only if the
 *  same user is still signed in. */
function adoptStoredAccess(userId: number | undefined): string {
  const access = localStorage.getItem("cinedb_access");
  if (!access || !localStorage.getItem("cinedb_refresh") || storedUserId() !== userId) {
    throw new SessionChangedError();
  }
  return access;
}

/** Returns a fresh access token for the session that owned `seenRefresh`. */
async function refreshTokens(seenRefresh: string, userId: number | undefined): Promise<string> {
  // Another tab already rotated it while we waited for the lock.
  if (localStorage.getItem("cinedb_refresh") !== seenRefresh) return adoptStoredAccess(userId);

  let data: { access: string; refresh?: string };
  try {
    ({ data } = await axios.post(
      `${DJANGO_BASE}/auth/token/refresh/`,
      { refresh: seenRefresh },
      { timeout: 10000 }, // bounded, so a hung request can't hold the cross-tab lock
    ));
  } catch (err) {
    // Another tab may have rotated it while ours was in flight, in which case our
    // rejection (blacklisted token) isn't a dead session. This also covers the
    // locked path: Chromium syncs localStorage across tabs asynchronously, so the
    // check above can read a stale value even after the lock handoff.
    const now = localStorage.getItem("cinedb_refresh");
    if (now && now !== seenRefresh) return adoptStoredAccess(userId);
    if (axios.isAxiosError(err) && err.response?.status === 401 && (await rotationArrives(seenRefresh))) {
      return adoptStoredAccess(userId);
    }
    throw err;
  }

  // Logged out (or someone else logged in) while this was in flight: storing the
  // pair would silently sign the previous user back in.
  if (localStorage.getItem("cinedb_refresh") !== seenRefresh) throw new SessionChangedError();

  localStorage.setItem("cinedb_access", data.access);
  // ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION: the refresh token we just
  // sent is now dead, so the rotated one must be stored or the next refresh
  // (~1h later) fails and forces a logout.
  if (data.refresh) localStorage.setItem("cinedb_refresh", data.refresh);
  return data.access;
}

userApi.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;

    // Retry once on 500 after a brief pause — handles transient DB/network blips
    if (
      error.response?.status === 500 &&
      !original._retry500 &&
      RETRYABLE_METHODS.includes((original.method ?? "get").toLowerCase())
    ) {
      original._retry500 = true;
      await new Promise((r) => setTimeout(r, 2000));
      return userApi(original);
    }

    if (error.response?.status === 401 && !original._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          // Like the request that ran the refresh: a second 401 fails it rather
          // than starting another refresh (and spending the token_refresh limit).
          original._retry = true;
          original.headers.Authorization = `Bearer ${token}`;
          return userApi(original);
        });
      }

      original._retry = true;

      // Late 401: this request went out with an access token that a refresh has
      // since replaced. Replay it with the current one — refreshing again would
      // submit an already-rotated (blacklisted) refresh token and log the user out.
      const currentAccess = localStorage.getItem("cinedb_access");
      if (currentAccess && original.headers?.Authorization !== `Bearer ${currentAccess}`) {
        original.headers.Authorization = `Bearer ${currentAccess}`;
        return userApi(original);
      }

      // Another tab signed out or switched accounts and our storage event
      // hasn't run yet: follow that change, don't force a logout that would
      // carry this page into the next account's sign-in.
      if (tabAccountChanged()) return Promise.reject(new SessionChangedError());
      const refresh = localStorage.getItem("cinedb_refresh");
      if (!refresh) {
        forceLogout();
        return Promise.reject(error);
      }

      isRefreshing = true;
      try {
        const userId = storedUserId();
        const access = await withRefreshLock(() => refreshTokens(refresh, userId));
        processQueue(null, access);
        original.headers.Authorization = `Bearer ${access}`;
        return userApi(original);
      } catch (err) {
        processQueue(err, null);
        // Only the server rejecting the refresh token itself ends the session. A
        // 429, 5xx, timeout or network error fails these requests but keeps the
        // tokens, so the next 401 refreshes again. A changed session already
        // reflects what the user did.
        if (isRejectedRefresh(err)) forceLogout();
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

// cross-tab-library-sync: a successful library write tells this account's
// other tabs which collections changed (names only; see utils/crossTabSync).
// Every write path (single, bulk, clear, restore) goes through here, so a new
// one is covered without a call of its own.
userApi.interceptors.response.use((res) => {
  const collections = collectionsForWrite(res.config.method, res.config.url);
  const userId = boundUserId;
  if (collections.length > 0 && userId !== null && userId > 0) {
    const gen = currentSessionGeneration();
    announce(collections, userId, () => isCurrentSession(gen));
  }
  // This tab's own bell; the other tabs have the message above.
  if (writeChangesNews(res.config.method, res.config.url)) notifyNewsChanged();
  return res;
});

export type PersonalizedRecItem = {
  id: number;
  type: "movie" | "tv";
  title: string;
  posterPath: string | null;
  voteAverage: number;
  /** "New from {name}" items: the person's role on the title ("Director", "as Tyler Durden"). */
  role?: string;
};

export type PersonalizedRecSection = {
  key: string;
  label: string;
  items: PersonalizedRecItem[];
  /** "New from" only: the person couldn't be looked up this time, so `items` is
   *  empty. Read through `resolveFollowedSections()`. */
  unavailable?: boolean;
};

export type RecommendationsResponse = {
  /** "unavailable": no stored result and nothing computing (backing off after a TMDB failure). */
  status: "ready" | "pending" | "unavailable";
  sections: PersonalizedRecSection[];
  /** Titles this result was built without, for lack of TMDB details not yet fetched (tmdb-budget-notice). */
  detailsPending: number;
  /** Today's background TMDB fetch budget is used up: more details come tomorrow. */
  tmdbBudgetSpent: boolean;
  /** Titles the recommendations are built from, by the server's seed rule (rec-seed-status); 0 means nothing yet. */
  seedCount: number;
};

export const fetchPersonalizedRecommendations = () =>
  userApi.get<RecommendationsResponse>("/recommendations/personalized/");

export const fetchForYouRecommendations = () =>
  userApi.get<RecommendationsResponse>("/recommendations/for-you/");

export const uploadAvatar = (file: File) => {
  const formData = new FormData();
  formData.append("avatar", file);
  return userApi.post("/auth/avatar/", formData, { timeout: LONG_REQUEST_TIMEOUT_MS });
};

export const removeAvatar = () => userApi.delete("/auth/avatar/");

/** What `clearLibrary` removed, per collection. */
export interface ClearLibraryResult {
  watched: number;
  /** Later viewings of watched titles (rewatches). */
  rewatches: number;
  watchlist: number;
  ratings: number;
  lists: number;
  listItems: number;
  followed: number;
  /** Followed studios (follow-studios). */
  followedStudios: number;
  /** The user's streaming services (my-services). */
  services: number;
  episodeProgress: number;
  /** The "Didn't finish" shelf (did-not-finish). */
  didntFinish: number;
  /** Titles hidden from notifications (mute-notification-items). */
  muted: number;
  /** Titles hidden from For You (dismiss-recommendations). */
  dismissed: number;
  /** People hidden from follow suggestions (follow-suggestions). */
  hiddenPeople: number;
}

/** Empty the whole library in one password-gated step (the account stays). */
export const clearLibrary = (password: string) =>
  userApi.post<ClearLibraryResult>("/auth/clear-library/", { password }, { timeout: LONG_REQUEST_TIMEOUT_MS });

/** Delete the account (password-gated). Long: it removes every library row. */
export const deleteAccount = (password: string) =>
  userApi.delete("/auth/delete-account/", { data: { password }, timeout: LONG_REQUEST_TIMEOUT_MS });

/** Refresh the title, poster and score stored with every library row the user
 *  has for one title (library-snapshots). Sent by a detail page only when a
 *  stored copy is out of date; blank/null fields keep the stored values. */
export const refreshSnapshot = (mediaId: number, mediaType: MediaType, fields: SnapshotFields) =>
  userApi.post<{ updated: number }>("/library/snapshot/", { mediaId, mediaType, ...fields });

/** Titles per bulk snapshot request (SNAPSHOT_BULK_MAX in serializers.py). */
export const SNAPSHOT_BULK_MAX = 50;

export interface PosterFix {
  mediaId: number;
  mediaType: MediaType;
  posterPath: string;
}

/** Store posters on every library row the user has for these titles
 *  (library-repair), at most SNAPSHOT_BULK_MAX. Only the poster is sent, so
 *  titles and scores stay as they are. */
export const refreshPosters = (items: PosterFix[]) =>
  userApi.post<{ updated: number }>("/library/snapshot/bulk/", { items }, { timeout: LONG_REQUEST_TIMEOUT_MS });

/** Give every watch without a time zone this device's (the X-Timezone header). */
export const pinWatchedZone = () =>
  userApi.post<{ updated: number }>("/watched/pin-zone/", undefined, { timeout: LONG_REQUEST_TIMEOUT_MS });

export type TmdbLibraryKind = "rated_movies" | "rated_tv" | "watchlist_movies" | "watchlist_tv";

/** One title from the connected TMDB account, in the bulk endpoints' field names. */
export interface TmdbLibraryItem {
  mediaId: number;
  mediaType: "movie" | "tv";
  /** Blank when TMDB has none: shown through `mediaLabel`. */
  title: string;
  posterPath: string | null;
  voteAverage: number | null;
  /** Rated kinds only: 0.5 to 10 in half steps. */
  userRating?: number;
}

export interface TmdbLibraryPage {
  page: number;
  totalPages: number;
  items: TmdbLibraryItem[];
}

/** One page (20 titles) of the connected TMDB account's ratings or watchlist.
 *  `409`: no usable connection. `502`: TMDB failed. `429`: wait `Retry-After`. */
export const getTmdbLibraryPage = (kind: TmdbLibraryKind, page: number) =>
  userApi.get<TmdbLibraryPage>("/tmdb-auth/library/", { params: { kind, page } });

/** What one push request did (tmdb-rating-push). */
export interface TmdbPushResult {
  sent: number;
  /** No longer rated in the app when its turn came. */
  skipped: number;
  /** TMDB failed or didn't answer in time. */
  failed: number;
}

/** Send the app's stored ratings of at most 2 titles to the connected TMDB
 *  account: the server reads each score itself. `409`: no usable connection,
 *  or TMDB refused it (now marked as needing reconnect). `429`: wait `Retry-After`. */
export const pushTmdbRatings = (items: { mediaId: number; mediaType: MediaType }[]) =>
  userApi.post<TmdbPushResult>("/tmdb-auth/push-ratings/", { items });

export const getSessions = () => userApi.get<{ sessions: SessionDTO[] }>("/auth/sessions/");

/** Ends another session of this account; it stops at its next token refresh (up to an hour). */
export const endSession = (sessionId: string) =>
  userApi.delete(`/auth/sessions/${encodeURIComponent(sessionId)}/`);

export const endOtherSessions = () => userApi.post<{ ended: number }>("/auth/sessions/end-others/");

export type RegistrationMode = "open" | "closed";

/** What signed-out pages need to know about this server, read at run time. */
export interface PublicConfig {
  registration: RegistrationMode;
}

let publicConfigRequest: Promise<PublicConfig> | null = null;

/**
 * The server's public configuration, asked once per page load and shared by
 * every caller (StrictMode's double mount, sign-in and register). A failed read
 * is forgotten, so the next caller asks again.
 */
export function getPublicConfig(): Promise<PublicConfig> {
  if (!publicConfigRequest) {
    publicConfigRequest = publicApi.get<PublicConfig>("/auth/config/").then(
      (res) => res.data,
      (err) => {
        publicConfigRequest = null;
        throw err;
      },
    );
  }
  return publicConfigRequest;
}

export const requestPasswordReset = (email: string) =>
  publicApi.post<{ detail: string }>("/auth/password-reset/", { email });

/** Mails the signed-in account's address a new confirmation link. `400`: no
 *  address, or already verified. `429`: asked too often. */
export const sendVerificationEmail = () => userApi.post<{ detail: string }>("/auth/verify-email/send/");

/** Confirms the address a mailed link was sent to. No sign-in needed (people
 *  open mail on another device), so it goes through `publicApi`. */
export const confirmEmail = (token: string) =>
  publicApi.post<{ detail: string }>("/auth/verify-email/confirm/", { token });

/** Secures an account from a change notice's "this wasn't me" link: restores
 *  the notified address, replaces the password, ends every session and mails
 *  a reset link there. No sign-in needed. `400`: the link can't be used. */
export const undoAccountChange = (token: string) =>
  publicApi.post<{ detail: string }>("/auth/undo-change/", { token });

/** The signed-in account as the server has it now. */
export const getProfile = () => userApi.get<AuthUser>("/auth/profile/");

export const confirmPasswordReset = (uid: string, token: string, newPassword: string) =>
  publicApi.post<{ detail: string }>("/auth/password-reset/confirm/", { uid, token, new_password: newPassword });

/** Server-side cap per bulk request (MAX_BULK_ENTRIES in bulk_import.py). */
export const BULK_CHUNK_SIZE = 500;

/**
 * Body-size cap per bulk request, in UTF-8 bytes of JSON. Django refuses bodies
 * over DATA_UPLOAD_MAX_MEMORY_SIZE (2.5 MB, its default) with a 400, and 500
 * ratings with long reviews reach ~10 MB, so a chunk also ends here. The gap
 * leaves room for the wrapper and any difference from axios's serialization.
 */
export const BULK_MAX_BYTES = 2_000_000;

export interface BulkImportEntry {
  mediaId: number;
  mediaType?: "movie" | "tv";
  title: string;
  posterPath?: string | null;
  voteAverage?: number;
  addedAt?: string;
  /** Watchlist only (watchlist-pins). */
  pinnedAt?: string;
  /** Watchlist and list items only (item-notes); set only on entries the import creates. */
  note?: string;
  /** Didn't finish shelf only (did-not-finish). */
  abandonedAt?: string;
  watchedAt?: string;
  watchedTz?: string;
  runtimeMinutes?: number | null;
  platform?: string | null;
  userRating?: number;
  review?: string;
  ratedAt?: string;
}

export interface BulkImportResult extends BulkImportResponseDTO {
  /** Entries in chunks the server refused. */
  failed: number;
}

export const emptyBulkResult = (): BulkImportResult => ({ added: 0, skipped: 0, ignored: 0, overLimit: 0, failed: 0 });

/** Adds `r`'s counts into `into`; `failed` too when `r` has it. */
export function addBulkResult(into: BulkImportResult, r: BulkImportResponseDTO & { failed?: number }): void {
  into.added += r.added;
  into.skipped += r.skipped;
  into.ignored += r.ignored;
  into.overLimit += r.overLimit;
  // Optional: only rewatches and the watchlist answer these, so each appears only when above 0.
  if (r.notAllowed) into.notAllowed = (into.notAllowed ?? 0) + r.notAllowed;
  if (r.pinsDropped) into.pinsDropped = (into.pinsDropped ?? 0) + r.pinsDropped;
  into.failed += r.failed ?? 0;
}

/**
 * Import any number of entries through a bulk endpoint, sequentially, at most
 * BULK_CHUNK_SIZE entries and BULK_MAX_BYTES per request. Each request is
 * all-or-nothing server-side, so a rejected chunk counts all its entries as
 * failed and the rest still go through.
 */
export function bulkImport(
  kind: "watched" | "watchlist" | "ratings" | "abandoned",
  entries: BulkImportEntry[],
  options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks(`/${kind}/bulk/`, entries, options);
}

/**
 * Bulk-add items to one list (backup restore, CSV list import): chunked like
 * bulkImport instead of one POST per item, with each item's `addedAt` kept.
 */
export function bulkAddListItems(
  listId: number,
  entries: BulkImportEntry[],
  options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks(`/lists/${listId}/items/bulk/`, entries, options);
}

/** Bulk-remove requests' size cap (BULK_REMOVE_MAX in serializers.py). */
export const BULK_REMOVE_CHUNK = 500;

export type BulkRemoveKind = "watchlist" | "watched" | { listId: number };

export interface BulkRemoveChunk {
  /** The titles this request named. */
  items: { mediaId: number; mediaType: MediaType }[];
  /** Rows the server removed, or null when the request failed. */
  removed: number | null;
}

/**
 * Remove named titles from one collection, at most BULK_REMOVE_CHUNK per
 * request (library-bulk-actions). `onChunk` runs after each request settles,
 * so the caller can apply that chunk's removal; a failed chunk is reported
 * there and the rest still go. A session that ends stops before the next one.
 */
export async function bulkRemove(
  kind: BulkRemoveKind,
  items: { mediaId: number; mediaType: MediaType }[],
  onChunk: (chunk: BulkRemoveChunk) => void,
  { guard }: BulkOptions = {},
): Promise<void> {
  const url = typeof kind === "string" ? `/${kind}/bulk-remove/` : `/lists/${kind.listId}/items/bulk-remove/`;
  for (let i = 0; i < items.length; i += BULK_REMOVE_CHUNK) {
    guard?.check();
    const chunk = items.slice(i, i + BULK_REMOVE_CHUNK);
    let removed: number | null;
    try {
      ({ data: { removed } } = await userApi.post<{ removed: number }>(
        url, { items: chunk }, { timeout: LONG_REQUEST_TIMEOUT_MS },
      ));
    } catch (err) {
      // A session that changed in another tab ends the run, it isn't a failed chunk.
      if (err instanceof SessionEndedError) throw err;
      removed = null;
    }
    onChunk({ items: chunk, removed });
  }
}

/** A followed person in a backup restore. */
export interface BulkFollowEntry {
  personId: number;
  name: string;
  profilePath?: string | null;
  followedAt?: string;
  scope?: FollowScope;
}

/** Restore follows, create-only, keeping each follow's time. */
export function bulkImportFollowed(entries: BulkFollowEntry[], options?: BulkOptions): Promise<BulkImportResult> {
  return postBulkChunks("/followed-people/bulk/", entries, options);
}

/** A followed studio in a backup restore (follow-studios). */
export interface BulkFollowedCompanyEntry {
  companyId: number;
  name: string;
  logoPath?: string | null;
  followedAt?: string;
}

/** Restore studio follows, create-only, keeping each follow's time. */
export function bulkImportFollowedCompanies(
  entries: BulkFollowedCompanyEntry[], options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks("/followed-companies/bulk/", entries, options);
}

/** Restore the user's streaming services, create-only, keeping when each was added. */
export function bulkImportServices(
  entries: (ServiceInput & { addedAt?: string })[], options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks("/my-services/bulk/", entries, options);
}

/** Restore episode progress, create-only: a show already tracked keeps its position. */
export function bulkImportEpisodeProgress(
  entries: EpisodeProgressData[],
  options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks("/episode-progress/bulk/", entries, options);
}

export interface BulkOptions {
  /** Checked before each chunk; once its session has ended, SessionEndedError propagates. */
  guard?: SessionGuard;
  /** The order sent matters (a ranked list): a failed chunk ends the run, with
   *  the rest counted as failed, so a retry continues where it stopped. */
  inOrder?: boolean;
}

/** UTF-8 length of a string, without TextEncoder (absent in the Jest jsdom env). */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00) {
      bytes += 4; // a surrogate pair: one 4-byte code point
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** `{"entries":[` + `]}`; other body fields are covered by BULK_MAX_BYTES's margin. */
const BULK_WRAPPER_BYTES = 16;

/** Consecutive slices of `entries`, each within BULK_CHUNK_SIZE and BULK_MAX_BYTES (one entry is never split). */
function bulkChunks<T>(entries: T[]): T[][] {
  const chunks: T[][] = [];
  let chunk: T[] = [];
  let bytes = BULK_WRAPPER_BYTES;
  for (const entry of entries) {
    const size = utf8Length(JSON.stringify(entry)) + 1; // + its comma
    if (chunk.length > 0 && (chunk.length >= BULK_CHUNK_SIZE || bytes + size > BULK_MAX_BYTES)) {
      chunks.push(chunk);
      chunk = [];
      bytes = BULK_WRAPPER_BYTES;
    }
    chunk.push(entry);
    bytes += size;
  }
  if (chunk.length > 0) chunks.push(chunk);
  return chunks;
}

async function postBulkChunks<T>(url: string, entries: T[], { guard, inOrder }: BulkOptions = {}): Promise<BulkImportResult> {
  const result = emptyBulkResult();
  let sent = 0;
  for (const chunk of bulkChunks(entries)) {
    // Outside the try: a session that ended isn't a failed chunk, it ends the import.
    guard?.check();
    try {
      const { data } = await userApi.post<BulkImportResponseDTO>(
        url, { entries: chunk }, { timeout: LONG_REQUEST_TIMEOUT_MS },
      );
      addBulkResult(result, data);
    } catch (err) {
      // A session that changed in another tab ends the import, it isn't a failed chunk.
      if (err instanceof SessionEndedError) throw err;
      if (inOrder) {
        result.failed += entries.length - sent;
        return result;
      }
      result.failed += chunk.length;
    }
    sent += chunk.length;
  }
  return result;
}

export const getTMDBRequestToken = (callbackUrl: string) =>
  userApi.get<{ redirect_url: string; request_token: string }>("/tmdb-auth/request-token/", {
    params: { redirect_to: callbackUrl },
  });

export const createTMDBSession = (requestToken: string) =>
  userApi.post<{ connected: boolean }>("/tmdb-auth/create-session/", { request_token: requestToken });

/** `needsReconnect`: TMDB refused this session on a rating sync; syncs are paused until reconnecting. */
export interface TMDBAuthStatus {
  connected: boolean;
  needsReconnect: boolean;
}

export const getTMDBAuthStatus = () => userApi.get<TMDBAuthStatus>("/tmdb-auth/status/");

export const disconnectTMDB = () =>
  userApi.delete<{ connected: boolean }>("/tmdb-auth/disconnect/");

export interface StatsData {
  totalWatched: number;
  /** Later viewings, counted in activity and hours but not in totalWatched. */
  rewatchCount: number;
  moviesCount: number;
  tvCount: number;
  totalRatings: number;
  avgUserRating: number;
  avgTmdbRating: number | null;
  ratingDistribution: { rating: string; count: number }[];
  monthlyActivity: { month: string; count: number }[];
  topGenres: { genre: string; count: number }[];
  languageBreakdown: { language: string; count: number }[];
  decadeBreakdown: { decade: string; count: number }[];
  dailyActivity: { date: string; count: number }[];
  topRatedItems: { mediaId: number; title: string; posterPath: string | null; userRating: number; mediaType: string }[];
  recentItems: { mediaId: number; title: string; posterPath: string | null; watchedAt: string; mediaType: string }[];
  totalRuntimeMinutes: number;
  /** Viewings with no runtime, so left out of totalRuntimeMinutes. */
  runtimeMissing: number;
  platformBreakdown: { platform: string; count: number }[];
  ratingByGenre: { genre: string; avgRating: number }[];
  reviewsWritten: number;
  listsCount: number;
  listsItemsCount: number;
  watchlistTotal: number;
  watchlistUnwatched: number;
  ratingHabits: RatingHabits;
  /** Watched titles still waiting for TMDB details (genres, language, year, runtime). */
  metadataPending: number;
  /** Today's background TMDB fetch budget is used up: more details come tomorrow. */
  tmdbBudgetSpent: boolean;
}

/** One title in Hot takes: the user's rating against TMDB's stored score. */
export interface RatingHabitItem {
  mediaId: number;
  mediaType: string;
  title: string;
  posterPath: string | null;
  userRating: number;
  tmdbRating: number;
  /** userRating − tmdbRating, one decimal. */
  gap: number;
}

/** Hot takes: below `minCount` qualifying titles the figures are null and the
 *  lists empty, else the figures are set. */
export type RatingHabits = {
  count: number;
  minCount: number;
  /** Watched titles with no rating: whether rating more can fill Hot takes. */
  unratedCount: number;
} & (
  | { avgOffset: null; contrarianScore: null; guiltyPleasures: []; notForYou: [] }
  | { avgOffset: number; contrarianScore: number; guiltyPleasures: RatingHabitItem[]; notForYou: RatingHabitItem[] }
);

export const fetchStats = () => userApi.get<StatsData>("/stats/");

export interface EpisodeProgressData {
  showId: number;
  season: number;
  episode: number;
}

/** Every show's progress (backup export). */
export const getAllEpisodeProgress = () =>
  fetchAllPages<EpisodeProgressData>(userApi, "/episode-progress/");

/** `unknown`: TMDB's details don't place the user. `unchecked`: they haven't arrived. */
export type UpNextStatus = "behind" | "stalled" | "caught_up" | "unknown" | "unchecked";

/** A show in progress and whether episodes are waiting (up-next). */
export interface UpNextItem {
  id: number;
  /** "" when TMDB's details haven't arrived. */
  title: string;
  posterPath: string | null;
  season: number;
  episode: number;
  updatedAt: string;
  status: UpNextStatus;
  /** Regular episodes aired after the tracked one; null when not countable. */
  behind: number | null;
  next: { season: number; episode: number; date: string } | null;
  ended: boolean;
}

export interface UpNextData {
  /** Most recently updated first. */
  items: UpNextItem[];
  /** Shows whose details weren't fetched this time: asking again gets more. */
  pending: number;
}

/** Shows in progress with their status: all of them, or the `limit` most recently updated. */
export const fetchUpNext = (limit?: number) =>
  userApi.get<UpNextData>("/up-next/", { params: { limit } });

export const getEpisodeProgress = (showId: number) =>
  userApi.get<EpisodeProgressData | null>(`/episode-progress/${showId}/`);

export const setEpisodeProgress = (showId: number, season: number, episode: number) =>
  userApi.post<EpisodeProgressData>(`/episode-progress/${showId}/`, { season, episode });

export const deleteEpisodeProgress = (showId: number) =>
  userApi.delete(`/episode-progress/${showId}/`);

export type { FollowScope };

export interface FollowedPersonEntry {
  id: number;
  personId: number;
  name: string;
  profilePath: string | null;
  /** When the follow was made (kept by a backup restore). */
  followedAt: string;
  scope: FollowScope;
}

export const getFollowedPeople = () =>
  fetchAllPages<FollowedPersonEntry>(userApi, "/followed-people/");

export const followPerson = (personId: number, name: string, profilePath: string | null, scope?: FollowScope) =>
  userApi.post<FollowedPersonEntry>("/followed-people/", { personId, name, profilePath, ...(scope ? { scope } : {}) });

export const unfollowPerson = (personId: number) =>
  userApi.delete(`/followed-people/${personId}/`);

export const setFollowScope = (personId: number, scope: FollowScope) =>
  userApi.patch<FollowedPersonEntry>(`/followed-people/${personId}/`, { scope });

// ─── Followed studios (follow-studios) ────────────────────────────────────────

export const getFollowedCompanies = () =>
  fetchAllPages<FollowedCompanyDTO>(userApi, "/followed-companies/");

export const followCompany = (companyId: number, name: string, logoPath: string | null) =>
  userApi.post<FollowedCompanyDTO>("/followed-companies/", { companyId, name, logoPath });

export const unfollowCompany = (companyId: number) =>
  userApi.delete(`/followed-companies/${companyId}/`);

// ─── My services (my-services) ────────────────────────────────────────────────

/** A streaming service as the app sends it. */
export type ServiceInput = Pick<StreamingServiceDTO, "providerId" | "name" | "logoPath">;

export const getMyServices = () => userApi.get<StreamingServiceDTO[]>("/my-services/");

// One service per request, so a change made from an old list can't undo another
// device's. Both answer the whole list, which brings that device's changes too.
export const addMyService = ({ providerId, name, logoPath }: ServiceInput) =>
  userApi.post<StreamingServiceDTO[]>("/my-services/", { providerId, name, logoPath });

export const removeMyService = (providerId: number) =>
  userApi.delete<StreamingServiceDTO[]>(`/my-services/${providerId}/`);

/** Titles from followed people dated in [from, to] (device days, at most 31), from saved credits only. */
export const fetchFollowedUpcoming = (from: string, to: string) =>
  userApi.get<FollowedUpcomingDTO>("/followed-people/upcoming/", { params: { from, to } });

/** Watchlist titles with a release in [from, to] (device days, at most 31) in `region`. */
export const fetchWatchlistUpcoming = (from: string, to: string, region: string, offset = 0) =>
  userApi.get<WatchlistUpcomingDTO>("/watchlist/upcoming/", { params: { from, to, region, offset } });

/** Length, genres and services of the user's unwatched watchlist titles, as far as they're looked up. */
export const fetchWatchlistFacts = (region: string, offset = 0) =>
  userApi.get<WatchlistFactsDTO>("/watchlist/facts/", { params: { region, offset } });

export const fetchFollowedPeopleRecommendations = () =>
  userApi.get<PersonalizedRecSection[]>("/recommendations/followed-people/");

export interface NewReleaseNotification {
  /** A followed person's or studio's release, news of a tracked show (show-news-bell),
   *  or a watchlist title's: a movie out digitally, a show's season (watchlist-releases). */
  kind: "release" | "episode" | "season" | "digital";
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  releaseDate: string;
  personName: string;
  /** The person's role on the title, within the follow's scope; "" when unknown. Plain text. */
  role: string;
  /** A followed studio's release (follow-studios): its name; `personName` is then "". */
  studioName?: string;
  /** Show news: the season it's about, and for "episode" the episode number (never its title: spoilers). */
  season?: number;
  episode?: number;
  /** "digital" only: the user's region has no digital date, so this is the US one. */
  usDate?: boolean;
  isUnread: boolean;
  /** Opaque: sent back by mark-seen, so exactly what the bell showed is recorded. */
  seenKey?: string;
}

export interface NewReleaseNotificationsResponse {
  items: NewReleaseNotification[];
  unreadCount: number;
}

export const fetchNewReleaseNotifications = (region: string) =>
  userApi.get<NewReleaseNotificationsResponse>("/notifications/new-releases/", { params: { region } });

/** `keys`: the `seenKey`s of the items the bell showed. */
export const markNotificationsSeen = (keys: string[]) =>
  userApi.post("/notifications/mark-seen/", { keys });

// ── Muted titles (mute-notification-items) ──────────────────────────────────

export const getMutedTitles = () => fetchAllPages<MutedTitleDTO>(userApi, "/notifications/muted/");

export const muteTitle = (mediaId: number, mediaType: MediaType, title: string) =>
  userApi.post<MutedTitleDTO>("/notifications/muted/", { mediaId, mediaType, title });

export const unmuteTitle = (mediaId: number, mediaType: MediaType) =>
  userApi.delete(`/notifications/muted/${mediaType}/${mediaId}/`);

/** A muted title in a backup restore. */
export interface BulkMutedEntry {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  mutedAt?: string;
}

/** Restore muted titles, create-only, keeping each mute's time. */
export function bulkImportMuted(entries: BulkMutedEntry[], options?: BulkOptions): Promise<BulkImportResult> {
  return postBulkChunks("/notifications/muted/bulk/", entries, options);
}

// ── Dismissed recommendations (dismiss-recommendations) ─────────────────────

export const getDismissedRecommendations = () =>
  fetchAllPages<DismissedRecommendationDTO>(userApi, "/recommendations/dismissed/");

export const dismissRecommendation = (mediaId: number, mediaType: MediaType, title: string) =>
  userApi.post<DismissedRecommendationDTO>("/recommendations/dismissed/", { mediaId, mediaType, title });

export const undismissRecommendation = (mediaId: number, mediaType: MediaType) =>
  userApi.delete(`/recommendations/dismissed/${mediaType}/${mediaId}/`);

/** A dismissed title in a backup restore. */
export interface BulkDismissedEntry {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  dismissedAt?: string;
}

/** Restore dismissed titles, create-only, keeping each dismissal's time. */
export function bulkImportDismissed(entries: BulkDismissedEntry[], options?: BulkOptions): Promise<BulkImportResult> {
  return postBulkChunks("/recommendations/dismissed/bulk/", entries, options);
}

// ── Rewatches (rewatches) ───────────────────────────────────────────────────

/** Every rewatch, newest first. */
export const getRewatches = () =>
  fetchAllPages<RewatchDTO>(userApi, "/rewatches/", { pageSize: LIBRARY_PAGE_SIZE });

/** How many rewatches one title has, without loading the rest. */
export const getRewatchCount = async (mediaId: number, mediaType: MediaType): Promise<number> =>
  (await userApi.get<Paginated<RewatchDTO>>("/rewatches/", { params: { mediaId, mediaType, page_size: 1 } })).data.count;

export interface RewatchInput {
  mediaId: number;
  mediaType: MediaType;
  /** A past viewing's time; absent = now. */
  watchedAt?: string;
  runtimeMinutes?: number;
  platform?: string;
}

/** Log a rewatch. A 200 (not 201) is one already logged at that same time. */
export const logRewatch = (rewatch: RewatchInput) => userApi.post<RewatchDTO>("/rewatches/", rewatch);

export const deleteRewatch = (id: number) => userApi.delete(`/rewatches/${id}/`);

/** A rewatch in a backup restore: its time is part of what identifies it. */
export interface BulkRewatchEntry {
  mediaId: number;
  mediaType: MediaType;
  watchedAt: string;
  watchedTz?: string;
  runtimeMinutes?: number;
  platform?: string;
}

/** Restore rewatches, create-only; one whose title isn't watched is left out. */
export function bulkImportRewatches(entries: BulkRewatchEntry[], options?: BulkOptions): Promise<BulkImportResult> {
  return postBulkChunks("/rewatches/bulk/", entries, options);
}

// ── Follow suggestions (follow-suggestions) ─────────────────────────────────

/** Actors in many of the user's watched titles, not followed or hidden. */
export const getFollowSuggestions = () => userApi.get<FollowSuggestionDTO[]>("/follow-suggestions/");

export const getHiddenSuggestions = () =>
  fetchAllPages<HiddenSuggestionDTO>(userApi, "/follow-suggestions/hidden/");

export const hideSuggestion = (personId: number, name: string) =>
  userApi.post<HiddenSuggestionDTO>("/follow-suggestions/hidden/", { personId, name });

export const unhideSuggestion = (personId: number) =>
  userApi.delete(`/follow-suggestions/hidden/${personId}/`);

/** A hidden person in a backup restore. */
export interface BulkHiddenSuggestionEntry {
  personId: number;
  name: string;
  hiddenAt?: string;
}

/** Restore hidden people, create-only, keeping each one's hidden time. */
export function bulkImportHiddenSuggestions(
  entries: BulkHiddenSuggestionEntry[], options?: BulkOptions,
): Promise<BulkImportResult> {
  return postBulkChunks("/follow-suggestions/hidden/bulk/", entries, options);
}

export default userApi;

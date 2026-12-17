/**
 * backup-diff: compare a backup with the account as it is now, before a
 * restore, and narrow the restore to the rows the user picked.
 *
 * A restore is create-only, so only rows the account lacks can come back;
 * rows in both whose values differ ("changed") are shown for information.
 */
import userApi, {
  getAllEpisodeProgress, getDismissedRecommendations, getFollowedCompanies, getFollowedPeople, getHiddenSuggestions, getMutedTitles,
  getMyServices, getRewatches,
  type EpisodeProgressData,
} from "../api/userApi";
import type { MediaType, RatingEntryDTO, UserListDTO, WatchlistEntryDTO } from "../types";
import type { BackupContents, BackupRewatch } from "./backup";
import { formatWatchedDate } from "./formatDate";
import { cutChars, type BackupRow } from "./csvParse";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "./fetchAllPages";
import { orderForImport } from "./listImport";
import { mediaLabel } from "./mediaLabel";
import { personLabel } from "./personLabel";
import { companyLabel } from "./companyLabel";
import { serviceLabel } from "./serviceLabel";
import { titleKey } from "./titleKey";

/** A library title the account holds: only its identity is compared. */
type TitleRef = Pick<WatchlistEntryDTO, "mediaId" | "mediaType">;
type AccountRating = Pick<RatingEntryDTO, "mediaId" | "mediaType" | "userRating" | "review">;

/** A rewatch's identity: one title can have several, each at its own time. */
type RewatchRef = Pick<BackupRewatch, "mediaId" | "mediaType" | "watchedAt">;

/** The account's data in every section a backup restores, read fresh. */
export interface AccountSnapshot {
  watchlist: TitleRef[];
  watched: TitleRef[];
  ratings: AccountRating[];
  didntFinish: TitleRef[];
  lists: UserListDTO[];
  followed: { personId: number }[];
  episodeProgress: EpisodeProgressData[];
  muted: TitleRef[];
  dismissed: TitleRef[];
  hiddenPeople: { personId: number }[];
  rewatches: RewatchRef[];
  followedStudios: { companyId: number }[];
  services: { providerId: number }[];
}

/** Read every section at once; one failed read fails the whole snapshot,
 *  because a partial one would show titles the account has as missing. */
export async function readAccountSnapshot(): Promise<AccountSnapshot> {
  const page = { pageSize: LIBRARY_PAGE_SIZE };
  const [
    watchlist, watched, ratings, didntFinish, lists, followed, episodeProgress, muted, dismissed, hiddenPeople, followedStudios,
    services, rewatches,
  ] =
    await Promise.all([
      fetchAllPages<TitleRef>(userApi, "/watchlist/", page),
      fetchAllPages<TitleRef>(userApi, "/watched/", page),
      fetchAllPages<AccountRating>(userApi, "/ratings/", page),
      fetchAllPages<TitleRef>(userApi, "/abandoned/", page),
      fetchAllPages<UserListDTO>(userApi, "/lists/"),
      getFollowedPeople(),
      getAllEpisodeProgress(),
      getMutedTitles(),
      getDismissedRecommendations(),
      getHiddenSuggestions(),
      getFollowedCompanies(),
      getMyServices(),
      getRewatches(),
    ]);
  return {
    watchlist, watched, ratings, didntFinish, lists, followed, episodeProgress, muted, dismissed, hiddenPeople,
    followedStudios, services: services.data, rewatches,
  };
}

interface ExistingList {
  id: number;
  name: string;
  createdAt: string;
}

/**
 * Pair each backup list with one of the account's lists, by name, then
 * creation time, each account list used at most once (the oldest unmatched
 * one when no creation time matches). Two backup lists that share a name stay
 * two lists. Iterates in the restore's order (`orderForImport`), so the
 * comparison and the restore pair the same way. Returns the paired list id
 * per backup list index, or undefined for a list the restore would create.
 */
export function pairBackupLists(
  backupLists: { name: string; createdAt?: string }[],
  existing: ExistingList[],
): (number | undefined)[] {
  const unmatchedByName = new Map<string, ExistingList[]>();
  for (const l of [...existing].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)) {
    unmatchedByName.set(l.name, [...(unmatchedByName.get(l.name) ?? []), l]);
  }
  const paired: (number | undefined)[] = backupLists.map(() => undefined);
  const indexed = backupLists.map((list, index) => ({ list, index }));
  for (const { list, index } of orderForImport(indexed, (e) => e.list.createdAt)) {
    const candidates = unmatchedByName.get(list.name);
    if (!candidates?.length) continue;
    const createdAt = list.createdAt;
    const sameTime = createdAt ? candidates.findIndex((l) => Date.parse(l.createdAt) === Date.parse(createdAt)) : -1;
    paired[index] = candidates.splice(sameTime === -1 ? 0 : sameTime, 1)[0]?.id;
  }
  return paired;
}

/** Rating rows a restore sends: one without a valid rating is never restored. */
export const restorableRatings = (rows: BackupRow[]) => rows.filter((r) => r.userRating !== undefined);

export type SectionKey =
  | "watchlist" | "watched" | "ratings" | "didntFinish" | "followed" | "episodeProgress" | "muted" | "dismissed"
  | "hiddenPeople" | "rewatches" | "followedStudios" | "services" | `list:${number}`;

/** A row the backup has and the account lacks: restorable, with a checkbox. */
export interface MissingRow {
  id: string;
  label: string;
  mediaId?: number;
  mediaType?: MediaType;
  posterPath?: string | null;
  /** A short second line (an episode position, say). */
  detail?: string;
}

/** A row in both whose value differs: shown, never restored. */
export interface ChangedRow {
  id: string;
  label: string;
  backupValue: string;
  accountValue: string;
}

export interface SectionDiff {
  key: SectionKey;
  title: string;
  missing: MissingRow[];
  addedSinceCount: number;
  changed: ChangedRow[];
}

export interface BackupDiff {
  sections: SectionDiff[];
  /** The account list each backup list was compared with (by index), or
   *  undefined for one the restore creates: the restore uses this pairing. */
  listPairing: (number | undefined)[];
}

/** The pick id of a missing list that has no items: the list itself. */
export const EMPTY_LIST_ROW = "@list";

type MediaRef = { mediaId: number; mediaType?: MediaType; type?: MediaType };
const mediaKey = (r: MediaRef) => titleKey(r.mediaId, (r.mediaType ?? r.type)!);
// By instant: the same time can be written with or without milliseconds.
const rewatchKey = (r: RewatchRef) => `${mediaKey(r)}@${Date.parse(r.watchedAt)}`;
const personKey = (r: { personId: number }) => `person:${r.personId}`;
const personRow = (r: { personId: number; name?: string | null }, id: string): MissingRow => ({ id, label: personLabel(r.name, r.personId) });
const showKey = (r: { showId: number }) => `show:${r.showId}`;
const studioKey = (r: { companyId: number }) => `studio:${r.companyId}`;
const serviceKey = (r: { providerId: number }) => `service:${r.providerId}`;

/** First row per key: the bulk endpoints skip a repeat in the same request. */
function firstByKey<T>(rows: T[], keyOf: (r: T) => string): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) if (!out.has(keyOf(r))) out.set(keyOf(r), r);
  return out;
}

function compareSection<B, A>(
  key: SectionKey,
  title: string,
  backupRows: B[],
  accountRows: A[],
  keyOf: (r: A | B) => string,
  toMissing: (r: B, id: string) => MissingRow,
  changed?: (b: B, a: A, id: string) => ChangedRow | null,
): SectionDiff {
  const backup = firstByKey(backupRows, keyOf);
  const account = firstByKey(accountRows, keyOf);
  const missing: MissingRow[] = [];
  const changes: ChangedRow[] = [];
  backup.forEach((row, id) => {
    const held = account.get(id);
    if (held === undefined) missing.push(toMissing(row, id));
    else {
      const c = changed?.(row, held, id);
      if (c) changes.push(c);
    }
  });
  let addedSinceCount = 0;
  account.forEach((_, id) => {
    if (!backup.has(id)) addedSinceCount += 1;
  });
  return { key, title, missing, addedSinceCount, changed: changes };
}

const mediaRow = (r: MediaRef & { title: string; posterPath?: string | null }, id: string): MissingRow => ({
  id, label: mediaLabel(r.title, r.mediaId), mediaId: r.mediaId, mediaType: (r.mediaType ?? r.type)!,
  ...(r.posterPath !== undefined ? { posterPath: r.posterPath } : {}),
});

const clip = (text: string) => {
  const cut = cutChars(text, 40);
  return cut === text ? text : `${cut}…`;
};

function ratingValue(rating: number, review: string, showReview: boolean): string {
  if (!showReview) return String(rating);
  return `${rating} · ${review ? `review "${clip(review)}"` : "no review"}`;
}

const episode = (p: { season: number; episode: number }) => `S${p.season} E${p.episode}`;

/** Compare a backup with the account. Sections the backup holds nothing in
 *  (an older backup without a newer file, say) are left out. */
export function diffBackup(contents: BackupContents, snapshot: AccountSnapshot): BackupDiff {
  const sections: SectionDiff[] = [];
  const add = (rows: unknown[], make: () => SectionDiff) => {
    if (rows.length > 0) sections.push(make());
  };

  add(contents.watchlist, () =>
    compareSection("watchlist", "Watchlist", contents.watchlist, snapshot.watchlist, mediaKey, mediaRow));
  add(contents.watched, () =>
    compareSection("watched", "Watched", contents.watched, snapshot.watched, mediaKey, mediaRow));
  // A rewatch goes back only beside its watch, the account's or one this
  // restore brings back first; the file holds no titles, so they come from there.
  const titles = new Map(contents.watched.map((r) => [mediaKey(r), r.title]));
  const held = new Set(snapshot.watched.map(mediaKey));
  const rewatches = contents.rewatches.filter((r) => titles.has(mediaKey(r)) || held.has(mediaKey(r)));
  add(rewatches, () =>
    compareSection("rewatches", "Rewatches", rewatches, snapshot.rewatches, rewatchKey, (r, id) => ({
      id, label: mediaLabel(titles.get(mediaKey(r)) ?? "", r.mediaId), mediaId: r.mediaId, mediaType: r.mediaType,
      detail: formatWatchedDate(r.watchedAt, r.watchedTz),
    })));
  const ratings = restorableRatings(contents.ratings);
  add(ratings, () =>
    compareSection(
      "ratings", "Ratings", ratings, snapshot.ratings, mediaKey,
      (r, id) => ({ ...mediaRow(r, id), detail: `Rated ${r.userRating}` }),
      (b, a, id) => {
        const backupReview = b.review ?? "";
        const reviewDiffers = backupReview !== a.review;
        if (b.userRating === a.userRating && !reviewDiffers) return null;
        return {
          id,
          label: mediaLabel(b.title, b.mediaId),
          backupValue: ratingValue(b.userRating!, backupReview, reviewDiffers),
          accountValue: ratingValue(a.userRating, a.review, reviewDiffers),
        };
      },
    ));
  // The server never shelves a watched title, the account's or one this
  // restore brings back first, so those rows aren't offered.
  const watchedKeys = new Set([...snapshot.watched, ...contents.watched].map(mediaKey));
  const shelf = contents.didntFinish.filter((r) => !watchedKeys.has(mediaKey(r)));
  add(shelf, () =>
    compareSection("didntFinish", "Didn't finish", shelf, snapshot.didntFinish, mediaKey, mediaRow));

  const paired = pairBackupLists(contents.lists, snapshot.lists);
  const byId = new Map(snapshot.lists.map((l) => [l.id, l]));
  contents.lists.forEach((list, index) => {
    const key: SectionKey = `list:${index}`;
    const title = `List: ${list.name}`;
    const existing = paired[index] === undefined ? undefined : byId.get(paired[index]!);
    if (existing === undefined && list.entries.length === 0) {
      sections.push({
        key, title, addedSinceCount: 0, changed: [],
        missing: [{ id: EMPTY_LIST_ROW, label: `${list.name} (empty list)` }],
      });
      return;
    }
    sections.push(compareSection(key, title, list.entries, existing?.items ?? [], mediaKey, mediaRow));
  });

  add(contents.followed, () =>
    compareSection(
      "followed", "Following", contents.followed, snapshot.followed, personKey,
      personRow,
    ));
  add(contents.followedStudios, () =>
    compareSection(
      "followedStudios", "Followed studios", contents.followedStudios, snapshot.followedStudios, studioKey,
      (c, id) => ({ id, label: companyLabel(c.name, c.companyId) }),
    ));
  add(contents.services, () =>
    compareSection(
      "services", "My services", contents.services, snapshot.services, serviceKey,
      (s, id) => ({ id, label: serviceLabel(s) }),
    ));
  add(contents.episodeProgress, () =>
    compareSection(
      "episodeProgress", "Episode progress", contents.episodeProgress, snapshot.episodeProgress, showKey,
      (p, id) => ({ id, label: `Show #${p.showId}`, detail: episode(p) }),
      (b, a, id) =>
        b.season === a.season && b.episode === a.episode
          ? null
          : { id, label: `Show #${b.showId}`, backupValue: episode(b), accountValue: episode(a) },
    ));
  add(contents.muted, () =>
    compareSection("muted", "Hidden from notifications", contents.muted, snapshot.muted, mediaKey, mediaRow));
  add(contents.dismissed, () =>
    compareSection("dismissed", "Hidden from For You", contents.dismissed, snapshot.dismissed, mediaKey, mediaRow));
  add(contents.hiddenPeople, () =>
    compareSection(
      "hiddenPeople", "Hidden from suggestions", contents.hiddenPeople, snapshot.hiddenPeople, personKey,
      personRow,
    ));
  return { sections, listPairing: paired };
}

/** Picked row ids per section. */
export type BackupPicks = Partial<Record<SectionKey, Set<string>>>;

/** Every missing row picked: the default, which restores what a restore
 *  without the comparison would add. */
export function pickAll(diff: BackupDiff): BackupPicks {
  const picks: BackupPicks = {};
  for (const s of diff.sections) picks[s.key] = new Set(s.missing.map((r) => r.id));
  return picks;
}

/** How many rows are picked across every section. */
export const pickedCount = (diff: BackupDiff, picks: BackupPicks) =>
  diff.sections.reduce((n, s) => n + (picks[s.key]?.size ?? 0), 0);

/**
 * The backup narrowed to the picked rows, for the restore to run on as it
 * would on the whole file. Rows the account already holds are dropped too:
 * the restore would only skip them. Lists keep their places (only their
 * entries narrow), so the restore pairs them exactly as the comparison did;
 * `restoredLists` says which of them to restore.
 */
export function pickedContents(contents: BackupContents, picks: BackupPicks): BackupContents {
  const keep = <T>(key: SectionKey, rows: T[], keyOf: (r: T) => string): T[] => {
    const ids = picks[key] ?? new Set<string>();
    const seen = new Set<string>();
    return rows.filter((r) => {
      const id = keyOf(r);
      if (!ids.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  };
  return {
    ...contents,
    watchlist: keep("watchlist", contents.watchlist, mediaKey),
    watched: keep("watched", contents.watched, mediaKey),
    rewatches: keep("rewatches", contents.rewatches, rewatchKey),
    ratings: keep("ratings", restorableRatings(contents.ratings), mediaKey),
    didntFinish: keep("didntFinish", contents.didntFinish, mediaKey),
    lists: contents.lists.map((list, index) => ({ ...list, entries: keep(`list:${index}`, list.entries, mediaKey) })),
    followed: keep("followed", contents.followed, personKey),
    followedStudios: keep("followedStudios", contents.followedStudios, studioKey),
    services: keep("services", contents.services, serviceKey),
    episodeProgress: keep("episodeProgress", contents.episodeProgress, showKey),
    muted: keep("muted", contents.muted, mediaKey),
    dismissed: keep("dismissed", contents.dismissed, mediaKey),
    hiddenPeople: keep("hiddenPeople", contents.hiddenPeople, personKey),
  };
}

/** Indexes of the backup lists a picked restore touches: one with a picked
 *  title, or a missing empty list picked as itself. */
export function restoredLists(picked: BackupContents, picks: BackupPicks): Set<number> {
  const out = new Set<number>();
  picked.lists.forEach((list, index) => {
    if (list.entries.length > 0 || picks[`list:${index}`]?.has(EMPTY_LIST_ROW)) out.add(index);
  });
  return out;
}

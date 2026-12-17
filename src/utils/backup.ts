import JSZip from "jszip";
import type { AbandonedEntry, MediaType, RatingEntry, UserList, WatchedEntry, WatchlistEntry } from "../types";
import type { RewatchDTO } from "../types/domain";
import { CSV_BOM, buildCSVString } from "./export";
import {
  byPosition, MAX_PLATFORM_LENGTH, MAX_TZ_LENGTH, normalizeWatchedAt, parseBackupCSV, parseBoundedText, parseCSVRecords,
  parseFollowScope, parseId, parseMediaType, parsePosterPath, parseRuntime, parseTitle,
  type BackupRow,
} from "./csvParse";
import type { FollowScope } from "../constants/followScopes";

export const BACKUP_FORMAT = "cinedb-backup";
// v3 added followed.csv and episode_progress.csv; older backups just lack them.
export const BACKUP_VERSION = 3;

/** A follow as stored in a backup. */
export interface BackupFollow {
  personId: number;
  name: string;
  profilePath: string | null;
  followedAt?: string;
  /** Missing in backups from before follow-role-scopes: restored as "all". */
  scope?: FollowScope;
}

/** A followed studio (follow-studios): followed_studios.csv. */
export interface BackupStudio {
  companyId: number;
  name: string;
  logoPath: string | null;
  followedAt?: string;
}

/** A streaming service the user has (my-services): services.csv. */
export interface BackupService {
  providerId: number;
  name: string;
  logoPath: string | null;
  addedAt?: string;
}

/** A title hidden from notifications (mute-notification-items): muted.csv. */
export interface BackupMuted {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  mutedAt?: string;
}

/** A title hidden from For You (dismiss-recommendations): dismissed.csv. */
export interface BackupDismissed {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  dismissedAt?: string;
}

/** A person hidden from follow suggestions (follow-suggestions): hidden_people.csv. */
export interface BackupHiddenPerson {
  personId: number;
  name: string;
  hiddenAt?: string;
}

/** A later viewing of a watched title (rewatches): rewatches.csv. Its time is
 *  part of what identifies it, so a row without a readable one is dropped. */
export interface BackupRewatch {
  mediaId: number;
  mediaType: MediaType;
  watchedAt: string;
  watchedTz?: string;
  runtimeMinutes?: number;
  platform?: string;
}

/** One show's episode progress as stored in a backup. */
export interface BackupProgress {
  showId: number;
  season: number;
  episode: number;
}

/** Account data beyond the media library (backup v3). */
export interface BackupSocial {
  followed: BackupFollow[];
  episodeProgress: BackupProgress[];
  /** The "Didn't finish" shelf (did-not-finish): didnt_finish.csv. */
  abandoned?: AbandonedEntry[];
  /** Titles hidden from notifications: muted.csv. */
  muted?: BackupMuted[];
  /** Titles hidden from For You: dismissed.csv. */
  dismissed?: BackupDismissed[];
  /** People hidden from follow suggestions: hidden_people.csv. */
  hiddenPeople?: BackupHiddenPerson[];
  /** Later viewings of watched titles: rewatches.csv. */
  rewatches?: Pick<RewatchDTO, "mediaId" | "mediaType" | "watchedAt" | "watchedTz" | "runtimeMinutes" | "platform">[];
  /** Followed studios: followed_studios.csv. */
  followedStudios?: BackupStudio[];
  /** The user's streaming services: services.csv. */
  services?: BackupService[];
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  /** Every list, empty ones included, with its original name. */
  // createdAt was added later (fix-stats-math); older backups lack it.
  // ranked (ranked-lists) is set only on ranked lists.
  lists: { file: string; name: string; description: string; createdAt?: string; ranked?: boolean }[];
}

export interface BackupContents {
  /** 1 for a backup without a manifest. */
  version: number;
  watchlist: BackupRow[];
  watched: BackupRow[];
  ratings: BackupRow[];
  /** The "Didn't finish" shelf; empty for backups without didnt_finish.csv. */
  didntFinish: BackupRow[];
  /** A `ranked` list's entries are in rank order (ranked-lists). */
  lists: { name: string; description: string; createdAt?: string; ranked?: boolean; entries: BackupRow[] }[];
  /** Empty for v1/v2 backups. */
  followed: BackupFollow[];
  episodeProgress: BackupProgress[];
  /** Empty for backups without muted.csv. */
  muted: BackupMuted[];
  /** Empty for backups without dismissed.csv. */
  dismissed: BackupDismissed[];
  /** Empty for backups without hidden_people.csv (follow-suggestions). */
  hiddenPeople: BackupHiddenPerson[];
  /** Empty for backups without rewatches.csv. */
  rewatches: BackupRewatch[];
  /** Empty for backups without followed_studios.csv (follow-studios). */
  followedStudios: BackupStudio[];
  /** Empty for backups without services.csv (my-services). */
  services: BackupService[];
}

const ITEM_COLUMNS = ["tmdb_id", "title", "type", "vote_average", "added_at", "poster_path"];
// watchlist-pins, then item-notes: appended, so older readers still read the rest.
const LIST_COLUMNS = [...ITEM_COLUMNS, "note", "position"];
const WATCHLIST_COLUMNS = [...ITEM_COLUMNS, "pinned_at", "note"];

/** A file name for each list, unique case-insensitively (Windows/macOS unzip). */
function listFileNames(lists: UserList[]): string[] {
  const used = new Set<string>();
  return lists.map((list) => {
    const base = list.name.replace(/[/\\?%*:|"<>]/g, "_").trim() || "list";
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return `lists/${name}.csv`;
  });
}

function csvOrHeader(rows: Record<string, unknown>[], columns: string[]): string {
  return rows.length > 0 ? buildCSVString(rows) : CSV_BOM + columns.join(",");
}

export function buildBackupZip(
  watchlist: WatchlistEntry[],
  watched: WatchedEntry[],
  ratings: RatingEntry[],
  lists: UserList[],
  exportedAt = new Date().toISOString(),
  social: BackupSocial = { followed: [], episodeProgress: [] },
): JSZip {
  const zip = new JSZip();

  zip.file(
    "watchlist.csv",
    csvOrHeader(
      watchlist.map((i) => ({
        tmdb_id: i.id, title: i.title, type: i.type, vote_average: i.voteAverage, added_at: i.addedAt,
        poster_path: i.posterPath ?? "", pinned_at: i.pinnedAt ?? "", note: i.note ?? "",
      })),
      WATCHLIST_COLUMNS,
    ),
  );

  // v2 appends runtime_minutes/platform after the v1 columns, so v1 readers still work;
  // watched_tz (the zone each watch was logged in) is appended last for the same reason.
  zip.file(
    "watched.csv",
    csvOrHeader(
      watched.map((i) => ({
        tmdb_id: i.id, title: i.title, type: i.type, vote_average: i.voteAverage, watched_at: i.watchedAt,
        poster_path: i.posterPath ?? "", runtime_minutes: i.runtimeMinutes ?? "", platform: i.platform ?? "",
        watched_tz: i.watchedTz ?? "",
      })),
      ["tmdb_id", "title", "type", "vote_average", "watched_at", "poster_path", "runtime_minutes", "platform", "watched_tz"],
    ),
  );

  zip.file(
    "ratings.csv",
    csvOrHeader(
      ratings.map((r) => ({ tmdb_id: r.id, title: r.title, type: r.type, user_rating: r.userRating, review: r.review, rated_at: r.ratedAt })),
      ["tmdb_id", "title", "type", "user_rating", "review", "rated_at"],
    ),
  );

  // did-not-finish: additive, so older readers ignore the file.
  zip.file(
    "didnt_finish.csv",
    csvOrHeader(
      (social.abandoned ?? []).map((i) => ({
        tmdb_id: i.id, title: i.title, type: i.type, vote_average: i.voteAverage, abandoned_at: i.abandonedAt,
        poster_path: i.posterPath ?? "",
      })),
      ["tmdb_id", "title", "type", "vote_average", "abandoned_at", "poster_path"],
    ),
  );

  zip.file(
    "followed.csv",
    csvOrHeader(
      social.followed.map((p) => ({
        person_id: p.personId, name: p.name, profile_path: p.profilePath ?? "", followed_at: p.followedAt ?? "",
        scope: p.scope ?? "all",
      })),
      ["person_id", "name", "profile_path", "followed_at", "scope"],
    ),
  );

  // follow-studios: additive, so older readers ignore the file.
  zip.file(
    "followed_studios.csv",
    csvOrHeader(
      (social.followedStudios ?? []).map((c) => ({
        company_id: c.companyId, name: c.name, logo_path: c.logoPath ?? "", followed_at: c.followedAt ?? "",
      })),
      ["company_id", "name", "logo_path", "followed_at"],
    ),
  );

  // my-services: additive, so older readers ignore the file.
  zip.file(
    "services.csv",
    csvOrHeader(
      (social.services ?? []).map((s) => ({
        provider_id: s.providerId, name: s.name, logo_path: s.logoPath ?? "", added_at: s.addedAt ?? "",
      })),
      ["provider_id", "name", "logo_path", "added_at"],
    ),
  );

  zip.file(
    "muted.csv",
    csvOrHeader(
      (social.muted ?? []).map((m) => ({
        media_id: m.mediaId, media_type: m.mediaType, title: m.title, muted_at: m.mutedAt ?? "",
      })),
      ["media_id", "media_type", "title", "muted_at"],
    ),
  );

  zip.file(
    "dismissed.csv",
    csvOrHeader(
      (social.dismissed ?? []).map((d) => ({
        media_id: d.mediaId, media_type: d.mediaType, title: d.title, dismissed_at: d.dismissedAt ?? "",
      })),
      ["media_id", "media_type", "title", "dismissed_at"],
    ),
  );

  zip.file(
    "hidden_people.csv",
    csvOrHeader(
      (social.hiddenPeople ?? []).map((h) => ({ person_id: h.personId, name: h.name, hidden_at: h.hiddenAt ?? "" })),
      ["person_id", "name", "hidden_at"],
    ),
  );

  zip.file(
    "rewatches.csv",
    csvOrHeader(
      (social.rewatches ?? []).map((r) => ({
        tmdb_id: r.mediaId, type: r.mediaType, watched_at: r.watchedAt, watched_tz: r.watchedTz,
        runtime_minutes: r.runtimeMinutes ?? "", platform: r.platform ?? "",
      })),
      ["tmdb_id", "type", "watched_at", "watched_tz", "runtime_minutes", "platform"],
    ),
  );

  zip.file(
    "episode_progress.csv",
    csvOrHeader(
      social.episodeProgress.map((p) => ({ show_id: p.showId, season: p.season, episode: p.episode })),
      ["show_id", "season", "episode"],
    ),
  );

  const files = listFileNames(lists);
  lists.forEach((list, idx) => {
    zip.file(
      files[idx]!,
      csvOrHeader(
        list.items.map((i) => ({
          tmdb_id: i.id, title: i.title, type: i.type, vote_average: i.voteAverage, added_at: i.addedAt,
          poster_path: i.posterPath ?? "", note: i.note ?? "", position: (list.ranked && i.position) || "",
        })),
        LIST_COLUMNS,
      ),
    );
  });

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    lists: lists.map((l, idx) => ({
      file: files[idx]!, name: l.name, description: l.description, createdAt: l.createdAt,
      ...(l.ranked ? { ranked: true } : {}),
    })),
  };
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  return zip;
}

// A real backup is a few MB at most. These caps stop a crafted ZIP (a "zip
// bomb") from being decompressed into memory and freezing the tab.
export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_BACKUP_ENTRY_BYTES = 50 * 1024 * 1024;
export const MAX_BACKUP_TOTAL_BYTES = 200 * 1024 * 1024;
export const BACKUP_TOO_LARGE = "This file is too large to be a CINE DB backup.";

export class BackupTooLargeError extends Error {
  constructor() {
    super(BACKUP_TOO_LARGE);
    this.name = "BackupTooLargeError";
  }
}

/**
 * An entry's uncompressed size as declared in the ZIP's central directory,
 * read without decompressing. JSZip keeps it on an internal field that its
 * types don't declare; a missing value counts as 0 (the file-size cap still holds).
 */
export function declaredUncompressedSize(entry: JSZip.JSZipObject): number {
  const size = (entry as unknown as { _data?: { uncompressedSize?: unknown } })._data?.uncompressedSize;
  return typeof size === "number" && Number.isFinite(size) && size > 0 ? size : 0;
}

/** Throws BackupTooLargeError before anything is read from an oversized file. */
export function checkBackupFileSize(bytes: number): void {
  if (bytes > MAX_BACKUP_FILE_BYTES) throw new BackupTooLargeError();
}

/** Throws BackupTooLargeError if any entry, or all of them together, would expand past the caps. */
export function checkBackupZipSize(zip: JSZip): void {
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const size = declaredUncompressedSize(entry);
    total += size;
    if (size > MAX_BACKUP_ENTRY_BYTES || total > MAX_BACKUP_TOTAL_BYTES) throw new BackupTooLargeError();
  }
}

function listCSVFiles(zip: JSZip): string[] {
  return Object.keys(zip.files).filter(
    (name) => name.startsWith("lists/") && name.endsWith(".csv") && !zip.files[name]!.dir,
  );
}

async function readRecords(zip: JSZip, path: string): Promise<Record<string, string>[]> {
  const file = zip.file(path);
  return file ? parseCSVRecords(await file.async("string")) : [];
}

async function readFollowed(zip: JSZip): Promise<BackupFollow[]> {
  const out: BackupFollow[] = [];
  for (const r of await readRecords(zip, "followed.csv")) {
    const personId = parseId(r.person_id);
    if (personId === null) continue;
    // Same per-row rules as the other sections: one bad value would fail its chunk.
    const followedAt = normalizeWatchedAt(r.followed_at ?? "");
    out.push({
      personId,
      name: parseTitle(r.name),
      profilePath: parsePosterPath(r.profile_path) ?? null,
      ...(followedAt ? { followedAt } : {}),
      scope: parseFollowScope(r.scope),
    });
  }
  return out;
}

async function readFollowedStudios(zip: JSZip): Promise<BackupStudio[]> {
  const out: BackupStudio[] = [];
  for (const r of await readRecords(zip, "followed_studios.csv")) {
    const companyId = parseId(r.company_id);
    if (companyId === null) continue; // that row only
    const followedAt = normalizeWatchedAt(r.followed_at ?? "");
    out.push({
      companyId,
      name: parseTitle(r.name),
      logoPath: parsePosterPath(r.logo_path) ?? null,
      ...(followedAt ? { followedAt } : {}),
    });
  }
  return out;
}

async function readServices(zip: JSZip): Promise<BackupService[]> {
  const out: BackupService[] = [];
  for (const r of await readRecords(zip, "services.csv")) {
    const providerId = parseId(r.provider_id);
    if (providerId === null) continue; // that row only
    const addedAt = normalizeWatchedAt(r.added_at ?? "");
    out.push({
      providerId,
      name: parseTitle(r.name),
      logoPath: parsePosterPath(r.logo_path) ?? null,
      ...(addedAt ? { addedAt } : {}),
    });
  }
  return out;
}

async function readMuted(zip: JSZip): Promise<BackupMuted[]> {
  const out: BackupMuted[] = [];
  for (const r of await readRecords(zip, "muted.csv")) {
    const mediaId = parseId(r.media_id);
    const mediaType = parseMediaType(r.media_type);
    if (mediaId === null || mediaType === undefined) continue; // that row only
    const mutedAt = normalizeWatchedAt(r.muted_at ?? "");
    out.push({ mediaId, mediaType, title: parseTitle(r.title), ...(mutedAt ? { mutedAt } : {}) });
  }
  return out;
}

async function readDismissed(zip: JSZip): Promise<BackupDismissed[]> {
  const out: BackupDismissed[] = [];
  for (const r of await readRecords(zip, "dismissed.csv")) {
    const mediaId = parseId(r.media_id);
    const mediaType = parseMediaType(r.media_type);
    if (mediaId === null || mediaType === undefined) continue; // that row only
    const dismissedAt = normalizeWatchedAt(r.dismissed_at ?? "");
    out.push({ mediaId, mediaType, title: parseTitle(r.title), ...(dismissedAt ? { dismissedAt } : {}) });
  }
  return out;
}

async function readHiddenPeople(zip: JSZip): Promise<BackupHiddenPerson[]> {
  const out: BackupHiddenPerson[] = [];
  for (const r of await readRecords(zip, "hidden_people.csv")) {
    const personId = parseId(r.person_id);
    if (personId === null) continue; // that row only
    const hiddenAt = normalizeWatchedAt(r.hidden_at ?? "");
    out.push({ personId, name: parseTitle(r.name), ...(hiddenAt ? { hiddenAt } : {}) });
  }
  return out;
}

async function readRewatches(zip: JSZip): Promise<BackupRewatch[]> {
  const out: BackupRewatch[] = [];
  for (const r of await readRecords(zip, "rewatches.csv")) {
    const mediaId = parseId(r.tmdb_id);
    const mediaType = parseMediaType(r.type);
    const watchedAt = normalizeWatchedAt(r.watched_at ?? "");
    if (mediaId === null || mediaType === undefined || !watchedAt) continue; // that row only
    const watchedTz = parseBoundedText(r.watched_tz, MAX_TZ_LENGTH);
    const runtimeMinutes = parseRuntime(r.runtime_minutes);
    const platform = parseBoundedText(r.platform, MAX_PLATFORM_LENGTH);
    out.push({
      mediaId, mediaType, watchedAt,
      ...(watchedTz ? { watchedTz } : {}),
      ...(runtimeMinutes !== undefined ? { runtimeMinutes } : {}),
      ...(platform ? { platform } : {}),
    });
  }
  return out;
}

async function readEpisodeProgress(zip: JSZip): Promise<BackupProgress[]> {
  const out: BackupProgress[] = [];
  for (const r of await readRecords(zip, "episode_progress.csv")) {
    const showId = parseId(r.show_id);
    const season = parseId(r.season);
    const episode = parseId(r.episode);
    if (showId !== null && season !== null && episode !== null) out.push({ showId, season, episode });
  }
  return out;
}

async function readCSV(zip: JSZip, path: string): Promise<BackupRow[]> {
  const file = zip.file(path);
  return file ? parseBackupCSV(await file.async("string")) : [];
}

/** Throws if the ZIP has nothing a backup would contain. */
export async function readBackupZip(zip: JSZip): Promise<BackupContents> {
  let manifest: BackupManifest | null = null;
  const manifestFile = zip.file("manifest.json");
  if (manifestFile) {
    try {
      const parsed = JSON.parse(await manifestFile.async("string"));
      if (parsed?.format === BACKUP_FORMAT && Array.isArray(parsed.lists)) manifest = parsed;
    } catch {
      // Unreadable manifest: fall back to the v1 rules below.
    }
  }

  const csvFiles = listCSVFiles(zip);
  const hasData =
    ["watchlist.csv", "watched.csv", "ratings.csv", "didnt_finish.csv", "followed.csv", "followed_studios.csv", "services.csv", "episode_progress.csv", "muted.csv", "dismissed.csv", "hidden_people.csv", "rewatches.csv"].some((f) => zip.file(f)) ||
    csvFiles.length > 0;
  if (!hasData && !manifest) {
    throw new Error("No recognizable CSV files found. Expected watchlist.csv, watched.csv, or lists/*.csv.");
  }

  const lists: BackupContents["lists"] = [];
  const seen = new Set<string>();
  for (const entry of manifest?.lists ?? []) {
    if (typeof entry?.name !== "string" || !entry.name.trim()) continue;
    seen.add(entry.file);
    const entries = typeof entry.file === "string" ? await readCSV(zip, entry.file) : [];
    const ranked = entry.ranked === true;
    lists.push({
      name: entry.name,
      description: typeof entry.description === "string" ? entry.description : "",
      ...(typeof entry.createdAt === "string" && entry.createdAt ? { createdAt: entry.createdAt } : {}),
      ...(ranked ? { ranked } : {}),
      entries: ranked ? byPosition(entries) : entries,
    });
  }
  // v1 backups (and CSVs a hand-edited manifest doesn't mention): name from the file.
  for (const path of csvFiles) {
    if (seen.has(path)) continue;
    const entries = await readCSV(zip, path);
    if (entries.length === 0) continue;
    lists.push({ name: path.replace(/^lists\//, "").replace(/\.csv$/, ""), description: "", entries });
  }

  return {
    version: manifest ? Number(manifest.version) || BACKUP_VERSION : 1,
    watchlist: await readCSV(zip, "watchlist.csv"),
    watched: await readCSV(zip, "watched.csv"),
    ratings: await readCSV(zip, "ratings.csv"),
    didntFinish: await readCSV(zip, "didnt_finish.csv"),
    lists,
    followed: await readFollowed(zip),
    episodeProgress: await readEpisodeProgress(zip),
    muted: await readMuted(zip),
    dismissed: await readDismissed(zip),
    hiddenPeople: await readHiddenPeople(zip),
    rewatches: await readRewatches(zip),
    followedStudios: await readFollowedStudios(zip),
    services: await readServices(zip),
  };
}

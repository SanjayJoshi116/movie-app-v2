import type { FollowScope } from "../constants/followScopes";

/** Makers (directors or creators) offered at most. */
const MAX_MAKERS = 2;
/** A rating at or above this, saved on a detail page, offers the follow nudge. */
export const NUDGE_MIN_RATING = 9;

export interface NudgeCandidate {
  id: number;
  name: string;
  profilePath: string | null;
  role: "Director" | "Creator" | "Lead";
  /** The scope a follow from the nudge gets: the work that earned the rating. */
  scope: FollowScope;
}

interface PersonLike {
  id?: unknown;
  name?: unknown;
  profile_path?: unknown;
}

interface NudgeDetails {
  /** Movie: cast and crew (the proxy keeps only Directors in crew). */
  credits?: { cast?: (PersonLike & { order?: unknown })[]; crew?: (PersonLike & { job?: unknown })[] } | null;
  /** TV: the show's creators and aggregate cast. */
  created_by?: PersonLike[] | null;
  aggregate_credits?: { cast?: (PersonLike & { order?: unknown })[] } | null;
}

function toCandidate(p: PersonLike, role: NudgeCandidate["role"], scope: FollowScope): NudgeCandidate | null {
  if (typeof p?.id !== "number" || !Number.isInteger(p.id) || p.id <= 0) return null;
  return {
    id: p.id,
    name: typeof p.name === "string" ? p.name : "",
    profilePath: typeof p.profile_path === "string" ? p.profile_path : null,
    role,
    scope,
  };
}

/** The first-billed cast member: lowest `order`, else the first listed. */
function lead(cast: (PersonLike & { order?: unknown })[]): PersonLike | undefined {
  let best: (PersonLike & { order?: unknown }) | undefined;
  for (const c of cast) {
    if (!best) best = c;
    else if (typeof c.order === "number" && (typeof best.order !== "number" || c.order < best.order)) best = c;
  }
  return best;
}

/**
 * Who a high rating offers to follow, from the detail answer already loaded:
 * a movie's directors or a show's creators (at most MAX_MAKERS, scope
 * directing_writing), then the lead (scope acting). One entry per person, the
 * maker role kept when they also star.
 */
export function nudgeCandidates(kind: "movie" | "tv", details: NudgeDetails | null | undefined): NudgeCandidate[] {
  if (!details) return [];
  const crew = details.credits?.crew;
  const creators = details.created_by;
  const makers: PersonLike[] = kind === "movie"
    ? (Array.isArray(crew) ? crew.filter((c) => c?.job === "Director") : [])
    : (Array.isArray(creators) ? creators : []);
  const cast = kind === "movie" ? details.credits?.cast : details.aggregate_credits?.cast;

  const out: NudgeCandidate[] = [];
  const seen = new Set<number>();
  const add = (c: NudgeCandidate | null) => {
    if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  };
  for (const m of makers) {
    if (out.length >= MAX_MAKERS) break;
    add(toCandidate(m, kind === "movie" ? "Director" : "Creator", "directing_writing"));
  }
  const first = Array.isArray(cast) ? lead(cast) : undefined;
  if (first) add(toCandidate(first, "Lead", "acting"));
  return out;
}

import { RATING_BAD, RATING_WARN, WATCHED_GREEN } from "../constants/ui";

/** Tag color for a TMDB vote average: green ≥8, amber ≥5, red below. */
export function ratingColor(vote: number): string {
  if (vote >= 8) return WATCHED_GREEN;
  if (vote >= 5) return RATING_WARN;
  return RATING_BAD;
}

/**
 * Fallback avatar fills, each at least 4.5:1 under the white initials
 * (AVATAR_INITIALS_TEXT): the initials are bold but under the large-text size.
 * Darker shades of the earlier orange, blue, green and teal, which measured
 * 2.9 to 4.3:1 (backlog 76).
 */
export const AVATAR_COLORS = ["#a8500e", "#8e44ad", "#1f6c9e", "#1e7e46", "#c0392b", "#0f7a66"] as const;

/** Stable fallback avatar background for a username (same name → same color). */
export function avatarColor(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) hash = username.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length] ?? AVATAR_COLORS[0];
}

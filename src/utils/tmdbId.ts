import { INT32_MAX } from "../constants/limits";

/** A number TMDB could use as an id: a whole one from 1 to INT32_MAX. */
export const isTmdbId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= INT32_MAX;

/** Text from an address as a TMDB id (no sign, no leading zeros), else null. */
export function parseTmdbId(raw: string | undefined): number | null {
  if (!raw || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  const n = Number(raw);
  return isTmdbId(n) ? n : null;
}

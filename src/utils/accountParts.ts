import {
  getAllEpisodeProgress, getDismissedRecommendations, getFollowedCompanies, getFollowedPeople, getHiddenSuggestions,
  getMutedTitles, getMyServices, getRewatches,
} from "../api/userApi";

/**
 * The account's collections that no always-loaded context holds, by their name
 * in the backup: what "Export All" reads at export time and what a restore is
 * compared with. A new one is a row here. `label` names it in "Couldn't load
 * your …".
 */
const ACCOUNT_PARTS = {
  followed: { label: "followed people", read: () => getFollowedPeople() },
  episodeProgress: { label: "episode progress", read: () => getAllEpisodeProgress() },
  muted: { label: "titles hidden from notifications", read: () => getMutedTitles() },
  dismissed: { label: "titles hidden from For You", read: () => getDismissedRecommendations() },
  followedStudios: { label: "followed studios", read: () => getFollowedCompanies() },
  services: { label: "streaming services", read: async () => (await getMyServices()).data },
  hiddenPeople: { label: "people hidden from suggestions", read: () => getHiddenSuggestions() },
  rewatches: { label: "rewatches", read: () => getRewatches() },
};

type Parts = typeof ACCOUNT_PARTS;
export type AccountParts = { [K in keyof Parts]: Awaited<ReturnType<Parts[K]["read"]>> };

const LABELS: readonly string[] = Object.values(ACCOUNT_PARTS).map((p) => p.label);
export const isAccountPartLabel = (label: string) => LABELS.includes(label);

/** Some parts couldn't be read; `labels` names them all. */
export class AccountPartsError extends Error {
  constructor(readonly labels: string[]) {
    super("Couldn't read every part of the account");
    // TS targets ES5, where extending Error loses the prototype without this.
    Object.setPrototypeOf(this, AccountPartsError.prototype);
  }
}

/** Reads every part at once. Rejects with `AccountPartsError` when any fails: a
 *  partial answer would pass for a library without that part. */
export async function readAccountParts(): Promise<AccountParts> {
  const keys = Object.keys(ACCOUNT_PARTS) as (keyof Parts)[];
  const results = await Promise.allSettled(keys.map((key): Promise<unknown> => ACCOUNT_PARTS[key].read()));
  const failed = keys.filter((_, i) => results[i]?.status === "rejected").map((key) => ACCOUNT_PARTS[key].label);
  if (failed.length > 0) throw new AccountPartsError(failed);
  return Object.fromEntries(
    keys.map((key, i) => [key, (results[i] as PromiseFulfilledResult<unknown>).value]),
  ) as AccountParts;
}

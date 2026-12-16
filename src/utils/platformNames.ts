import type { ServiceInput } from "../api/userApi";
import type { TMDBProvider, TMDBProviderRegion } from "../types";
import { regionOffers } from "./regionOffers";
import { serviceLabel } from "./serviceLabel";

const named = (list: TMDBProvider[]) =>
  list.filter((p) => typeof p?.provider_name === "string" && p.provider_name.length > 0);

/**
 * The platform names Mark as Watched offers (my-services): the user's services
 * that have the title, the user's other services the region has, then the
 * title's remaining providers. Each name once. `offered` is the region's whole
 * list, or null while unknown: then only services that have the title count.
 * With no services it's the title's providers, as it always was.
 */
export function platformNames(
  region: Partial<TMDBProviderRegion>, mine: ServiceInput[], offered: ServiceInput[] | null,
): string[] {
  const offers = regionOffers(region);
  // A free service is one the user can have, though it was never offered to everyone.
  const listed = named(offers.filter((o) => o.heading !== "Free").flatMap((o) => o.list));
  const having = named(offers.filter((o) => o.ownable).flatMap((o) => o.list));
  const nameHere = new Map(having.map((p) => [p.provider_id, p.provider_name]));
  const inRegion = new Map((offered ?? []).map((s) => [s.providerId, serviceLabel(s)]));
  const withTitle: string[] = [];
  const without: string[] = [];
  for (const service of mine) {
    const here = nameHere.get(service.providerId);
    const there = inRegion.get(service.providerId);
    if (here) withTitle.push(here);
    else if (there) without.push(there);
  }
  return [...new Set([...withTitle, ...without, ...listed.map((p) => p.provider_name)])];
}

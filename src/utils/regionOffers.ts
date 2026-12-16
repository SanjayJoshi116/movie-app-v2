import type { TMDBProvider, TMDBProviderRegion } from "../types";
import { arrayOr } from "./appended";

export interface RegionOffer {
  heading: string;
  /** A service listed here can be one the user has; a rental or a sale is a store's (my-services). */
  ownable: boolean;
  list: TMDBProvider[];
}

/** A region's providers by the way they offer the title. Free holds free and
 *  free-with-ads, each service once: both cost nothing. */
export function regionOffers(region: Partial<TMDBProviderRegion>): RegionOffer[] {
  const of = (value: TMDBProvider[] | undefined) => arrayOr<TMDBProvider>(value).filter((p) => p != null);
  const free = new Map([...of(region.free), ...of(region.ads)].map((p) => [p.provider_id, p]));
  return [
    { heading: "Streaming", ownable: true, list: of(region.flatrate) },
    { heading: "Free", ownable: true, list: [...free.values()] },
    { heading: "Rent", ownable: false, list: of(region.rent) },
    { heading: "Buy", ownable: false, list: of(region.buy) },
  ];
}

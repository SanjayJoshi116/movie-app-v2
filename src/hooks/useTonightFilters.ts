import { useCallback, useEffect, useMemo, useState } from "react";
import type { MediaType } from "../types";
import { pickKey } from "../utils/queryParams";
import { titleKey } from "../utils/titleKey";
import { ALL_GENRE_NAMES, genreNames, judge, LENGTHS, lengthLabel, type LengthFilter, type Verdict } from "../utils/tonightFilters";
import { savedNone } from "../utils/myServices";
import { useMyServices } from "./useMyServices";
import { useRegion } from "./useRegion";
import { useWatchlistFacts } from "./useWatchlistFacts";

const SS_LENGTH = "watchlist_length";
const SS_GENRE = "watchlist_genre";
const SS_SERVICES = "watchlist_on_services";

interface Title { id: number; type: MediaType }

/**
 * The Watchlist's length, genre and "On my services" filters (tonight-filters):
 * their choices, kept for the tab session, and what they say of a title. The
 * titles' facts are asked for only once a filter is on or the genre list opens.
 * `unwatched`: the titleKeys of the unwatched watchlist titles, so one that
 * joins them is looked up too.
 */
export function useTonightFilters(unwatched?: readonly string[]) {
  const [length, setLength] = useState<LengthFilter>(() => pickKey(sessionStorage.getItem(SS_LENGTH), LENGTHS, "any"));
  const [genre, setGenre] = useState(() => pickKey(sessionStorage.getItem(SS_GENRE), ["", ...ALL_GENRE_NAMES], ""));
  const [wantServices, setWantServices] = useState(() => sessionStorage.getItem(SS_SERVICES) === "1");
  const [genresAsked, setGenresAsked] = useState(false);
  useEffect(() => { sessionStorage.setItem(SS_LENGTH, length); }, [length]);
  useEffect(() => { sessionStorage.setItem(SS_GENRE, genre); }, [genre]);
  useEffect(() => { sessionStorage.setItem(SS_SERVICES, wantServices ? "1" : "0"); }, [wantServices]);

  const myServices = useMyServices();
  const { services, loading: servicesLoading, error: servicesError, retry: retryServices } = myServices;
  const noServices = savedNone(myServices);
  const onServices = wantServices && !noServices;

  const active = length !== "any" || genre !== "" || onServices;
  const { facts, status, check } = useWatchlistFacts(active || genresAsked, useRegion(), unwatched);

  const serviceIds = useMemo(
    () => (onServices ? new Set(services.map((s) => s.providerId)) : null),
    [onServices, services],
  );
  const verdict = useCallback(
    (t: Title): Verdict => judge(facts?.get(titleKey(t.id, t.type)), { length, genre, services: serviceIds }),
    [facts, length, genre, serviceIds],
  );

  const servicesFailed = onServices && !servicesLoading && servicesError != null;
  const state: "ready" | "loading" | "failed" = !active ? "ready"
    : servicesFailed || (facts === null && status === "failed") ? "failed"
      : (onServices && servicesLoading) || facts === null ? "loading" : "ready";

  return {
    length, setLength, genre, setGenre, onServices, setOnServices: setWantServices,
    noServices, servicesLoading,
    active, verdict, state,
    /** Titles are still being looked up: what passes so far isn't all of it. */
    checking: status === "checking",
    lookupFailed: status === "failed",
    check,
    retry: servicesFailed ? retryServices : check,
    /** The genre list opened: its choices come from the facts. */
    askGenres: useCallback(() => {
      setGenresAsked(true);
      if (status === "failed") check();
    }, [status, check]),
    /** The genres found among `titles`, the picked one always included. */
    genresOf: useCallback((titles: Title[]) => {
      const names = new Set(titles.flatMap((t) => {
        const fact = facts?.get(titleKey(t.id, t.type));
        return fact ? genreNames(fact) : [];
      }));
      if (genre) names.add(genre);
      return [...names].sort((a, b) => a.localeCompare(b));
    }, [facts, genre]),
    /** Shown on the cards while a filter is on. */
    lengthOf: (t: Title) => (active ? lengthLabel(facts?.get(titleKey(t.id, t.type))) : null),
    reset: useCallback(() => {
      setLength("any");
      setGenre("");
      setWantServices(false);
      setGenresAsked(false);
    }, []),
  };
}

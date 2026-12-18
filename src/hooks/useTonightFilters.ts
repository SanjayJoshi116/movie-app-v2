import { useCallback, useMemo, useState } from "react";
import type { MediaType } from "../types";
import { titleKey } from "../utils/titleKey";
import { ALL_GENRE_NAMES, genreNames, judge, LENGTHS, lengthLabel, type LengthFilter } from "../utils/tonightFilters";
import { savedNone } from "../utils/myServices";
import { useMyServices } from "./useMyServices";
import { useRegion } from "./useRegion";
import { useSessionChoice, useSessionFlag } from "./useSessionState";
import { useWatchlistFacts } from "./useWatchlistFacts";

const SS_LENGTH = "watchlist_length";
const SS_GENRE = "watchlist_genre";
const SS_SERVICES = "watchlist_on_services";
const GENRE_CHOICES = ["", ...ALL_GENRE_NAMES];

interface Title { id: number; type: MediaType }

/**
 * The Watchlist's length, genre and "On my services" filters (tonight-filters):
 * their choices, kept for the tab session, and what they say of a title. The
 * titles' facts are asked for only once a filter is on or the genre list opens.
 * `unwatched`: the titleKeys of the unwatched watchlist titles, so one that
 * joins them is looked up too.
 */
export function useTonightFilters(unwatched?: readonly string[]) {
  const [length, setLength] = useSessionChoice<LengthFilter>(SS_LENGTH, LENGTHS, "any");
  const [genre, setGenre] = useSessionChoice<string>(SS_GENRE, GENRE_CHOICES, "");
  const [wantServices, setWantServices] = useSessionFlag(SS_SERVICES);
  const [genresAsked, setGenresAsked] = useState(false);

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
  const judgeTitle = useMemo(
    () => (active ? (t: Title) => judge(facts?.get(titleKey(t.id, t.type)), { length, genre, services: serviceIds }) : undefined),
    [active, facts, length, genre, serviceIds],
  );

  const servicesFailed = onServices && !servicesLoading && servicesError != null;
  const state: "ready" | "loading" | "failed" = !active ? "ready"
    : servicesFailed || (facts === null && status === "failed") ? "failed"
      : (onServices && servicesLoading) || facts === null ? "loading" : "ready";

  return {
    length, setLength, genre, setGenre, onServices, setOnServices: setWantServices,
    noServices, servicesLoading,
    active, state,
    /** What the filters say of a title, for `useLibraryFilters`; undefined while none is on. */
    judge: judgeTitle,
    /** Titles are still being looked up: what passes so far isn't all of it. */
    checking: active && status === "checking",
    /** Titles are being looked up for any reason, the genre list's choices included. */
    lookingUp: status === "checking",
    /** No filter is on, or every title it judges has been looked up. */
    settled: !active || (state === "ready" && status !== "checking"),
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
    }, [setLength, setGenre, setWantServices]),
  };
}

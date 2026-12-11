import { useContext, useEffect } from "react";
import { FollowedCompaniesContext, type FollowedCompaniesContextType } from "../context/FollowedCompaniesContext";

/** Reads the shared followed-studios state from `FollowedCompaniesProvider`, fetching it on first use. */
export function useFollowedCompanies(): FollowedCompaniesContextType {
  const ctx = useContext(FollowedCompaniesContext);
  if (ctx === null) throw new Error("useFollowedCompanies must be used within FollowedCompaniesProvider");
  const { request } = ctx;
  useEffect(() => { request(); }, [request]);
  return ctx;
}

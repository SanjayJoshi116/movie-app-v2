import { useContext, useEffect } from "react";
import { MyServicesContext, type MyServicesContextType } from "../context/MyServicesContext";

const NO_SERVICES: MyServicesContextType = {
  services: [], loading: false, error: null,
  retry: () => undefined,
  quietReload: () => Promise.resolve(),
  add: () => Promise.reject(new Error("No MyServicesProvider.")),
  remove: () => Promise.reject(new Error("No MyServicesProvider.")),
  request: () => undefined,
};

/**
 * Reads the user's streaming services from `MyServicesProvider`, fetching them
 * on first use with `enabled`. Outside the provider (a test, an embed) the
 * user simply has none, as with useRegion().
 */
export function useMyServices(enabled = true): MyServicesContextType {
  const ctx = useContext(MyServicesContext) ?? NO_SERVICES;
  const { request } = ctx;
  useEffect(() => { if (enabled) request(); }, [enabled, request]);
  return ctx;
}

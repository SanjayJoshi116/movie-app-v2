import { useEffect, useState } from "react";
import { getPublicConfig, type PublicConfig, type RegistrationMode } from "../api/userApi";

/**
 * The server's public configuration. Registration reads "open" until the server answers, and if the
 * read fails. Hiding Register on a failed read would lock people out of a
 * working open server; showing it on a closed one costs one refused submit,
 * which says why.
 */
export function usePublicConfig(): PublicConfig {
  const [mode, setMode] = useState<RegistrationMode>("open");
  useEffect(() => {
    let cancelled = false;
    getPublicConfig()
      .then((config) => {
        if (!cancelled && config?.registration === "closed") setMode("closed");
      })
      .catch(() => { /* behave as open; the server still refuses */ });
    return () => {
      cancelled = true;
    };
  }, []);
  return { registration: mode };
}

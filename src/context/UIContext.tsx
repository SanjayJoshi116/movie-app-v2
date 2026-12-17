import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from "react";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { AuthContext } from "./AuthContext";
import type { ThemePreference, UIContextType } from "../types";
import { deviceRegion, toRegion } from "../utils/region";
import {
  applyDocumentTheme, DEFAULT_THEME_PREFERENCE, lightSchemeQuery, resolveTheme, systemPrefersLight,
  THEME_STORAGE_KEY, toThemePreference,
} from "../utils/documentTheme";

export const UIContext = createContext<UIContextType | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [includeAdult, setIncludeAdult] = useState(false);
  // The stored choice (system-theme): a device that never chose follows the
  // device's light/dark setting. Normalized, so a garbage value reads as System.
  const [storedPreference, setStoredPreference] = useLocalStorage<ThemePreference>(THEME_STORAGE_KEY, DEFAULT_THEME_PREFERENCE);
  const themePreference = toThemePreference(storedPreference);
  const [prefersLight, setPrefersLight] = useState(systemPrefersLight);
  const theme = resolveTheme(themePreference, prefersLight);
  // Like the theme, a device preference: kept across sign-out.
  const [storedRegion, setRegion] = useLocalStorage<string>("cinedb_region", deviceRegion());
  const region = toRegion(storedRegion);

  // Browse settings belong to the session: on sign-out they go back to the
  // defaults, so the next account in this tab doesn't inherit "include adult".
  // During render, like App's scope reset, so no page fetches
  // with the old values first. Theme is a device preference and stays. Read
  // from the context, not useAuth(), so UIProvider also renders without auth.
  const isAuthenticated = useContext(AuthContext)?.isAuthenticated ?? false;
  const [wasAuthenticated, setWasAuthenticated] = useState(isAuthenticated);
  if (wasAuthenticated !== isAuthenticated) {
    setWasAuthenticated(isAuthenticated);
    if (!isAuthenticated) {
      setSearchTerm("");
      setIncludeAdult(false);
    }
  }

  // Follow the device's setting live, only while the choice is System.
  useEffect(() => {
    if (themePreference !== "system") return;
    const query = lightSchemeQuery();
    if (!query) return;
    const onChange = () => setPrefersLight(query.matches);
    onChange();
    // Safari before 14 has only the deprecated addListener.
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    }
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }, [themePreference]);

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  // Typed input, and reads normalize anyway: the stored setter is enough.
  const setThemePreference = setStoredPreference;

  const clearSearch = useCallback(() => setSearchTerm(""), []);

  const value = useMemo<UIContextType>(() => ({
    searchTerm,
    setSearchTerm,
    clearSearch,
    includeAdult,
    setIncludeAdult,
    theme,
    themePreference,
    setThemePreference,
    region,
    setRegion,
  }), [
    searchTerm, clearSearch,
    includeAdult,
    theme, themePreference, setThemePreference,
    region, setRegion,
  ]);

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUIContext(): UIContextType {
  const ctx = useContext(UIContext);
  if (ctx === null)
    throw new Error("useUIContext must be used within UIProvider");
  return ctx;
}

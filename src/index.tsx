import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from "./context/AuthContext";
import { AppProvider } from "./context/AppContext";
import { ListsProvider } from "./context/ListsContext";
import { FollowedPeopleProvider } from "./context/FollowedPeopleContext";
import { FollowedCompaniesProvider } from "./context/FollowedCompaniesContext";
import { MyServicesProvider } from "./context/MyServicesContext";
import { NotificationsProvider } from "./hooks/useNotifications";
import { MutedTitlesProvider } from "./context/MutedTitlesContext";
import { CrossTabSync } from "./components/CrossTabSync";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";
import App from "./App";
import { applyDocumentTheme, readStoredTheme } from "./utils/documentTheme";
import { recordStartingScripts } from "./utils/appVersion";

// Prevent browser from auto-restoring scroll; our pages handle it explicitly
window.history.scrollRestoration = "manual";

// The saved (resolved) theme before the first render: UIContext's effect only runs after
// React mounts, and the page showed the light background until then.
applyDocumentTheme(readStoredTheme());

// The scripts this tab runs, for the new-version check (deploy-safe-tabs):
// read before React renders, so no page chunk webpack adds is among them.
recordStartingScripts();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* framer-motion skips transform/layout animations when the OS asks
          for reduced motion; App.css covers CSS ones (accessibility spec). */}
      <MotionConfig reducedMotion="user">
      {/* No transitions: React Router 7 would wrap each navigation in
          startTransition, keeping the old page up while a lazy page loads.
          Off keeps v6's timing (react-router-7 design, decision 2);
          tests render through TestRouter, which matches it. */}
      <BrowserRouter useTransitions={false}>
        <AuthProvider>
          <AppProvider>
            <ListsProvider>
              <FollowedPeopleProvider>
              <FollowedCompaniesProvider>
                <NotificationsProvider>
                  <MutedTitlesProvider>
                  <MyServicesProvider>
                    {/* Reloads what this account's other tabs changed (cross-tab-library-sync). */}
                    <CrossTabSync />
                    <App />
                  </MyServicesProvider>
                  </MutedTitlesProvider>
                </NotificationsProvider>
              </FollowedCompaniesProvider>
              </FollowedPeopleProvider>
            </ListsProvider>
          </AppProvider>
        </AuthProvider>
      </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  </React.StrictMode>
);

import { useState, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router";
import { AnimatePresence } from "framer-motion";
import { ConfigProvider, App as AntApp } from "antd";
import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import { FilterPanel } from "./components/layout/FilterPanel";
import ErrorBoundary from "./components/ErrorBoundary";
import RouteAnnouncer from "./components/RouteAnnouncer";
import UpdateNotice from "./components/UpdateNotice";
import KeyboardHelp from "./components/KeyboardHelp";
import TmdbStatusNotice from "./components/TmdbStatusNotice";
import { TmdbImportOffer } from "./components/TmdbImportOffer";
import { useUIContext } from "./context/UIContext";
import { useAuth } from "./context/AuthContext";
import { darkThemeConfig, lightThemeConfig } from "./theme/antdTheme";
import type { FilterValues, SortOption } from "./types";
import { animeModeOf, browseScope, DEFAULT_SORT, type BrowseScope } from "./utils/browseFilters";
import {
  isAuthOnlyPath, isPublicLinkPath, postLoginPath, loginRedirectState,
} from "./utils/postLoginPath";
import { lazyPage } from "./utils/lazyPage";
import "./App.css";

const HomePage = lazyPage(() => import("./pages/HomePage"));
const MovieDetailPage = lazyPage(() => import("./pages/MovieDetailPage"));
const TVDetailPage = lazyPage(() => import("./pages/TVDetailPage"));
const PersonPage = lazyPage(() => import("./pages/PersonPage"));
const ListDetailPage = lazyPage(() => import("./pages/ListDetailPage"));
const PeoplePage = lazyPage(() => import("./pages/PeoplePage"));
const WatchlistPage = lazyPage(() => import("./pages/WatchlistPage"));
const RecommendationsPage = lazyPage(() => import("./pages/RecommendationsPage"));
const WatchedPage = lazyPage(() => import("./pages/WatchedPage"));
const RateQueuePage = lazyPage(() => import("./pages/RateQueuePage"));
const DidNotFinishPage = lazyPage(() => import("./pages/DidNotFinishPage"));
const RatingsPage = lazyPage(() => import("./pages/RatingsPage"));
const PersonalHomePage = lazyPage(() => import("./pages/PersonalHomePage"));
const UpNextPage = lazyPage(() => import("./pages/UpNextPage"));
const CollectionPage = lazyPage(() => import("./pages/CollectionPage"));
const DiscoverByPage = lazyPage(() => import("./pages/DiscoverByPage"));
const WelcomePage = lazyPage(() => import("./pages/WelcomePage"));
const AnimePage = lazyPage(() => import("./pages/AnimePage"));
const CalendarPage = lazyPage(() => import("./pages/CalendarPage"));
const ListsPage = lazyPage(() => import("./pages/ListsPage"));
const SearchPage = lazyPage(() => import("./pages/SearchPage"));
const StatsPage = lazyPage(() => import("./pages/StatsPage"));
const FollowingPage = lazyPage(() => import("./pages/FollowingPage"));
const LoginPage = lazyPage(() => import("./pages/LoginPage"));
const RegisterPage = lazyPage(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazyPage(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazyPage(() => import("./pages/ResetPasswordPage"));
const VerifyEmailPage = lazyPage(() => import("./pages/VerifyEmailPage"));
const UndoChangePage = lazyPage(() => import("./pages/UndoChangePage"));
const TMDBCallbackPage = lazyPage(() => import("./pages/TMDBCallbackPage"));
const NotFoundPage = lazyPage(() => import("./pages/NotFoundPage"));

function AppInner() {
  const location = useLocation();
  // UI context only: useAppContext() also subscribes to the watched/watchlist/
  // ratings contexts, which re-rendered the whole route tree on every change.
  const { theme } = useUIContext();
  const { isAuthenticated, isLoading, signedOutInThisTab } = useAuth();
  // The browse scope the filter drawer was opened on: it shows only there, so
  // leaving the browse pages (or switching scope) closes it without a reset.
  const [filterPanelScope, setFilterPanelScope] = useState<BrowseScope | null>(null);
  const [activeFilters, setActiveFilters] = useState<FilterValues | null>(null);
  const [activeSortBy, setActiveSortBy] = useState<SortOption>(DEFAULT_SORT);
  const [activeGenres, setActiveGenres] = useState<number[]>([]);
  const [animeMediaType, setAnimeMediaType] = useState<"tv" | "movies">("tv");

  // A Back-restore of an Anime grid carries its mode in the saved category.
  // Adopt it during render, once per history entry, so the scope (and its
  // filter reset) matches the restored grid's first request, instead of
  // AnimePage's mount effect correcting it after a request in the other mode.
  const restore = location.state as { isReturn?: boolean; activeCategory?: string } | null;
  const [animeSyncedKey, setAnimeSyncedKey] = useState<string | null>(null);
  // History state is untyped data: a non-string category is ignored, never
  // passed on to a string method in the shell's render.
  if (
    location.pathname === "/anime" && restore?.isReturn && typeof restore.activeCategory === "string"
    && location.key !== animeSyncedKey
  ) {
    setAnimeSyncedKey(location.key);
    const restoredMode = animeModeOf(restore.activeCategory);
    if (restoredMode !== animeMediaType) setAnimeMediaType(restoredMode);
  }

  // Applied filters (genres included) belong to one browse media type. Off browse pages the
  // scope is null and nothing resets, so Movies → detail → Movies keeps them;
  // entering a different scope drops them. The reset happens during render
  // (not in an effect) so the newly mounted page never fetches with the
  // previous scope's filters.
  const filterScope = browseScope(location.pathname, animeMediaType);
  const [appliedScope, setAppliedScope] = useState<BrowseScope | null>(filterScope);
  if (filterScope !== null && filterScope !== appliedScope) {
    setAppliedScope(filterScope);
    setActiveFilters(null);
    setActiveSortBy(DEFAULT_SORT);
    setActiveGenres([]);
  }
  // Leaving or switching the scope closes the drawer for good, so coming back
  // (Back/Forward) doesn't reopen it unasked.
  if (filterPanelScope !== null && filterPanelScope !== filterScope) {
    setFilterPanelScope(null);
  }
  const showFilterPanel = filterScope !== null && filterPanelScope === filterScope;
  const setShowFilterPanel = (open: boolean) => setFilterPanelScope(open ? filterScope : null);
  const toggleFilterPanel = () => setShowFilterPanel(!showFilterPanel);

  // Applied filters, sort and the Anime mode end with the session, like UIContext's settings.
  const [filtersForSignedIn, setFiltersForSignedIn] = useState(isAuthenticated);
  if (filtersForSignedIn !== isAuthenticated) {
    setFiltersForSignedIn(isAuthenticated);
    if (!isAuthenticated) {
      setActiveFilters(null);
      setActiveSortBy(DEFAULT_SORT);
      setActiveGenres([]);
      setAnimeMediaType("tv");
      setFilterPanelScope(null);
    }
  }

  const onAuthOnlyPage = isAuthOnlyPath(location.pathname);
  // Emailed links (reset, email confirmation, "this wasn't me") stay public
  // and reachable when signed in: they must work on any device.
  const isPublicPath = onAuthOnlyPage || isPublicLinkPath(location.pathname);
  if (!isLoading && !isAuthenticated && !isPublicPath) {
    return <Navigate to="/login" state={loginRedirectState(location, signedOutInThisTab)} replace />;
  }
  if (onAuthOnlyPage) {
    // Blank while the session restores, so a signed-in user never sees the form flash.
    if (isLoading) return null;
    // Same target LoginPage navigates to after signing in.
    if (isAuthenticated) return <Navigate to={postLoginPath(location.state)} replace />;
  }

  const isBrowsePage = filterScope !== null;
  const isMovieForFilter = filterScope === "movie" || filterScope === "anime-movies";

  const handleApplyFilters = (filters: FilterValues, sortBy: SortOption, genres: number[]) => {
    setActiveFilters(filters);
    setActiveSortBy(sortBy);
    setActiveGenres(genres);
    setShowFilterPanel(false);
  };

  const handleResetFilters = () => {
    setActiveFilters(null);
    setActiveSortBy(DEFAULT_SORT);
    setActiveGenres([]);
  };

  return (
    // `virtual` off: antd's virtual list gives a select's options aria-selected
    // but no role (axe: aria-allowed-attr). No select here has over a few hundred.
    <ConfigProvider theme={theme === "dark" ? darkThemeConfig : lightThemeConfig} virtual={false}>
      <AntApp>
      <div className="app-shell">
        <RouteAnnouncer />
        {isAuthenticated && <TmdbImportOffer />}
        {isAuthenticated && (
          <Sidebar
            isBrowsePage={isBrowsePage}
            showFilterPanel={showFilterPanel}
            onToggleFilterPanel={toggleFilterPanel}
          />
        )}

        <main className="app-content">
          {isBrowsePage && (
            <FilterPanel
              key={filterScope}
              open={showFilterPanel}
              onClose={() => setShowFilterPanel(false)}
              isMovie={isMovieForFilter}
              appliedFilters={activeFilters}
              appliedSortBy={activeSortBy}
              appliedGenres={activeGenres}
              onApply={handleApplyFilters}
              onReset={handleResetFilters}
            />
          )}

          <TmdbStatusNotice />

          <AnimatePresence mode="wait">
            {/* Keyed on the path: besides the page transition, this mounts a
                fresh detail/person page for each id, so the previous subject
                never shows (or titles the tab) under the new address. The
                Suspense boundary is keyed too: one outside would keep the
                previous page mounted (hidden, still titling the tab and read
                out by RouteAnnouncer) while a lazy page's code loads. */}
            <Suspense key={location.pathname} fallback={<div />}>
            <Routes location={location}>
              <Route path="/" element={<Navigate to="/home" replace />} />
              <Route path="/home" element={<ErrorBoundary><PersonalHomePage /></ErrorBoundary>} />
              <Route path="/up-next" element={<ErrorBoundary><UpNextPage /></ErrorBoundary>} />
              <Route
                path="/movies"
                element={
                  <ErrorBoundary>
                    <HomePage tab="movies" externalFilters={activeFilters} externalSortBy={activeSortBy} externalGenres={activeGenres} />
                  </ErrorBoundary>
                }
              />
              <Route
                path="/tv"
                element={
                  <ErrorBoundary>
                    <HomePage tab="tv" externalFilters={activeFilters} externalSortBy={activeSortBy} externalGenres={activeGenres} />
                  </ErrorBoundary>
                }
              />
              <Route
                path="/anime"
                element={
                  <ErrorBoundary>
                    <AnimePage
                      externalFilters={activeFilters}
                      externalSortBy={activeSortBy}
                      externalGenres={activeGenres}
                      initialMode={animeMediaType}
                      onMediaTypeChange={setAnimeMediaType}
                    />
                  </ErrorBoundary>
                }
              />
              <Route path="/movie/:id" element={<ErrorBoundary><MovieDetailPage /></ErrorBoundary>} />
              <Route path="/tv/:id" element={<ErrorBoundary><TVDetailPage /></ErrorBoundary>} />
              <Route path="/person/:id" element={<ErrorBoundary><PersonPage /></ErrorBoundary>} />
              <Route path="/lists/:id" element={<ErrorBoundary><ListDetailPage /></ErrorBoundary>} />
              <Route path="/people" element={<ErrorBoundary><PeoplePage /></ErrorBoundary>} />
              <Route path="/search" element={<ErrorBoundary><SearchPage /></ErrorBoundary>} />
              <Route path="/login" element={<ErrorBoundary><LoginPage /></ErrorBoundary>} />
              <Route path="/register" element={<ErrorBoundary><RegisterPage /></ErrorBoundary>} />
              <Route path="/forgot-password" element={<ErrorBoundary><ForgotPasswordPage /></ErrorBoundary>} />
              <Route path="/reset-password/:uid/:token" element={<ErrorBoundary><ResetPasswordPage /></ErrorBoundary>} />
              <Route path="/verify-email/:token" element={<ErrorBoundary><VerifyEmailPage /></ErrorBoundary>} />
              <Route path="/undo-change/:token" element={<ErrorBoundary><UndoChangePage /></ErrorBoundary>} />
              <Route path="/tmdb-callback" element={<ErrorBoundary><TMDBCallbackPage /></ErrorBoundary>} />
              <Route path="/watchlist" element={<ErrorBoundary><WatchlistPage /></ErrorBoundary>} />
              <Route path="/watched" element={<ErrorBoundary><WatchedPage /></ErrorBoundary>} />
              <Route path="/watched/rate" element={<ErrorBoundary><RateQueuePage /></ErrorBoundary>} />
              <Route path="/watched/didnt-finish" element={<ErrorBoundary><DidNotFinishPage /></ErrorBoundary>} />
              <Route path="/watched/ratings" element={<ErrorBoundary><RatingsPage /></ErrorBoundary>} />
              <Route path="/collection/:id" element={<ErrorBoundary><CollectionPage /></ErrorBoundary>} />
              <Route path="/company/:id" element={<ErrorBoundary><DiscoverByPage kind="company" /></ErrorBoundary>} />
              <Route path="/keyword/:id" element={<ErrorBoundary><DiscoverByPage kind="keyword" /></ErrorBoundary>} />
              <Route path="/recommendations" element={<ErrorBoundary><RecommendationsPage /></ErrorBoundary>} />
              <Route path="/welcome" element={<ErrorBoundary><WelcomePage /></ErrorBoundary>} />
              <Route path="/calendar" element={<ErrorBoundary><CalendarPage /></ErrorBoundary>} />
              <Route path="/lists" element={<ErrorBoundary><ListsPage /></ErrorBoundary>} />
              <Route path="/stats" element={<ErrorBoundary><StatsPage /></ErrorBoundary>} />
              <Route path="/following" element={<ErrorBoundary><FollowingPage /></ErrorBoundary>} />
              <Route path="*" element={<ErrorBoundary><NotFoundPage /></ErrorBoundary>} />
            </Routes>
            </Suspense>
          </AnimatePresence>
        </main>

        <UpdateNotice />
        {isAuthenticated && <KeyboardHelp />}

        {isAuthenticated && (
          <BottomNav
            isBrowsePage={isBrowsePage}
            showFilterPanel={showFilterPanel}
            onToggleFilterPanel={toggleFilterPanel}
          />
        )}
      </div>
      </AntApp>
    </ConfigProvider>
  );
}

function App() {
  return <AppInner />;
}

export default App;

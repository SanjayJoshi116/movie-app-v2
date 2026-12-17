import path from "path";
import type { Page } from "@playwright/test";
import { test, expect, mockAppApi, seedAuth, paginated, movieDetail } from "./fixtures";
import type { StatsData, PersonalizedRecSection } from "../src/api/userApi";
import type { WatchlistEntryDTO } from "../src/types/domain";
import type { TMDBMovieSummary } from "../src/types/tmdb";

// visual-regression: key pages compared with stored screenshots, both themes,
// the three widths responsive.spec.ts visits. Baselines are made only on CI's
// runner image (fonts rasterize differently on Windows), so this spec skips
// off Linux, and CI runs it in its own `visual` job, outside the e2e shards.
// Refresh baselines with a manual run (workflow_dispatch input
// update-visual-baselines) and commit the uploaded folder.

test.skip(process.platform !== "linux", "baselines are made on the CI runner (Linux) only");
test.skip(({ isMobile }) => isMobile, "the 375 px width covers phones; one project makes the baselines");
// With the fixed clock below, "today" and relative dates ("3 years ago") are
// the same on every run.
test.use({ timezoneId: "UTC" });

const ASSETS = path.join(__dirname, "assets");
const FONT_FILES = /\/(Poppins-(?:ExtraLight|Regular|SemiBold|Bold)\.ttf)$/;

type Theme = "dark" | "light";

const WIDTHS = [
  { name: "phone", width: 375, height: 667 },
  { name: "tablet", width: 800, height: 900 },
  { name: "desktop", width: 1280, height: 900 },
];

const MOVIES: TMDBMovieSummary[] = Array.from({ length: 12 }, (_, i) => ({
  id: 100 + i, title: `Movie ${i + 1}`, poster_path: `/poster${i + 1}.jpg`, backdrop_path: `/backdrop${i + 1}.jpg`,
  overview: "A fixed overview for screenshots.", vote_average: 6 + (i % 4), vote_count: 500,
  release_date: `20${10 + i}-03-01`, genre_ids: [18], original_language: "en", popularity: 100 - i,
}));
const LIST_PAGE = { results: MOVIES, total_pages: 1, total_results: MOVIES.length, page: 1 };

const WATCHLIST: WatchlistEntryDTO[] = MOVIES.slice(0, 6).map((m, i) => ({
  id: i + 1, mediaId: m.id, mediaType: "movie", title: m.title, posterPath: m.poster_path,
  voteAverage: m.vote_average, note: "", addedAt: `2026-06-0${i + 1}T12:00:00Z`, pinnedAt: null,
}));

const STATS: StatsData = {
  totalWatched: 42, rewatchCount: 0, moviesCount: 30, tvCount: 12, totalRatings: 25, avgUserRating: 7.4, avgTmdbRating: 7.1,
  ratingDistribution: Array.from({ length: 10 }, (_, i) => ({ rating: String(i + 1), count: [0, 0, 1, 1, 2, 3, 6, 7, 4, 1][i] ?? 0 })),
  monthlyActivity: [
    { month: "Jan 2026", count: 4 }, { month: "Feb 2026", count: 6 }, { month: "Mar 2026", count: 3 },
    { month: "Apr 2026", count: 8 }, { month: "May 2026", count: 5 }, { month: "Jun 2026", count: 2 },
  ],
  topGenres: [{ genre: "Drama", count: 14 }, { genre: "Comedy", count: 9 }, { genre: "Thriller", count: 6 }],
  languageBreakdown: [], decadeBreakdown: [], dailyActivity: [],
  topRatedItems: [], recentItems: [], totalRuntimeMinutes: 5400, runtimeMissing: 0, platformBreakdown: [],
  ratingByGenre: [{ genre: "Drama", avgRating: 7.8 }, { genre: "Comedy", avgRating: 6.9 }],
  reviewsWritten: 3, listsCount: 2, listsItemsCount: 11, watchlistTotal: 6, watchlistUnwatched: 6,
  ratingHabits: { count: 25, minCount: 5, unratedCount: 4, avgOffset: 0.3, contrarianScore: 12, notForYou: [], guiltyPleasures: [] },
  metadataPending: 0, tmdbBudgetSpent: false,
};

const SECTION = {
  key: "genre-18", label: "Your Taste: Drama",
  items: MOVIES.map((m) => ({ id: m.id, type: "movie" as const, title: m.title, posterPath: m.poster_path, voteAverage: m.vote_average })),
} satisfies PersonalizedRecSection;

/** TMDB list endpoints the grids and the hero read. */
const TMDB_LISTS = /\/api\/tmdb\/(trending|discover|movie\/(popular|top_rated|now_playing|upcoming)|tv\/(popular|top_rated|on_the_air|airing_today))(\/|\?|$)/;

interface PageCase {
  name: string;
  path: string;
  title: string;
  signedOut?: boolean;
  setup?: (page: Page) => Promise<unknown>;
}

const PAGES: PageCase[] = [
  { name: "login", path: "/login", title: "Sign In", signedOut: true },
  { name: "home", path: "/home", title: "Home" },
  { name: "movies", path: "/movies", title: "Movies" },
  {
    name: "movie", path: "/movie/550", title: "Fight Club",
    setup: (page) => page.route("**/api/tmdb/movie/550**", (r) => r.fulfill({ json: movieDetail({
      id: 550, title: "Fight Club", poster_path: "/poster.jpg", backdrop_path: "/backdrop.jpg",
      release_date: "1999-10-15", runtime: 139, vote_average: 8.4, genres: [{ id: 18, name: "Drama" }],
      overview: "A fixed overview for screenshots.",
    }) })),
  },
  {
    name: "watchlist", path: "/watchlist", title: "Watchlist",
    setup: (page) => page.route("**/api/watchlist/**", (r) => r.fulfill({ json: paginated(WATCHLIST) })),
  },
  {
    name: "stats", path: "/stats", title: "Stats",
    setup: (page) => page.route("**/api/stats/**", (r) => r.fulfill({ json: STATS })),
  },
  {
    name: "recommendations", path: "/recommendations", title: "For You",
    setup: async (page) => {
      await page.route("**/api/recommendations/for-you/**", (r) =>
        r.fulfill({ json: { seedCount: 1, status: "ready", sections: [SECTION], detailsPending: 0, tmdbBudgetSpent: false } }));
      await page.route("**/api/recommendations/personalized/**", (r) =>
        r.fulfill({ json: { seedCount: 1, status: "ready", sections: [] } }));
      await page.route("**/api/recommendations/followed-people/**", (r) => r.fulfill({ json: [] }));
    },
  },
];

/** Remote images and fonts answered locally, so nothing depends on the network. */
async function routeRemoteAssets(page: Page) {
  await page.route("https://image.tmdb.org/**", (r) => r.fulfill({ path: path.join(ASSETS, "poster.png"), contentType: "image/png" }));
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ path: path.join(ASSETS, "fonts", "poppins.css"), contentType: "text/css" }));
  await page.route("https://fonts.gstatic.com/**", (r) => {
    const file = FONT_FILES.exec(new URL(r.request().url()).pathname)?.[1];
    return file
      ? r.fulfill({ path: path.join(ASSETS, "fonts", file), contentType: "font/ttf" })
      : r.fulfill({ status: 404, body: "" });
  });
}

for (const p of PAGES) {
  for (const theme of ["dark", "light"] as Theme[]) {
    for (const size of WIDTHS) {
      test(`@visual ${p.name} ${theme} ${size.name}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.clock.setFixedTime(new Date("2026-06-15T12:00:00Z"));
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.addInitScript((t) => localStorage.setItem("cinedb_theme", JSON.stringify(t)), theme);
        await routeRemoteAssets(page);
        if (!p.signedOut) {
          await seedAuth(page);
          await mockAppApi(page);
        }
        await page.route((url) => TMDB_LISTS.test(url.pathname + url.search), (r) => r.fulfill({ json: LIST_PAGE }));
        await p.setup?.(page);
        await page.goto(p.path);

        await expect(page).toHaveTitle(`${p.title} · CINE DB`);
        await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
        // Skeletons first: their cards' <img> tags don't exist yet (CLAUDE.md).
        await expect(page.locator(".ant-skeleton, .ant-spin-spinning")).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect
          .poll(() => page.evaluate(() => Array.from(document.images).every((img) => img.complete)))
          .toBe(true);

        await expect(page).toHaveScreenshot(`${p.name}-${theme}-${size.name}.png`, {
          fullPage: true,
          animations: "disabled",
          maxDiffPixelRatio: 0.002,
          // The hero rotates its title on a timer.
          mask: [page.locator(".hero-banner")],
        });
      });
    }
  }
}

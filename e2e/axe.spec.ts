import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, mockAppApi, seedAuth, paginated, movieDetail, tvDetail } from "./fixtures";
import { AXE_BASELINE } from "./axe-baseline";
import type { PersonalizedRecSection, StatsData, UpNextData, UpNextItem } from "../src/api/userApi";
import type {
  FollowSuggestionDTO, HiddenSuggestionDTO, RewatchDTO, StreamingServiceDTO, UserListDTO, WatchedEntryDTO, WatchlistEntryDTO, WatchlistFactsDTO,
} from "../src/types/domain";
import type { TMDBMovieSummary } from "../src/types/tmdb";

// axe-checks: every routed page over mocked data, scanned for WCAG 2.1 A/AA
// rule violations. Desktop runs both themes, the phone project dark only.
// A violation not in e2e/axe-baseline.ts fails; so does a baseline entry
// that no longer occurs on its page.


type Theme = "light" | "dark";

const STATS: StatsData = {
  totalWatched: 3, rewatchCount: 0, moviesCount: 3, tvCount: 0, totalRatings: 3, avgUserRating: 7.3, avgTmdbRating: 7.5,
  ratingDistribution: Array.from({ length: 10 }, (_, i) => ({ rating: String(i + 1), count: i === 6 ? 2 : 0 })),
  monthlyActivity: [{ month: "Jan 2026", count: 1 }, { month: "Feb 2026", count: 2 }],
  topGenres: [{ genre: "Drama", count: 3 }],
  languageBreakdown: [], decadeBreakdown: [], dailyActivity: [],
  topRatedItems: [], recentItems: [], totalRuntimeMinutes: 0, runtimeMissing: 2, platformBreakdown: [],
  ratingByGenre: [{ genre: "Drama", avgRating: 7.3 }],
  reviewsWritten: 0, listsCount: 0, listsItemsCount: 0, watchlistTotal: 0, watchlistUnwatched: 0,
  ratingHabits: { count: 3, minCount: 5, unratedCount: 0, avgOffset: 0, contrarianScore: 0, notForYou: [], guiltyPleasures: [] },
  metadataPending: 0, tmdbBudgetSpent: false,
};

/** A ranked list (ranked-lists), so the scan reads the rank badge and the move buttons. */
const LIST = {
  id: 3, name: "Weekend", description: "", createdAt: "2026-01-01T00:00:00Z", ranked: true,
  items: [1, 2, 3].map((n) => ({
    id: n, mediaId: 100 + n, mediaType: "movie" as const, title: `Movie ${n}`, posterPath: null, voteAverage: 8,
    addedAt: "2026-01-01T00:00:00Z", note: "", position: n,
  })),
} satisfies UserListDTO;

/** A photo-less cast card: its link shows a name, a role and a placeholder. */
const CAST = { id: 7, name: "Greta Gerwig", character: "Frances", profile_path: null };

/** One card per score color (green, amber, red), so the scan reads the tags (backlog 89). */
const SCORES = [8.4, 6.2, 3.1];
const MOVIES: TMDBMovieSummary[] = SCORES.map((vote_average, i) => ({
  id: 100 + i, title: `Movie ${i + 1}`, poster_path: null, backdrop_path: null, overview: "Test",
  vote_average, vote_count: 500, release_date: "2024-01-01", genre_ids: [18], original_language: "en", popularity: 100 - i,
}));
const REC_SECTION = {
  key: "genre-18", label: "Your Taste: Drama",
  items: MOVIES.map((m) => ({ id: m.id, type: "movie" as const, title: m.title, posterPath: null, voteAverage: m.vote_average })),
} satisfies PersonalizedRecSection;

/** One of the person page's directed films, so its card carries the "Seen" mark. */
const SEEN = {
  id: 1, mediaId: 100, mediaType: "movie", title: "Movie 1", posterPath: null, voteAverage: 8,
  watchedAt: "2025-01-01T12:00:00Z", watchedTz: "", originalLanguage: null, releaseYear: 2024, runtimeMinutes: null, platform: null,
} satisfies WatchedEntryDTO;

const REWATCH = {
  id: 1, mediaId: 100, mediaType: "movie", watchedAt: "2026-02-01T12:00:00Z", watchedTz: "", runtimeMinutes: 120, platform: "Netflix",
} satisfies RewatchDTO;

const upNextShow = (id: number, over: Partial<UpNextItem>): UpNextItem => ({
  id, title: `Show ${id}`, posterPath: null, season: 2, episode: 5, updatedAt: "2026-12-01T00:00:00Z",
  status: "behind", behind: 4, next: null, ended: false, ...over,
});
/** A show in every group. */
const UP_NEXT: UpNextData = {
  items: [
    upNextShow(1, {}),
    upNextShow(2, { status: "caught_up", behind: 0, next: { season: 2, episode: 6, date: "2099-01-14" } }),
    upNextShow(3, { status: "stalled" }),
    upNextShow(4, { status: "unknown", behind: null, next: { season: 3, episode: 1, date: "2099-01-14" } }),
    upNextShow(5, { status: "unchecked", behind: null, title: "" }),
  ],
  pending: 1,
};

const moviePage = (results: TMDBMovieSummary[]) => ({ results, total_pages: 1, total_results: results.length, page: 1 });

interface PageCase {
  /** Stable name, used by the baseline. */
  name: string;
  path: string;
  /** The tab title once the page is up ("<title> · CINE DB"). */
  title: string;
  signedOut?: boolean;
  /** The page shows the SCORES cards: wait for them, or an empty page would pass. */
  scoreCards?: boolean;
  setup?: (page: Page) => Promise<unknown>;
}

// Every route in App.tsx except /tmdb-callback (a redirect target that posts
// TMDB's token on load; it has no content of its own to scan).
const PAGES: PageCase[] = [
  { name: "login", path: "/login", title: "Sign In", signedOut: true },
  { name: "register", path: "/register", title: "Create Account", signedOut: true },
  { name: "forgot-password", path: "/forgot-password", title: "Forgot Password", signedOut: true },
  { name: "reset-password", path: "/reset-password/abc/def", title: "Reset Password", signedOut: true },
  { name: "verify-email", path: "/verify-email/a:b:c", title: "Confirm Email", signedOut: true },
  { name: "undo-change", path: "/undo-change/a:b:c", title: "Secure Account", signedOut: true },
  { name: "home", path: "/home", title: "Home" },
  {
    name: "up-next", path: "/up-next", title: "Up Next",
    setup: (page) => page.route("**/api/up-next/**", (r) => r.fulfill({ json: UP_NEXT })),
  },
  {
    name: "movies", path: "/movies", title: "Movies", scoreCards: true,
    setup: (page) => page.route(/\/api\/tmdb\/(discover\/movie|movie\/(popular|top_rated|now_playing|upcoming))(\/|\?|$)/, (r) =>
      r.fulfill({ json: moviePage(MOVIES) })),
  },
  { name: "tv", path: "/tv", title: "TV Shows" },
  { name: "anime", path: "/anime", title: "Anime" },
  { name: "people", path: "/people", title: "People" },
  { name: "search", path: "/search?q=dune", title: "Search: dune" },
  {
    name: "calendar", path: "/calendar", title: "Release Calendar", scoreCards: true,
    // Released on the window's first day, which the page itself asks for.
    setup: (page) => page.route("**/api/tmdb/discover/movie**", (r) => {
      const today = new URL(r.request().url()).searchParams.get("primary_release_date.gte") ?? "";
      return r.fulfill({ json: moviePage(MOVIES.map((m) => ({ ...m, release_date: today }))) });
    }),
  },
  {
    name: "recommendations", path: "/recommendations", title: "For You", scoreCards: true,
    setup: async (page) => {
      await page.route("**/api/recommendations/for-you/**", (r) =>
        r.fulfill({ json: { seedCount: 1, status: "ready", sections: [REC_SECTION], detailsPending: 0, tmdbBudgetSpent: false } }));
      await page.route("**/api/recommendations/personalized/**", (r) =>
        r.fulfill({ json: { seedCount: 1, status: "ready", sections: [], detailsPending: 0, tmdbBudgetSpent: false } }));
      await page.route("**/api/recommendations/followed-people/**", (r) => r.fulfill({ json: [] }));
    },
  },
  { name: "watchlist", path: "/watchlist", title: "Watchlist" },
  {
    // item-notes: a noted title, so the card's note line and its Edit note button are scanned.
    name: "watchlist-noted", path: "/watchlist", title: "Watchlist",
    setup: async (page) => {
      await page.route("**/api/watchlist/**", (r) => r.fulfill({ json: paginated([{
        id: 1, mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4, pinnedAt: null,
        note: "Recommended by Sam", addedAt: "2026-12-01T10:00:00Z",
      } satisfies WatchlistEntryDTO]) }));
      await page.route("**/api/watchlist/facts/**", (r) => r.fulfill({ json: {
        items: [{ id: 1, type: "movie", minutes: 139, genres: [18], services: [], gone: false }],
        unchecked: 0,
        next: null,
      } satisfies WatchlistFactsDTO }));
    },
  },
  {
    // tonight-filters: the filters on, with a title that passes and one that can't be judged.
    name: "watchlist-filtered", path: "/watchlist", title: "Watchlist",
    setup: async (page) => {
      await page.addInitScript(() => sessionStorage.setItem("watchlist_length", "100"));
      const entry = (id: number, title: string) => ({
        id, mediaId: id, mediaType: "movie", title, posterPath: null, voteAverage: 7, pinnedAt: null, note: "", addedAt: "2026-12-01T10:00:00Z",
      }) satisfies WatchlistEntryDTO;
      await page.route("**/api/watchlist/**", (r) => r.fulfill({ json: paginated([entry(1, "Short Film"), entry(2, "Unknown Length")]) }));
      await page.route("**/api/watchlist/facts/**", (r) => r.fulfill({ json: {
        items: [
          { id: 1, type: "movie", minutes: 88, genres: [18], services: [], gone: false },
          { id: 2, type: "movie", minutes: null, genres: [], services: null, gone: false },
        ],
        unchecked: 0,
        next: null,
      } satisfies WatchlistFactsDTO }));
    },
  },
  { name: "watched", path: "/watched", title: "Watched" },
  { name: "didnt-finish", path: "/watched/didnt-finish", title: "Didn't finish" },
  { name: "rate-queue", path: "/watched/rate", title: "Rate Watched Titles" },
  { name: "ratings", path: "/watched/ratings", title: "Ratings" },
  { name: "lists", path: "/lists", title: "My Lists" },
  {
    name: "list-detail", path: "/lists/3", title: "Weekend",
    setup: (page) => page.route("**/api/lists/**", (r) => r.fulfill({ json: paginated([LIST]) })),
  },
  { name: "following", path: "/following", title: "Following" },
  {
    // follow-suggestions: a suggestion and a hidden person, with nobody followed.
    name: "following-suggestions", path: "/following", title: "Following",
    setup: async (page) => {
      await page.route("**/api/follow-suggestions/**", (r) => r.fulfill({ json: [
        { personId: 287, name: "Brad Pitt", profilePath: null, count: 14 },
      ] satisfies FollowSuggestionDTO[] }));
      await page.route("**/api/follow-suggestions/hidden/**", (r) => r.fulfill({ json: paginated([
        { id: 1, personId: 500, name: "Tom Cruise", hiddenAt: "2026-12-01T10:00:00Z" },
      ] satisfies HiddenSuggestionDTO[]) }));
    },
  },
  {
    name: "stats", path: "/stats", title: "Stats",
    setup: (page) => page.route("**/api/stats/**", (r) => r.fulfill({ json: STATS })),
  },
  { name: "welcome", path: "/welcome", title: "Welcome" },
  {
    name: "movie", path: "/movie/100", title: "Movie 1",
    setup: (page) => page.route("**/api/tmdb/movie/100**", (r) => r.fulfill({ json: movieDetail({ credits: { cast: [CAST], crew: [] } }) })),
  },
  {
    // rewatches: a watched movie seen twice, so Log a rewatch and the viewings button are scanned.
    name: "movie-rewatched", path: "/movie/100", title: "Movie 1",
    setup: async (page) => {
      await page.route("**/api/tmdb/movie/100**", (r) => r.fulfill({ json: movieDetail() }));
      await page.route("**/api/watched/**", (r) => r.fulfill({ json: paginated([SEEN]) }));
      await page.route("**/api/library/snapshot/**", (r) => r.fulfill({ json: { updated: 1 } }));
      await page.route("**/api/rewatches/**", (r) => r.fulfill({ json: paginated([REWATCH]) }));
    },
  },
  {
    name: "tv-show", path: "/tv/200", title: "Show 1",
    setup: async (page) => {
      await page.route("**/api/tmdb/tv/200**", (r) => r.fulfill({ json: tvDetail({ aggregate_credits: { cast: [{ ...CAST, roles: [{ character: CAST.character }] }], crew: [] } }) }));
      await page.route("**/api/episode-progress/**", (r) => r.fulfill({ json: null }));
    },
  },
  {
    name: "person", path: "/person/7", title: "Greta Gerwig",
    setup: async (page) => {
      await page.route("**/api/tmdb/person/7**", (r) => r.fulfill({ json: {
        id: 7, name: "Greta Gerwig", profile_path: null, known_for_department: "Directing", biography: "",
        birthday: null, deathday: null, place_of_birth: null, popularity: 10, imdb_id: null, homepage: null,
      } }));
      await page.route("**/api/watched/**", (r) => r.fulfill({ json: paginated([SEEN]) }));
      // Opens on Crew (known for directing): marks and the count line are scanned.
      await page.route("**/api/tmdb/person/7/movie_credits**", (r) => r.fulfill({ json: {
        cast: [{ ...MOVIES[2], character: "Frances" }],
        crew: MOVIES.slice(0, 2).map((m) => ({ ...m, job: "Director" })),
      } }));
      await page.route("**/api/tmdb/person/7/tv_credits**", (r) => r.fulfill({ json: { cast: [], crew: [] } }));
      await page.route("**/api/tmdb/person/7/images**", (r) => r.fulfill({ json: { profiles: [] } }));
    },
  },
  {
    name: "collection", path: "/collection/50", title: "Trilogy Collection",
    setup: (page) => page.route("**/api/tmdb/collection/50**", (r) => r.fulfill({ json: {
      id: 50, name: "Trilogy Collection", overview: "Three films.", backdrop_path: null,
      parts: [{ id: 100, title: "Movie 1", release_date: "2001-01-01", poster_path: null, vote_average: 8 }],
    } })),
  },
  {
    name: "company", path: "/company/41077", title: "A24",
    setup: (page) => page.route("**/api/tmdb/company/41077**", (r) =>
      r.fulfill({ json: { id: 41077, name: "A24", logo_path: null } })),
  },
  {
    name: "keyword", path: "/keyword/9715", title: "superhero",
    setup: (page) => page.route("**/api/tmdb/keyword/9715**", (r) => r.fulfill({ json: { id: 9715, name: "superhero" } })),
  },
  { name: "not-found", path: "/no-such-page", title: "Page Not Found" },
];

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** A React useId (":r4v:") differs by render order, so a target keys on ":r:". */
const stableTarget = (target: string) => target.replace(/:r[0-9a-z]+:/g, ":r:");

/** "<rule> <target>" keys of what axe found. */
async function scan(page: Page): Promise<Map<string, string>> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const found = new Map<string, string>();
  for (const v of violations) {
    for (const node of v.nodes) {
      const target = node.target.join(" ");
      found.set(`${v.id} ${stableTarget(target)}`, `${v.id} (${v.impact ?? "?"}): ${v.help}\n    at ${target}`);
    }
  }
  return found;
}

// my-services: Edit Profile's Data tab, with a service saved and one the region doesn't have.
test("the profile's data tab has no accessibility violations", async ({ page, isMobile }) => {
  await seedAuth(page);
  await mockAppApi(page);
  const provider = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: "/x.png" });
  await page.route("**/api/my-services/**", (r) => r.fulfill({ json: [
    { providerId: 8, name: "Netflix", logoPath: null, addedAt: "2026-12-01T10:00:00Z" },
    { providerId: 421, name: "Joyn Plus", logoPath: null, addedAt: "2026-12-01T10:00:00Z" },
  ] satisfies StreamingServiceDTO[] }));
  await page.route(/\/api\/tmdb\/watch\/providers\/(movie|tv)/, (r) => r.fulfill({ json: {
    results: [{ ...provider(8, "Netflix"), display_priority: 1, display_priorities: { US: 1 } }],
  } }));
  await page.goto("/watchlist");
  if (isMobile) await page.getByRole("button", { name: "More navigation options" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByRole("tab", { name: "Data & TMDB" }).click();
  await expect(page.getByText("Joyn Plus (not offered in United States)")).toBeVisible();
  expect([...(await scan(page)).values()]).toEqual([]);
});

// Backlog 92: antd's virtual lists leave the role off a select's options; the
// app's ConfigProvider turns them off for every select.
test("an open select has no accessibility violations", async ({ page }) => {
  await seedAuth(page);
  await mockAppApi(page);
  await page.goto("/movies");
  await page.getByRole("button", { name: "Toggle filters" }).click();
  await page.getByRole("combobox", { name: "Language" }).click();
  await expect(page.getByRole("option", { name: "Japanese" })).toBeVisible();
  const found = [...(await scan(page)).entries()]
    // Not a fault: the arrow keys scroll the list. axe exempts a combobox's
    // listbox, but antd scrolls a box inside it.
    .filter(([key]) => !(key.startsWith("scrollable-region-focusable ") && key.includes("rc-virtual-list-holder")));
  expect(found.map(([, text]) => text)).toEqual([]);
});

for (const p of PAGES) {
  for (const theme of ["dark", "light"] as Theme[]) {
    test(`${p.name} in ${theme} mode has no new accessibility violations`, async ({ page, isMobile }, testInfo) => {
      test.skip(isMobile && theme === "light", "the phone project scans the dark theme only");
      await page.addInitScript((t) => localStorage.setItem("cinedb_theme", JSON.stringify(t)), theme);
      if (!p.signedOut) {
        await seedAuth(page);
        await mockAppApi(page);
      }
      await p.setup?.(page);
      await page.goto(p.path);

      await expect(page).toHaveTitle(`${p.title} · CINE DB`);
      // Settle in-flight loads, but don't fail on a request that never ends
      // (seen once on /following with the page fully rendered): the title and
      // skeleton checks are what gate the scan.
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
      await expect(page.locator(".ant-skeleton, .ant-spin-spinning")).toHaveCount(0);
      if (p.scoreCards) {
        for (const score of SCORES) {
          await expect(page.locator(".ant-tag", { hasText: score.toFixed(1) }).first()).toBeVisible();
        }
      }

      const found = await scan(page);
      const expected = new Set(AXE_BASELINE
        .filter((b) => b.page === p.name && !(isMobile && b.desktopOnly))
        .map((b) => `${b.rule} ${b.target}`));
      const unlisted = [...found.keys()].filter((k) => !expected.has(k)).map((k) => found.get(k)!);
      const gone = [...expected].filter((k) => !found.has(k));

      if (unlisted.length > 0) {
        await testInfo.attach(`axe-${p.name}-${theme}`, { body: unlisted.join("\n"), contentType: "text/plain" });
      }
      expect(unlisted, `new violations on ${p.name} (${theme})`).toEqual([]);
      expect(gone, `baseline entries no longer seen on ${p.name}: remove them from e2e/axe-baseline.ts`).toEqual([]);
    });
  }
}

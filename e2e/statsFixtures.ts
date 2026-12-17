import type { Page } from "@playwright/test";
import { mockAuthedBase } from "./fixtures";
import type { StatsData } from "../src/api/userApi";

/** Local yyyy-mm-dd, `daysAgo` before today (the heatmap ends on the device's today). */
export function localDay(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function stats(overrides: Partial<StatsData> = {}): StatsData {
  return {
    totalWatched: 3, rewatchCount: 0, moviesCount: 3, tvCount: 0, totalRatings: 3, avgUserRating: 7.3, avgTmdbRating: 7.5,
    ratingDistribution: Array.from({ length: 10 }, (_, i) => ({ rating: String(i + 1), count: i === 6 ? 2 : 0 })),
    monthlyActivity: [{ month: "Jan 2026", count: 1 }, { month: "Feb 2026", count: 0 }, { month: "Mar 2026", count: 2 }],
    topGenres: [{ genre: "Drama", count: 3 }],
    languageBreakdown: [], decadeBreakdown: [],
    dailyActivity: [{ date: localDay(1), count: 2 }],
    topRatedItems: [], recentItems: [], totalRuntimeMinutes: 0, runtimeMissing: 0, platformBreakdown: [],
    ratingByGenre: [{ genre: "Drama", avgRating: 7.3 }],
    reviewsWritten: 0, listsCount: 0, listsItemsCount: 0, watchlistTotal: 0, watchlistUnwatched: 0,
    ratingHabits: { count: 3, minCount: 5, unratedCount: 2, avgOffset: null, contrarianScore: null, guiltyPleasures: [], notForYou: [] },
    metadataPending: 0, tmdbBudgetSpent: false,
    ...overrides,
  };
}

export async function openStats(page: Page, data: StatsData) {
  await mockAuthedBase(page);
  await page.route("**/api/stats/**", (route) => route.fulfill({ json: data }));
  await page.goto("/stats");
}
